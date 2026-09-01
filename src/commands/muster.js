import {
  lstat,
  mkdir,
  readdir,
  readFile,
  readlink,
  stat,
  symlink,
  unlink,
  writeFile,
} from 'fs/promises';
import os from 'os';
import path from 'path';
import { deriveCrewRootFromConfiguredPaths, mergeCoupled, parseAgentFileName, resolveCrewForVessel } from '../lib/crew.js';
import { injectBlock, buildStub, stripBlock } from '../lib/blocks.js';
import { isInsideFleetRoot, pathExists } from '../lib/manifest.js';
import { expandBlockSource } from '../lib/paths.js';
import { compileToClaude, compileToOpencode, mergeAgentsJson } from '../lib/config-compiler.js';
import {
  buildCoupledMap,
  computeVesselPermissions,
  computeVesselPermissionsForVessel,
  deepMergePermissions,
  filterTopologyWithExplicitAllows,
} from '../lib/vessel-permissions.js';
import { scopeVessels } from './status.js';
import { buildFleetTopologyBlock } from '../lib/flagship.js';

export function computeRelativePath(targetPath, sourcePath) {
  return path.relative(path.dirname(targetPath), sourcePath);
}

export async function ensureDir(dirPath, dryRun = false) {
  if (dryRun) {
    return;
  }
  await mkdir(dirPath, { recursive: true });
}

export async function ensureSymlink(sourcePath, targetPath, dryRun = false) {
  const relativeSource = computeRelativePath(targetPath, sourcePath);

  try {
    const targetStat = await lstat(targetPath);
    if (!targetStat.isSymbolicLink()) {
      console.warn(`[warn] target exists as regular file or directory, skipping: ${targetPath}`);
      return { status: 'skipped', reason: 'protected', sourcePath, targetPath };
    }

    const currentLink = await readlink(targetPath);
    if (currentLink === relativeSource) {
      return { status: 'skipped', reason: 'unchanged', sourcePath, targetPath };
    }

    if (!dryRun) {
      await unlink(targetPath);
      await symlink(relativeSource, targetPath);
    }

    return { status: 'updated', sourcePath, targetPath };
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      throw error;
    }
  }

  await ensureDir(path.dirname(targetPath), dryRun);
  if (!dryRun) {
    await symlink(relativeSource, targetPath);
  }
  return { status: 'created', sourcePath, targetPath };
}

export async function cleanBrokenSymlinks(dirPath, { dryRun = false } = {}) {
  if (!(await pathExists(dirPath))) {
    return [];
  }

  const entries = await readdir(dirPath);
  const removed = [];

  for (const entry of entries) {
    const entryPath = path.join(dirPath, entry);
    let entryStat;
    try {
      entryStat = await lstat(entryPath);
    } catch {
      continue;
    }

    if (!entryStat.isSymbolicLink()) {
      continue;
    }

    const linkValue = await readlink(entryPath);
    const linkTarget = path.isAbsolute(linkValue)
      ? linkValue
      : path.resolve(path.dirname(entryPath), linkValue);

    try {
      await stat(linkTarget);
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        throw error;
      }
      if (!dryRun) {
        await unlink(entryPath);
      }
      removed.push(entryPath);
    }
  }

  return removed;
}

function normalizeExcludeContent(content) {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function countObjectEntries(value) {
  return value && typeof value === 'object' ? Object.keys(value).length : 0;
}

/**
 * Read and JSON-parse a file, returning null on expected failures.
 *
 * Null-return contract:
 * - File absent (ENOENT): returns null silently (file absent is not an error).
 * - JSON parse error: logs warnPrefix (if set) and returns null.
 * - Other I/O errors (EACCES, etc.): re-throws so unexpected failures surface.
 *
 * @param {string} filePath - Absolute path to the JSON file.
 * @param {object} [options]
 * @param {string|null} [options.warnPrefix=null] - Prefix for parse-error warnings.
 *   The function appends `: ${filePath}` automatically.
 * @returns {Promise<object|null>} Parsed JSON value or null on benign failure.
 */
async function readJsonFile(filePath, { warnPrefix = null } = {}) {
  let raw;
  try {
    raw = await readFile(filePath, 'utf8');
  } catch (err) {
    if (err?.code === 'ENOENT') {
      return null;
    }
    throw err;
  }
  try {
    return JSON.parse(raw);
  } catch {
    if (warnPrefix) {
      console.warn(`${warnPrefix}: ${filePath}`);
    }
    return null;
  }
}

// Relative topology pattern used by muster for OpenCode (`../name/**`) and
// embedded inside Claude capability entries (`Capability(../name/**)`).
const RELATIVE_TOPOLOGY_PATTERN = /(?:^|\()\.\.\/([^/]+)\/\*\*/;

/**
 * Extract the vessel name from a single topology permission key.
 *
 * Relative topology entries produced by muster follow the pattern `../name/**`
 * for OpenCode and `Capability(../name/**)` for Claude. Returns null for keys
 * that don't match the relative topology shape (e.g. absolute paths, baseline
 * security rules like `*.env`).
 *
 * @param {string} key - Permission key from a generated config file.
 * @returns {string|null} Vessel name or null if the key isn't a relative topology entry.
 */
function vesselNameFromTopologyKey(key) {
  const m = typeof key === 'string' ? key.match(RELATIVE_TOPOLOGY_PATTERN) : null;
  return m ? m[1] : null;
}

/**
 * Filter vessels to those whose target directories lie within the fleet root.
 * Out-of-tree vessels are warned and excluded from the returned list.
 *
 * @param {Array<{name: string, target: string, source?: string}>} vessels
 * @param {string|null} [rootManifestPath=null] - Absolute path to the root manifest file.
 * @returns {Array<{name: string, target: string, source?: string}>} In-tree vessels only.
 */
function resolveInTreeVessels(vessels, rootManifestPath = null) {
  const inTreeVessels = [];
  for (const vessel of vessels) {
    const manifestDir = vessel.source
      ? path.dirname(vessel.source)
      : rootManifestPath
        ? path.dirname(rootManifestPath)
        : process.cwd();
    if (!isInsideFleetRoot(vessel.target, manifestDir)) {
      console.warn(
        `[warn] vessel "${vessel.name}" target ${vessel.target} is outside fleet root ${manifestDir}. Consider symlinking it into the fleet tree.`,
      );
      continue;
    }
    inTreeVessels.push(vessel);
  }
  return inTreeVessels;
}

/**
 * Aggregate coupled vessel pairs from fleet-level and per-vessel crew configs.
 *
 * @param {Array<object>} vessels - Selected vessel list.
 * @param {object|null} fleetCrew - Fleet-level crew config.
 * @returns {Array<[string, string]>} Merged list of coupled vessel name pairs.
 */
function resolveCoupledPairs(vessels, fleetCrew) {
  let coupled = Array.isArray(fleetCrew?.coupled) ? fleetCrew.coupled : [];
  for (const vessel of vessels) {
    const vesselCrew = resolveCrewForVessel(vessel.fleetCrew ?? fleetCrew, vessel.crew);
    coupled = mergeCoupled(coupled, vesselCrew.coupled);
  }
  return coupled;
}

function toCrewPathList(value) {
  if (Array.isArray(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    return [value.trim()];
  }
  return [];
}

async function resolveConventionalCrewRoot(vessel, crewContext, rootManifestPath = null) {
  const fromConfiguredPaths = deriveCrewRootFromConfiguredPaths(crewContext);
  if (fromConfiguredPaths) {
    return fromConfiguredPaths;
  }

  const candidates = [];
  if (vessel.source) {
    candidates.push(path.join(path.dirname(vessel.source), 'agents'));
  }
  if (rootManifestPath) {
    candidates.push(path.join(path.dirname(rootManifestPath), 'agents'));
  }

  const seen = new Set();
  for (const candidate of candidates) {
    if (seen.has(candidate)) {
      continue;
    }
    seen.add(candidate);
    if (await pathExists(candidate)) {
      return candidate;
    }
  }

  return null;
}

async function applyCrewInitVesselConventions(vessel, fleetCrew, rootManifestPath = null) {
  const crewRoot = await resolveConventionalCrewRoot(vessel, fleetCrew, rootManifestPath);
  if (!crewRoot) {
    return vessel.crew;
  }

  if (!(await pathExists(path.join(crewRoot, 'apps')))) {
    return vessel.crew;
  }

  if (vessel.target && path.resolve(vessel.target) === path.resolve(crewRoot)) {
    return vessel.crew;
  }

  const vesselCrew =
    vessel.crew && typeof vessel.crew === 'object' && !Array.isArray(vessel.crew)
      ? { ...vessel.crew }
      : {};

  if (vesselCrew.agents === undefined) {
    vesselCrew.agents = [path.join(crewRoot, 'apps', vessel.name, 'agents')];
  }
  if (vesselCrew.commands === undefined) {
    vesselCrew.commands = [path.join(crewRoot, 'apps', vessel.name, 'commands')];
  }
  if (vesselCrew.skills === undefined) {
    vesselCrew.skills = [path.join(crewRoot, 'apps', vessel.name, 'skills')];
  }
  if (vesselCrew.plugins === undefined) {
    vesselCrew.plugins = [path.join(crewRoot, 'apps', vessel.name, 'plugins')];
  }
  if (vesselCrew.agents_md === undefined) {
    vesselCrew.agents_md = path.join(crewRoot, 'apps', vessel.name, 'AGENTS.md');
  }

  return vesselCrew;
}

function toPosixPath(value) {
  return value.split(path.sep).join('/');
}

function appendObjectRule(rules, pattern, level) {
  delete rules[pattern];
  rules[pattern] = level;
}

function resolveCrewEditPath(crewRepoRoot, vessel, configuredPath, { crewRelative = false } = {}) {
  if (typeof configuredPath !== 'string' || configuredPath.trim().length === 0) {
    return null;
  }

  const normalized = configuredPath.trim().replaceAll('\\', '/');
  const subtree = normalized.endsWith('/**');
  const basePattern = subtree ? normalized.slice(0, -3) : normalized;
  if (basePattern.includes('*') || basePattern.includes('?') || basePattern.includes('[')) {
    return null;
  }

  const expanded = crewRelative ? basePattern.replaceAll('{vessel}', vessel.name) : basePattern;
  const absoluteBase = crewRelative
    ? path.resolve(crewRepoRoot, expanded)
    : path.resolve(vessel.target, expanded);
  const relativeToCrew = path.relative(crewRepoRoot, absoluteBase);
  if (
    relativeToCrew === '..'
    || relativeToCrew.startsWith(`..${path.sep}`)
    || path.isAbsolute(relativeToCrew)
  ) {
    return null;
  }

  const suffix = subtree ? '/**' : '';
  const relativeBase = path.relative(vessel.target, absoluteBase) || '.';
  return {
    absoluteBase,
    crewPath: toPosixPath(relativeToCrew),
    subtree,
    relativePattern: `${toPosixPath(relativeBase)}${suffix}`,
    absolutePattern: `${toPosixPath(absoluteBase)}${suffix}`,
  };
}

function resolveCrewEditPaths(crewRepoRoot, vessel, writablePaths, mergedAgents) {
  const resolved = [];
  const seen = new Set();
  const add = (entry) => {
    if (!entry) {
      return;
    }
    const key = `${entry.absolutePattern}\u0000${entry.subtree}`;
    if (!seen.has(key)) {
      seen.add(key);
      resolved.push(entry);
    }
  };

  for (const writablePath of writablePaths) {
    add(resolveCrewEditPath(crewRepoRoot, vessel, writablePath, { crewRelative: true }));
  }

  if (mergedAgents?.edit && typeof mergedAgents.edit === 'object') {
    for (const [pattern, level] of Object.entries(mergedAgents.edit)) {
      if (level !== 'allow' || (!pattern.startsWith('../') && !path.isAbsolute(pattern))) {
        continue;
      }
      add(resolveCrewEditPath(crewRepoRoot, vessel, pattern));
    }
  }

  return resolved;
}

function crewPathIsWritable(relativePath, writablePaths) {
  return writablePaths.some((entry) => (
    entry.subtree
      ? relativePath === entry.crewPath || relativePath.startsWith(`${entry.crewPath}/`)
      : relativePath === entry.crewPath
  ));
}

function exactCrewPathIsWritable(relativePath, writablePaths) {
  return writablePaths.some((entry) => !entry.subtree && relativePath === entry.crewPath);
}

function crewPathContainsWritable(relativePath, writablePaths) {
  return writablePaths.some((entry) => (
    relativePath.length === 0 || entry.crewPath.startsWith(`${relativePath}/`)
  ));
}

async function collectClaudeCrewDenials(
  crewRepoRoot,
  vessels,
  vessel,
  writablePaths,
  cargoEntries,
) {
  const virtualDirectories = new Set(['apps', 'config', 'skills']);
  const virtualFiles = new Set();
  for (const assistant of ['claude', 'opencode', 'codex', 'gemini', 'hermes']) {
    virtualDirectories.add(`.${assistant}`);
  }
  for (const candidate of vessels) {
    virtualDirectories.add(`apps/${candidate.name}`);
    virtualDirectories.add(`apps/${candidate.name}/config`);
  }
  virtualDirectories.add(`apps/${vessel.name}`);
  for (const directory of ['agents', 'commands', 'config', 'plugins', 'skills']) {
    virtualDirectories.add(`apps/${vessel.name}/${directory}`);
  }
  virtualFiles.add(`apps/${vessel.name}/AGENTS.md`);

  for (const cargoEntry of Object.values(cargoEntries || {})) {
    const target = (cargoEntry.target ?? cargoEntry).replaceAll('\\', '/').replace(/^\.\//, '');
    const segments = target.split('/').filter(Boolean);
    for (let i = 1; i < segments.length; i += 1) {
      virtualDirectories.add(segments.slice(0, i).join('/'));
    }
    let sourceIsDirectory = false;
    try {
      sourceIsDirectory = (await stat(cargoEntry.source ?? cargoEntry)).isDirectory();
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        throw error;
      }
    }
    const normalizedTarget = segments.join('/');
    if (sourceIsDirectory) {
      virtualDirectories.add(normalizedTarget);
    } else {
      virtualFiles.add(normalizedTarget);
    }
  }

  const denials = [];
  const visit = async (absoluteDirectory, relativeDirectory = '') => {
    const entries = new Map();
    try {
      for (const entry of await readdir(absoluteDirectory, { withFileTypes: true })) {
        entries.set(entry.name, entry.isDirectory());
      }
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        throw error;
      }
    }

    for (const virtualDirectory of virtualDirectories) {
      if (path.posix.dirname(virtualDirectory) === (relativeDirectory || '.')) {
        entries.set(path.posix.basename(virtualDirectory), true);
      }
    }
    for (const virtualFile of virtualFiles) {
      if (path.posix.dirname(virtualFile) === (relativeDirectory || '.')) {
        entries.set(path.posix.basename(virtualFile), false);
      }
    }

    for (const [name, isDirectory] of Array.from(entries).sort(([left], [right]) => left.localeCompare(right))) {
      const relativePath = relativeDirectory ? `${relativeDirectory}/${name}` : name;
      if (isDirectory && exactCrewPathIsWritable(relativePath, writablePaths)) {
        await visit(path.join(absoluteDirectory, name), relativePath);
        continue;
      }
      if (crewPathIsWritable(relativePath, writablePaths)) {
        continue;
      }
      if (isDirectory && crewPathContainsWritable(relativePath, writablePaths)) {
        await visit(path.join(absoluteDirectory, name), relativePath);
        continue;
      }
      denials.push({ relativePath, isDirectory });
    }
  };

  await visit(crewRepoRoot);
  return denials;
}

function toClaudeAbsolutePattern(absolutePattern) {
  return `/${absolutePattern}`;
}

async function applyCrewWritablePolicy({
  opencodeConfig,
  claudeConfig,
  crewRepoRoot,
  vessel,
  vessels,
  writablePaths,
  mergedAgents,
  cargoEntries,
}) {
  if (
    writablePaths.length === 0
    || path.resolve(vessel.target) === path.resolve(crewRepoRoot)
  ) {
    return;
  }

  const resolvedWritable = resolveCrewEditPaths(
    crewRepoRoot,
    vessel,
    writablePaths,
    mergedAgents,
  );
  const crewRelativeBase = toPosixPath(path.relative(vessel.target, crewRepoRoot));
  const crewRelativePattern = `${crewRelativeBase}/**`;
  const crewAbsolutePattern = `${toPosixPath(path.resolve(crewRepoRoot))}/**`;

  opencodeConfig.permission ||= {};
  opencodeConfig.permission.external_directory ||= {};
  opencodeConfig.permission.edit ||= {};
  appendObjectRule(opencodeConfig.permission.external_directory, crewRelativePattern, 'allow');
  appendObjectRule(opencodeConfig.permission.external_directory, crewAbsolutePattern, 'allow');
  if (mergedAgents?.external_directory && typeof mergedAgents.external_directory === 'object') {
    for (const [pattern, level] of Object.entries(mergedAgents.external_directory)) {
      // Keep the catch-all before crew exceptions; OpenCode applies the last match.
      if (pattern !== '*' && ['deny', 'ask'].includes(level)) {
        appendObjectRule(opencodeConfig.permission.external_directory, pattern, level);
      }
    }
  }
  appendObjectRule(opencodeConfig.permission.edit, crewRelativePattern, 'deny');
  appendObjectRule(opencodeConfig.permission.edit, crewAbsolutePattern, 'deny');
  for (const entry of resolvedWritable) {
    appendObjectRule(opencodeConfig.permission.edit, entry.relativePattern, 'allow');
    appendObjectRule(opencodeConfig.permission.edit, entry.absolutePattern, 'allow');
  }
  if (mergedAgents?.edit && typeof mergedAgents.edit === 'object') {
    for (const [pattern, level] of Object.entries(mergedAgents.edit)) {
      if (!['deny', 'ask'].includes(level)) {
        continue;
      }
      appendObjectRule(opencodeConfig.permission.edit, pattern, level);
      if (pattern.startsWith('../') || path.isAbsolute(pattern)) {
        const resolved = resolveCrewEditPath(crewRepoRoot, vessel, pattern);
        if (resolved) {
          appendObjectRule(opencodeConfig.permission.edit, resolved.relativePattern, level);
          appendObjectRule(opencodeConfig.permission.edit, resolved.absolutePattern, level);
        }
      }
    }
  }

  claudeConfig.permissions ||= { allow: [], deny: [], ask: [] };
  const broadClaudeRules = new Set();
  for (const capability of ['Edit', 'Write', 'MultiEdit']) {
    broadClaudeRules.add(`${capability}(${crewRelativePattern})`);
    broadClaudeRules.add(`${capability}(${toClaudeAbsolutePattern(crewAbsolutePattern)})`);
  }
  claudeConfig.permissions.allow = claudeConfig.permissions.allow.filter(
    (entry) => !broadClaudeRules.has(entry),
  );
  claudeConfig.permissions.deny = claudeConfig.permissions.deny.filter(
    (entry) => !broadClaudeRules.has(entry),
  );

  const claudeAllows = new Set(claudeConfig.permissions.allow);
  claudeAllows.add(`Read(${crewRelativePattern})`);
  claudeAllows.add(`Read(${toClaudeAbsolutePattern(crewAbsolutePattern)})`);
  for (const entry of resolvedWritable) {
    for (const capability of ['Edit', 'Write', 'MultiEdit']) {
      claudeAllows.add(`${capability}(${entry.relativePattern})`);
      claudeAllows.add(`${capability}(${toClaudeAbsolutePattern(entry.absolutePattern)})`);
    }
  }

  const claudeDenies = new Set(claudeConfig.permissions.deny);
  const denials = await collectClaudeCrewDenials(
    crewRepoRoot,
    vessels,
    vessel,
    resolvedWritable,
    cargoEntries,
  );
  for (const denial of denials) {
    const suffix = denial.isDirectory ? '/**' : '';
    const absolutePattern = `${toPosixPath(path.join(crewRepoRoot, denial.relativePath))}${suffix}`;
    const relativePattern = `${toPosixPath(path.relative(vessel.target, path.join(crewRepoRoot, denial.relativePath)))}${suffix}`;
    for (const capability of ['Edit', 'Write', 'MultiEdit']) {
      claudeDenies.add(`${capability}(${relativePattern})`);
      claudeDenies.add(`${capability}(${toClaudeAbsolutePattern(absolutePattern)})`);
    }
  }

  const claudeAsks = new Set(claudeConfig.permissions.ask);
  if (mergedAgents?.edit && typeof mergedAgents.edit === 'object') {
    for (const [pattern, level] of Object.entries(mergedAgents.edit)) {
      if (!['deny', 'ask'].includes(level) || (!pattern.startsWith('../') && !path.isAbsolute(pattern))) {
        continue;
      }
      const resolved = resolveCrewEditPath(crewRepoRoot, vessel, pattern);
      if (!resolved) {
        continue;
      }
      const target = level === 'deny' ? claudeDenies : claudeAsks;
      for (const capability of ['Edit', 'Write', 'MultiEdit']) {
        target.add(`${capability}(${resolved.relativePattern})`);
        target.add(`${capability}(${toClaudeAbsolutePattern(resolved.absolutePattern)})`);
      }
    }
  }

  claudeConfig.permissions.allow = Array.from(claudeAllows).sort();
  claudeConfig.permissions.deny = Array.from(claudeDenies).sort();
  claudeConfig.permissions.ask = Array.from(claudeAsks).sort();
  claudeConfig.permissions.additionalDirectories = Array.from(new Set([
    ...(claudeConfig.permissions.additionalDirectories || []),
    crewRepoRoot,
  ])).sort();
}

/**
 * Inject computed cross-vessel permissions into OpenCode and Claude cargo config files.
 *
 * @param {Array<{name: string, target: string, source?: string, fleetCrew?: object, crew?: object}>} vessels
 *   All selected vessels. Out-of-tree vessels are warned and excluded internally.
 * @param {object} fleetCrew - Fleet-level crew config (provides cargo paths and coupled pairs).
 * @param {object} options
 * @param {boolean} [options.dryRun=false] - Log planned changes without writing files.
 * @param {string|null} [options.rootManifestPath=null] - Absolute path to the root manifest file.
 * @param {object} summary - Mutable summary object; increments topology_permissions_injected.
 */
async function injectVesselPermissions(vessels, fleetCrew, options, summary) {
  const { dryRun = false, rootManifestPath = null } = options;
  if (!fleetCrew) {
    return;
  }

  const opencodeCargo = fleetCrew.cargo?.opencode;
  const claudeCargo = fleetCrew.cargo?.claude_settings;
  if (!opencodeCargo && !claudeCargo) {
    return;
  }

  const inTreeVessels = resolveInTreeVessels(vessels, rootManifestPath);
  const coupled = resolveCoupledPairs(inTreeVessels, fleetCrew);
  const computed = computeVesselPermissions(inTreeVessels, coupled);
  const injectedCount =
    countObjectEntries(computed.opencode.external_directory) + countObjectEntries(computed.opencode.edit);
  summary.topology_permissions_injected += injectedCount;

  if (dryRun) {
    console.log(
      `[dry-run] permissions opencode external_directory=${countObjectEntries(computed.opencode.external_directory)} edit_deny=${countObjectEntries(computed.opencode.edit)}`,
    );
    console.log(
      `[dry-run] permissions claude allow=${computed.claude.allow.length} deny=${computed.claude.deny.length}`,
    );
    return;
  }

  const cargoManifestDir = rootManifestPath ? path.dirname(rootManifestPath) : null;

  if (opencodeCargo) {
    const opencodePath = path.resolve(opencodeCargo.source ?? opencodeCargo);
    if (cargoManifestDir !== null && !isInsideFleetRoot(opencodePath, cargoManifestDir)) {
      console.warn(`[warn] cargo source ${opencodePath} is outside fleet root; skipping permission injection`);
    } else if (!(await pathExists(opencodePath))) {
      console.warn(`[warn] cargo source missing at ${opencodePath}`);
    } else {
      const raw = await readFile(opencodePath, 'utf8');
      let parsed;
      try {
        // OpenCode config uses top-level "permission" key (singular)
        parsed = raw.trim().length > 0 ? JSON.parse(raw) : {};
      } catch (err) {
        console.warn(`[warn] cargo file at ${opencodePath} contains invalid JSON; skipping permission injection`);
        return;
      }
      // Key name confirmed against OpenCode schema: ~/.config/opencode/opencode.json
      const merged = deepMergePermissions(parsed, { permission: computed.opencode });
      await writeFile(opencodePath, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
    }
  }

  if (claudeCargo) {
    const claudePath = path.resolve(claudeCargo.source ?? claudeCargo);
    if (cargoManifestDir !== null && !isInsideFleetRoot(claudePath, cargoManifestDir)) {
      console.warn(`[warn] cargo source ${claudePath} is outside fleet root; skipping permission injection`);
    } else if (!(await pathExists(claudePath))) {
      console.warn(`[warn] cargo source missing at ${claudePath}`);
    } else {
      const raw = await readFile(claudePath, 'utf8');
      let parsed;
      try {
        // Claude Code uses top-level "permissions" key (plural)
        parsed = raw.trim().length > 0 ? JSON.parse(raw) : {};
      } catch (err) {
        console.warn(`[warn] cargo file at ${claudePath} contains invalid JSON; skipping permission injection`);
        return;
      }
      const merged = deepMergePermissions(parsed, { permissions: computed.claude });
      await writeFile(claudePath, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
    }
  }
}

/**
 * Compile and write per-vessel assistant config files from `config/agents.json`.
 *
 * Config composition is enabled when `fleetCrew.agents_md` is set and a
 * `config/agents.json` baseline file exists in the crew repo root. If either
 * condition is not met, the function returns `{ enabled: false }` and the
 * caller falls back to legacy cargo-file injection.
 *
 * The function returns `{ enabled: false }` in two cases:
 * 1. `fleetCrew.agents_md` is not set (crew repo root cannot be derived).
 * 2. `config/agents.json` is absent or contains invalid JSON.
 *
 * When enabled, per-vessel generated files are written to:
 * - `apps/<vessel>/config/opencode.json`
 * - `apps/<vessel>/config/claude-settings.json`
 *
 * These paths are registered as cargo source overrides under the keys
 * `opencode` and `claude_settings` — the same names expected by `musterVessel`
 * when looking up composed cargo sources.
 *
 * @param {Array<{name: string, target: string, source?: string}>} vessels - All selected vessels.
 * @param {object|null} fleetCrew - Fleet-level crew config (provides `agents_md` and `cargo`).
 * @param {object} options
 * @param {boolean} [options.dryRun=false] - Log planned changes without writing files.
 * @param {string|null} [options.rootManifestPath=null] - Absolute path to the root manifest.
 * @param {object} summary - Mutable summary object; increments `topology_permissions_injected`.
 * @returns {Promise<{ enabled: boolean, generatedCargoSources: Map<string,object>, plannedGeneratedSources: Set<string> }>}
 */
async function composeVesselConfigs(vessels, fleetCrew, options, summary) {
  const { dryRun = false, rootManifestPath = null } = options;
  const generatedCargoSources = new Map();
  const plannedGeneratedSources = new Set();

  const rootAgentsMd = fleetCrew?.agents_md;
  if (!rootAgentsMd) {
    return { enabled: false, generatedCargoSources, plannedGeneratedSources };
  }

  const crewRepoRoot = path.dirname(rootAgentsMd);
  const baseAgentsPath = path.join(crewRepoRoot, 'config', 'agents.json');
  if (!(await pathExists(baseAgentsPath))) {
    console.warn('[warn] config/agents.json not found in crew repo; skipping config composition');
    return { enabled: false, generatedCargoSources, plannedGeneratedSources };
  }

  const baseAgents = await readJsonFile(baseAgentsPath, {
    warnPrefix: '[warn] invalid JSON in crew repo agents baseline; skipping config composition',
  });
  if (!baseAgents) {
    return { enabled: false, generatedCargoSources, plannedGeneratedSources };
  }

  // Compile the baseline (without topology or per-vessel addons) into the
  // root-level config/opencode.json and config/claude-settings.json.  These
  // files serve as a human-readable reference and as fallback cargo sources
  // when composition is later disabled or for vessels not yet acquired.
  const baselineOpencode = compileToOpencode(baseAgents);
  const baselineClaude = compileToClaude(baseAgents);
  const rootOpencodePath = path.join(crewRepoRoot, 'config', 'opencode.json');
  const rootClaudePath = path.join(crewRepoRoot, 'config', 'claude-settings.json');
  if (dryRun) {
    const relOc = path.relative(process.cwd(), rootOpencodePath);
    const relCl = path.relative(process.cwd(), rootClaudePath);
    console.log(`[dry-run] compile baseline -> ${relOc}`);
    console.log(`[dry-run] compile baseline -> ${relCl}`);
  } else {
    await writeFile(rootOpencodePath, `${JSON.stringify(baselineOpencode, null, 2)}\n`, 'utf8');
    await writeFile(rootClaudePath, `${JSON.stringify(baselineClaude, null, 2)}\n`, 'utf8');
  }

  const inTreeVessels = resolveInTreeVessels(vessels, rootManifestPath);
  const inTreeNames = new Set(inTreeVessels.map((vessel) => vessel.name));
  const coupled = resolveCoupledPairs(inTreeVessels, fleetCrew);

  // Iterate over all selected vessels (including out-of-tree ones).
  // Out-of-tree vessels intentionally receive baseline-only generated configs —
  // the inTreeNames.has(vessel.name) guard below skips topology injection for
  // them, so they get a compiled baseline without cross-vessel permissions.
  // This matches the current design: out-of-tree vessels still need consistent
  // baseline config files; only topology (which requires relative paths) is skipped.
  // Pre-compute coupled map once for all vessels (avoids O(N²) rebuild per vessel).
  const precomputedCoupledMap = buildCoupledMap(inTreeVessels, coupled);

  for (const vessel of vessels) {
    // Path-traversal guard: vessel.name must not escape the apps/ directory.
    // Use path.resolve to prevent relative-segment attacks (e.g. "../../etc/cron.d").
    const vesselConfigDir = path.resolve(crewRepoRoot, 'apps', vessel.name, 'config');
    const appsRoot = path.resolve(crewRepoRoot, 'apps') + path.sep;
    if (!vesselConfigDir.startsWith(appsRoot)) {
      console.warn(
        `[warn] vessel "${vessel.name}" config path escapes apps/ directory; skipping`,
      );
      continue;
    }

    const addonPath = path.resolve(crewRepoRoot, 'apps', vessel.name, 'config', 'agents.json');
    if (!addonPath.startsWith(appsRoot)) {
      console.warn(
        `[warn] vessel "${vessel.name}" addon path escapes apps/ directory; skipping`,
      );
      continue;
    }

    let addon = null;
    if (await pathExists(addonPath)) {
      addon = await readJsonFile(addonPath, {
        warnPrefix: `[warn] ${vessel.name}: invalid JSON in vessel addon; using baseline only`,
      });
    }

    const mergedAgents = mergeAgentsJson(baseAgents, addon || {});
    let opencodeConfig = compileToOpencode(mergedAgents);
    let claudeConfig = compileToClaude(mergedAgents);

    if (inTreeNames.has(vessel.name)) {
      const rawTopology = computeVesselPermissionsForVessel(
        vessel,
        inTreeVessels,
        coupled,
        precomputedCoupledMap,
      );
      // Per-app explicit allows suppress topology denies for the same pattern,
      // so vessels can opt into write access to specific siblings without
      // requiring a coupled declaration.
      const topology = filterTopologyWithExplicitAllows(rawTopology, mergedAgents, vessel.target);
      summary.topology_permissions_injected +=
        countObjectEntries(topology.opencode.external_directory) + countObjectEntries(topology.opencode.edit);
      opencodeConfig = deepMergePermissions(opencodeConfig, { permission: topology.opencode });
      claudeConfig = deepMergePermissions(claudeConfig, { permissions: topology.claude });
    }

    // vesselConfigDir is already computed above (with path-traversal guard).
    const opencodePath = path.join(vesselConfigDir, 'opencode.json');
    const claudePath = path.join(vesselConfigDir, 'claude-settings.json');

    // Selectively preserve topology entries for vessels that appear in the
    // existing generated config but are absent from the local fleet manifest.
    // This keeps cross-vessel permissions intact on machines with fewer
    // checked-out vessels (the file is committed to the crew repo and shared
    // across machines). Crucially, we DO NOT merge the rest of the existing
    // file — the freshly compiled config is the source of truth, which:
    //   1. lets coupled-group changes propagate (stale denies are dropped)
    //   2. avoids accumulating duplicate top-level array entries (e.g. plugin)
    //      that a full deep-merge would create on every run.
    // Only relative topology shapes (`../<name>/**` and `Capability(../<name>/**)`)
    // are preserved, because absolute paths from another machine may not be
    // valid on this host.
    const preservedTopologyNames = new Set();

    const existingOpencode = await readJsonFile(opencodePath);
    if (existingOpencode) {
      const preservedExternal = {};
      const preservedEdit = {};
      for (const [key, value] of Object.entries(existingOpencode.permission?.external_directory || {})) {
        const name = vesselNameFromTopologyKey(key);
        if (name && !inTreeNames.has(name)) {
          preservedExternal[key] = value;
          preservedTopologyNames.add(name);
        }
      }
      for (const [key, value] of Object.entries(existingOpencode.permission?.edit || {})) {
        const name = vesselNameFromTopologyKey(key);
        if (name && !inTreeNames.has(name)) {
          preservedEdit[key] = value;
          preservedTopologyNames.add(name);
        }
      }
      if (Object.keys(preservedExternal).length > 0 || Object.keys(preservedEdit).length > 0) {
        opencodeConfig.permission = opencodeConfig.permission || {};
        opencodeConfig.permission.external_directory = {
          ...preservedExternal,
          ...(opencodeConfig.permission.external_directory || {}),
        };
        opencodeConfig.permission.edit = {
          ...preservedEdit,
          ...(opencodeConfig.permission.edit || {}),
        };
      }
    }

    const existingClaude = await readJsonFile(claudePath);
    if (existingClaude) {
      const preservedAllow = [];
      const preservedDeny = [];
      for (const entry of existingClaude.permissions?.allow || []) {
        const name = vesselNameFromTopologyKey(entry);
        if (name && !inTreeNames.has(name)) {
          preservedAllow.push(entry);
          preservedTopologyNames.add(name);
        }
      }
      for (const entry of existingClaude.permissions?.deny || []) {
        const name = vesselNameFromTopologyKey(entry);
        if (name && !inTreeNames.has(name)) {
          preservedDeny.push(entry);
          preservedTopologyNames.add(name);
        }
      }
      if (preservedAllow.length > 0 || preservedDeny.length > 0) {
        claudeConfig.permissions = claudeConfig.permissions || { allow: [], deny: [], ask: [] };
        claudeConfig.permissions.allow = Array.from(
          new Set([...preservedAllow, ...(claudeConfig.permissions.allow || [])]),
        ).sort();
        claudeConfig.permissions.deny = Array.from(
          new Set([...preservedDeny, ...(claudeConfig.permissions.deny || [])]),
        ).sort();
      }
    }

    if (preservedTopologyNames.size > 0) {
      const names = Array.from(preservedTopologyNames).sort();
      console.warn(
        `[warn] ${vessel.name}: preserving topology for ${names.join(', ')} (not in local fleet manifest)`,
      );
    }

    const vesselFleetCrew = vessel.fleetCrew ?? fleetCrew;
    const vesselCrew = resolveCrewForVessel(vesselFleetCrew, vessel.crew);
    const writableCrewRoot = deriveCrewRootFromConfiguredPaths(vesselFleetCrew) ?? crewRepoRoot;
    await applyCrewWritablePolicy({
      opencodeConfig,
      claudeConfig,
      crewRepoRoot: writableCrewRoot,
      vessel,
      vessels,
      writablePaths: vesselCrew.writable_paths,
      mergedAgents,
      cargoEntries: vesselCrew.cargo,
    });

    generatedCargoSources.set(vessel.name, {
      opencode: opencodePath,
      claude_settings: claudePath,
    });
    plannedGeneratedSources.add(opencodePath);
    plannedGeneratedSources.add(claudePath);

    if (dryRun) {
      const relOpencodePath = path.relative(process.cwd(), opencodePath);
      const relClaudePath = path.relative(process.cwd(), claudePath);
      console.log(
        `[dry-run] compose ${vessel.name} opencode external_directory=${countObjectEntries(opencodeConfig.permission?.external_directory)} edit_deny=${countObjectEntries(opencodeConfig.permission?.edit)} -> ${relOpencodePath}`,
      );
      console.log(
        `[dry-run] compose ${vessel.name} claude allow=${claudeConfig.permissions.allow.length} deny=${claudeConfig.permissions.deny.length} ask=${claudeConfig.permissions.ask.length} -> ${relClaudePath}`,
      );
      continue;
    }

    // TODO: fleet muster --clean — removed vessels leave apps/<vessel>/config/ directories;
    // consider a cleanup command to prune stale generated files.
    await ensureDir(vesselConfigDir, dryRun);
    await writeFile(opencodePath, `${JSON.stringify(opencodeConfig, null, 2)}\n`, 'utf8');
    await writeFile(claudePath, `${JSON.stringify(claudeConfig, null, 2)}\n`, 'utf8');
  }

  return { enabled: true, generatedCargoSources, plannedGeneratedSources };
}

export async function addToGitExclude(repoRoot, relativePath, dryRun = false) {
  const gitDir = path.join(repoRoot, '.git');
  let gitDirStat;
  try {
    gitDirStat = await lstat(gitDir);
  } catch {
    return { status: 'skipped', reason: 'non-git' };
  }

  if (!gitDirStat.isDirectory()) {
    return { status: 'skipped', reason: 'non-git' };
  }

  const infoDir = path.join(gitDir, 'info');
  const excludePath = path.join(infoDir, 'exclude');
  const entry = relativePath.replaceAll(path.sep, '/');

  let existingEntries = [];
  if (await pathExists(excludePath)) {
    const raw = await readFile(excludePath, 'utf8');
    existingEntries = normalizeExcludeContent(raw);
  }

  if (existingEntries.includes(entry)) {
    return { status: 'skipped', reason: 'exists' };
  }

  if (dryRun) {
    console.log(`[dry-run] exclude ${entry} -> ${excludePath}`);
    return { status: 'added' };
  }

  await mkdir(infoDir, { recursive: true });
  const current = await pathExists(excludePath) ? await readFile(excludePath, 'utf8') : '';
  const needsNewline = current.length > 0 && !current.endsWith('\n');
  const line = `${needsNewline ? '\n' : ''}${entry}\n`;
  await writeFile(excludePath, `${current}${line}`, 'utf8');
  return { status: 'added' };
}

async function listDirectoryEntries(dirPath) {
  if (!(await pathExists(dirPath))) {
    return [];
  }

  try {
    return await readdir(dirPath, { withFileTypes: true });
  } catch {
    return [];
  }
}

async function isDirectoryOrSymlinkToDir(entry, dirPath) {
  if (entry.isDirectory()) {
    return true;
  }
  if (entry.isSymbolicLink()) {
    const sourcePath = path.join(dirPath, entry.name);
    const sourceStat = await stat(sourcePath);
    return sourceStat.isDirectory();
  }
  return false;
}

async function distributeSymlink({ sourcePath, targetPath, vessel, dryRun, summary, addExclude = true }) {
  if (dryRun) {
    console.log(`[dry-run] symlink ${sourcePath} -> ${targetPath}`);
  }

  const result = await ensureSymlink(sourcePath, targetPath, dryRun);
  if (result.status === 'created') {
    summary.created += 1;
  } else if (result.status === 'updated') {
    summary.updated += 1;
  } else {
    summary.skipped += 1;
  }

  if (addExclude && result.reason !== 'protected') {
    const relPath = path.relative(vessel.target, targetPath);
    await addToGitExclude(vessel.target, relPath, dryRun);
  }
}

async function distributeAgents(vessel, crew, summary, dryRun) {
  const claimedTargets = new Set();

  for (const sourceDir of crew.agents) {
    const entries = await listDirectoryEntries(sourceDir);
    for (const entry of entries) {
      if (!entry.isFile()) {
        continue;
      }

      const parsed = parseAgentFileName(entry.name, crew.assistants);
      if (!parsed) {
        continue;
      }
      if (parsed.unknownAssistant) {
        console.warn(
          `[warn] ${vessel.name}: skipping agent ${entry.name} (unknown assistant ${parsed.unknownAssistant})`,
        );
        continue;
      }

      const assistants = parsed.assistant ? [parsed.assistant] : crew.assistants;
      const sourcePath = path.join(sourceDir, entry.name);
      for (const assistant of assistants) {
        const targetPath = path.join(vessel.target, `.${assistant}`, 'agents', `${parsed.baseName}.md`);
        if (claimedTargets.has(targetPath)) {
          continue;
        }
        claimedTargets.add(targetPath);
        await distributeSymlink({ sourcePath, targetPath, vessel, dryRun, summary });
      }
    }
  }
}

async function distributeCommands(vessel, crew, summary, dryRun) {
  const claimedTargets = new Set();

  for (const sourceDir of crew.commands) {
    const entries = await listDirectoryEntries(sourceDir);
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.md')) {
        continue;
      }

      const parsed = parseAgentFileName(entry.name, crew.assistants);
      if (!parsed) {
        continue;
      }
      if (parsed.unknownAssistant) {
        console.warn(
          `[warn] ${vessel.name}: skipping command ${entry.name} (unknown assistant ${parsed.unknownAssistant})`,
        );
        continue;
      }

      const assistants = parsed.assistant ? [parsed.assistant] : crew.assistants;
      const sourcePath = path.join(sourceDir, entry.name);
      for (const assistant of assistants) {
        const targetPath = path.join(vessel.target, `.${assistant}`, 'commands', `${parsed.baseName}.md`);
        if (claimedTargets.has(targetPath)) {
          continue;
        }
        claimedTargets.add(targetPath);
        await distributeSymlink({ sourcePath, targetPath, vessel, dryRun, summary });
      }
    }
  }
}

async function distributeSkills(vessel, crew, summary, dryRun) {
  const claimedTargets = new Set();

  for (const sourceDir of crew.skills) {
    const entries = await listDirectoryEntries(sourceDir);
    for (const entry of entries) {
      if (!(await isDirectoryOrSymlinkToDir(entry, sourceDir))) {
        continue;
      }
      const sourcePath = path.join(sourceDir, entry.name);

      for (const assistant of crew.assistants) {
        if (assistant === 'hermes') {
          continue;
        }
        const targetPath = path.join(vessel.target, `.${assistant}`, 'skills', entry.name);
        if (claimedTargets.has(targetPath)) {
          continue;
        }
        claimedTargets.add(targetPath);
        await distributeSymlink({ sourcePath, targetPath, vessel, dryRun, summary });
      }
    }
  }
}

async function distributePlugins(vessel, crew, summary, dryRun) {
  const claimedTargets = new Set();

  for (const sourceDir of crew.plugins) {
    const entries = await listDirectoryEntries(sourceDir);
    for (const entry of entries) {
      if (!(await isDirectoryOrSymlinkToDir(entry, sourceDir))) {
        continue;
      }
      const sourcePath = path.join(sourceDir, entry.name);

      for (const assistant of crew.assistants) {
        const targetPath = path.join(vessel.target, `.${assistant}`, 'plugins', entry.name);
        if (claimedTargets.has(targetPath)) {
          continue;
        }
        claimedTargets.add(targetPath);
        await distributeSymlink({ sourcePath, targetPath, vessel, dryRun, summary });
      }
    }
  }
}

async function distributeHermesSkills(fleetCrew, summary, dryRun) {
  if (!fleetCrew?.assistants?.includes('hermes')) {
    return;
  }

  const hermesHome = process.env.HERMES_HOME;
  if (!hermesHome) {
    return;
  }

  const hermesSkillsDir = path.join(hermesHome, 'skills');
  await ensureDir(hermesSkillsDir, dryRun);

  const hermesVessel = { target: hermesHome, name: 'hermes' };
  const claimedTargets = new Set();

  for (const sourceDir of toCrewPathList(fleetCrew.skills)) {
    const entries = await listDirectoryEntries(sourceDir);
    for (const entry of entries) {
      if (!(await isDirectoryOrSymlinkToDir(entry, sourceDir))) {
        continue;
      }
      const sourcePath = path.join(sourceDir, entry.name);

      const targetPath = path.join(hermesSkillsDir, entry.name);
      if (claimedTargets.has(targetPath)) {
        continue;
      }
      claimedTargets.add(targetPath);
      await distributeSymlink({ sourcePath, targetPath, vessel: hermesVessel, dryRun, summary });
    }
  }
}

// All assistant names that fleet has ever supported.  Scanning every name
// (not just the currently configured ones) ensures that stale symlinks left
// behind after an assistant is removed from the manifest are cleaned up.
const ALL_KNOWN_ASSISTANTS = ['claude', 'opencode', 'codex', 'gemini', 'hermes'];

async function cleanVesselBrokenLinks(vessel, crew, dryRun, summary) {
  const seen = new Set();
  const cleanupDirs = [];
  const addDir = (dir) => {
    if (!seen.has(dir)) {
      seen.add(dir);
      cleanupDirs.push(dir);
    }
  };

  addDir(vessel.target);

  for (const assistant of ALL_KNOWN_ASSISTANTS) {
    addDir(path.join(vessel.target, `.${assistant}`));
    addDir(path.join(vessel.target, `.${assistant}`, 'agents'));
    addDir(path.join(vessel.target, `.${assistant}`, 'commands'));
    addDir(path.join(vessel.target, `.${assistant}`, 'skills'));
    addDir(path.join(vessel.target, `.${assistant}`, 'plugins'));
  }

  // Include parent directories of cargo targets so broken cargo symlinks
  // (e.g. after a cargo entry is removed or its target path changes) are
  // cleaned up even when they live in non-assistant subdirectories.
  for (const cargoEntry of Object.values(crew.cargo || {})) {
    const cargoTarget = cargoEntry.target ?? cargoEntry;
    if (typeof cargoTarget === 'string') {
      addDir(path.dirname(path.join(vessel.target, cargoTarget)));
    }
  }

  for (const cleanupDir of cleanupDirs) {
    const removed = await cleanBrokenSymlinks(cleanupDir, { dryRun });
    for (const removedPath of removed) {
      if (dryRun) {
        console.log(`[dry-run] remove broken symlink ${removedPath}`);
      }
      summary.removed += 1;
    }
  }
}

/**
 * Derive the AGENTS.md target path and the corresponding host-specific path.
 *
 * @param {object} vessel
 * @param {object} crew
 * @param {object|null} fleetCrew
 * @returns {{targetPath: string, hostFilePath: string, crewRepoRoot: string}|null}
 */
function deriveAgentsMdPaths(vessel, crew, fleetCrew) {
  const rootAgentsMd = fleetCrew?.agents_md ?? crew.agents_md;
  if (!rootAgentsMd) {
    return null;
  }
  const crewRepoRoot = path.dirname(rootAgentsMd);
  const isCrewRepo = vessel.target && path.resolve(vessel.target) === path.resolve(crewRepoRoot);
  const targetPath =
    crew.agents_md && crew.agents_md !== rootAgentsMd
      ? crew.agents_md
      : isCrewRepo
        ? rootAgentsMd
        : path.join(crewRepoRoot, 'apps', vessel.name, 'AGENTS.md');
  const hostFilePath = targetPath.replace(/\.md$/, `.${os.hostname()}.md`);
  return { targetPath, hostFilePath, crewRepoRoot };
}

/**
 * Load block contents from disk, warning and skipping missing sources.
 *
 * @param {object} vessel
 * @param {Array<{id: string, source: string}>} blocks
 * @param {object} summary
 * @returns {Promise<Array<{id: string, content: string}>>}
 */
async function loadBlockContents(vessel, blocks, summary) {
  const loaded = [];
  for (const block of blocks) {
    if (typeof block.content === 'string') {
      loaded.push({ id: block.id, content: block.content.trimEnd() });
      continue;
    }
    const sourcePath = expandBlockSource(block.source);
    if (!(await pathExists(sourcePath))) {
      console.warn(
        `[warn] ${vessel.name}: block "${block.id}" source missing at ${sourcePath}`,
      );
      summary.blocks_skipped += 1;
      continue;
    }
    const blockContent = await readFile(sourcePath, 'utf8');
    loaded.push({ id: block.id, content: blockContent.trimEnd() });
  }
  return loaded;
}

/**
 * Inject loaded blocks into a target file, creating a stub if needed.
 *
 * @param {object} vessel
 * @param {string} targetPath
 * @param {Array<{id: string, content: string}>} loadedBlocks
 * @param {boolean} dryRun
 * @param {object} summary
 * @param {string} [label] - Optional label for logging (defaults to relative path).
 */
async function injectBlocksIntoFile(vessel, targetPath, loadedBlocks, dryRun, summary, label) {
  if (loadedBlocks.length === 0) {
    return;
  }

  const fileLabel = label ?? path.relative(process.cwd(), targetPath);

  if (dryRun) {
    console.log(
      `[dry-run] inject blocks [${loadedBlocks.map((b) => b.id).join(', ')}] -> ${fileLabel}`,
    );
    summary.blocks_injected += loadedBlocks.length;
    return;
  }

  try {
    const targetExists = await pathExists(targetPath);

    let content;
    if (!targetExists) {
      content = buildStub(vessel.name, loadedBlocks);
      await mkdir(path.dirname(targetPath), { recursive: true });
      await writeFile(targetPath, content, 'utf8');
      const ids = loadedBlocks.map((b) => b.id).join(', ');
      console.log(`[block] ${vessel.name}: created stub ${fileLabel} [${ids}]`);
      summary.blocks_injected += loadedBlocks.length;
      return;
    }

    content = await readFile(targetPath, 'utf8');
    const originalContent = content;
    let injectedCount = 0;
    let skippedCount = 0;

    for (const { id, content: blockContent } of loadedBlocks) {
      const beforeBlock = content;
      const result = injectBlock(content, id, blockContent);
      if (result.status === 'skipped') {
        console.warn(
          `[warn] ${vessel.name}: skipping block "${id}" in ${fileLabel} — ${result.reason}`,
        );
        skippedCount += 1;
      } else {
        const changed = result.content !== beforeBlock;
        if (changed) {
          const verb = result.status === 'appended' ? 'appended' : 'updated';
          console.log(`[block] ${vessel.name}: ${verb} ${id} -> ${fileLabel}`);
        } else {
          console.log(`[block] ${vessel.name}: in sync ${id} -> ${fileLabel}`);
        }
        content = result.content;
        injectedCount += 1;
      }
    }

    if (content !== originalContent) {
      await writeFile(targetPath, content, 'utf8');
    }

    summary.blocks_injected += injectedCount;
    summary.blocks_skipped += skippedCount;
  } catch (error) {
    if (!['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error?.code)) {
      throw error;
    }
    console.warn(
      `[warn] ${vessel.name}: skipping block injection at ${targetPath} — ${error.code.toLowerCase()}`,
    );
    summary.blocks_skipped += loadedBlocks.length;
  }
}

/**
 * Inject configured blocks into the vessel's AGENTS.md inside the crew repo.
 *
 * Common (non-host) blocks are injected into the versioned AGENTS.md.
 * Host-specific blocks (those with %host% in their source path) are stripped
 * from AGENTS.md and injected into a separate AGENTS.<hostname>.md file,
 * which is seeded with the current AGENTS.md content so it contains both
 * common and host blocks.
 *
 * @param {object} vessel
 * @param {object} crew
 * @param {object|null} fleetCrew
 * @param {object} options
 * @param {object} summary
 */
async function injectBlocks(vessel, crew, fleetCrew, options, summary) {
  const { dryRun = false } = options;

  const paths = deriveAgentsMdPaths(vessel, crew, fleetCrew);
  if (!paths) {
    console.warn(
      `[warn] ${vessel.name}: skipping block injection — agents_md not set; cannot derive crew repo root`,
    );
    return;
  }

  const { targetPath, hostFilePath, crewRepoRoot } = paths;

  const hostBlocks = crew.blocks?.filter((b) => b.isHostBlock) ?? [];
  const commonBlocks = crew.blocks?.filter((b) => !b.isHostBlock && b.id !== 'FLEET') ?? [];
  if (options.fleetTopology) {
    commonBlocks.push({ id: 'FLEET', content: options.fleetTopology });
  }

  // Discover vessel-specific host block from apps/<vessel>/config/blocks/hosts/%host%.md.
  const vesselHostBlockPath = path.join(
    crewRepoRoot,
    'apps',
    vessel.name,
    'config',
    'blocks',
    'hosts',
    `${os.hostname()}.md`,
  );
  if (await pathExists(vesselHostBlockPath)) {
    const safeVesselId = vessel.name.toUpperCase().replace(/[^A-Z0-9]/g, '_');
    hostBlocks.push({
      id: `HOST-${safeVesselId}`,
      source: vesselHostBlockPath,
    });
  }

  // Clean up stale host file when no host blocks are configured.
  if (hostBlocks.length === 0 && (await pathExists(hostFilePath))) {
    if (!dryRun) {
      await unlink(hostFilePath);
    }
    console.log(
      `[block] ${vessel.name}: removed stale host file ${path.relative(process.cwd(), hostFilePath)}`,
    );
  }

  // Ensure host file pattern is excluded from the crew repo.
  await addToGitExclude(crewRepoRoot, '**/AGENTS.*.md', dryRun);

  const totalBlocks = commonBlocks.length + hostBlocks.length;
  if (totalBlocks === 0) {
    return;
  }

  // Strip host block sections from AGENTS.md so they no longer pollute the
  // versioned file (migration from old behaviour where host blocks were
  // injected into AGENTS.md).
  if (hostBlocks.length > 0 && (await pathExists(targetPath))) {
    if (dryRun) {
      console.log(
        `[dry-run] strip host blocks from ${path.relative(process.cwd(), targetPath)}`,
      );
    } else {
      let content = await readFile(targetPath, 'utf8');
      let stripped = false;
      for (const block of hostBlocks) {
        const nextContent = stripBlock(content, block.id);
        if (nextContent !== content) {
          stripped = true;
        }
        content = nextContent;
      }
      if (stripped) {
        await writeFile(targetPath, content, 'utf8');
      }
    }
  }

  // Load and inject common blocks into AGENTS.md.
  const loadedCommonBlocks = await loadBlockContents(vessel, commonBlocks, summary);
  await injectBlocksIntoFile(vessel, targetPath, loadedCommonBlocks, dryRun, summary);

  // Load and inject host blocks into AGENTS.<hostname>.md.
  if (hostBlocks.length > 0) {
    const loadedHostBlocks = await loadBlockContents(vessel, hostBlocks, summary);

    if (loadedHostBlocks.length > 0) {
      let hostContent;
      if (await pathExists(targetPath)) {
        hostContent = await readFile(targetPath, 'utf8');
      } else {
        hostContent = buildStub(vessel.name, []);
      }

      for (const { id, content: blockContent } of loadedHostBlocks) {
        const result = injectBlock(hostContent, id, blockContent);
        if (result.status === 'skipped') {
          console.warn(
            `[warn] ${vessel.name}: skipping block "${id}" in host file — ${result.reason}`,
          );
          summary.blocks_skipped += 1;
        } else {
          const changed = result.content !== hostContent;
          const fileLabel = path.relative(process.cwd(), hostFilePath);
          if (changed) {
            const verb = result.status === 'appended' ? 'appended' : 'updated';
            console.log(`[block] ${vessel.name}: ${verb} ${id} -> ${fileLabel}`);
          } else {
            console.log(`[block] ${vessel.name}: in sync ${id} -> ${fileLabel}`);
          }
          hostContent = result.content;
          summary.blocks_injected += 1;
        }
      }

      if (!dryRun) {
        await mkdir(path.dirname(hostFilePath), { recursive: true });
        await writeFile(hostFilePath, hostContent, 'utf8');
      }
    }
  }
}

async function ensureVesselAgentsMdSource(vessel, crew, fleetCrew, options) {
  const { dryRun = false, fitOut = false } = options;
  if (!fitOut || !crew.agents_md || (await pathExists(crew.agents_md))) {
    return false;
  }

  const rootAgentsMd = fleetCrew?.agents_md;
  if (!rootAgentsMd) {
    return false;
  }

  const crewRepoRoot = path.dirname(rootAgentsMd);
  if (vessel.target && path.resolve(vessel.target) === path.resolve(crewRepoRoot)) {
    return false;
  }

  const sourcePath = path.resolve(crew.agents_md);
  const appsRoot = path.resolve(crewRepoRoot, 'apps') + path.sep;
  const vesselAppsRoot = path.resolve(crewRepoRoot, 'apps', vessel.name) + path.sep;
  if (
    !sourcePath.startsWith(appsRoot) ||
    !sourcePath.startsWith(vesselAppsRoot) ||
    path.basename(sourcePath) !== 'AGENTS.md'
  ) {
    console.warn(
      `[warn] ${vessel.name}: refusing to create agents_md outside crew vessel apps dir: ${crew.agents_md}`,
    );
    return false;
  }

  const relSource = path.relative(process.cwd(), sourcePath);
  if (dryRun) {
    console.log(`[dry-run] fit out agents_md stub -> ${relSource}`);
    return true;
  }

  await mkdir(path.dirname(sourcePath), { recursive: true });
  await writeFile(sourcePath, buildStub(vessel.name, []), 'utf8');
  console.log(`[fit-out] ${vessel.name}: created agents_md stub ${relSource}`);
  return true;
}

/**
 * Distribute crew assets into a single vessel workspace.
 * @param {object} vessel
 * @param {object|null} fleetCrew
 * @param {object} options
 * @returns {Promise<{created:number,updated:number,skipped:number,removed:number,blocks_injected:number,blocks_skipped:number}>}
 */
export async function musterVessel(vessel, fleetCrew, options = {}) {
  const {
    dryRun = false,
    fitOut = false,
    composedCargoSources = null,
    plannedGeneratedSources = null,
    rootManifestPath = null,
  } = options;
  const summary = {
    created: 0,
    updated: 0,
    skipped: 0,
    removed: 0,
    // topology_permissions_injected is always 0 here; the counter is set only by the
    // fleet-level injectVesselPermissions/composeVesselConfigs calls in musterVessels, not per vessel.
    topology_permissions_injected: 0,
    blocks_injected: 0,
    blocks_skipped: 0,
  };

  if (!(await pathExists(vessel.target))) {
    console.log(`[skip] ${vessel.name}: not checked out at ${vessel.target}`);
    summary.skipped += 1;
    return summary;
  }

  const fleetCrewContext = vessel.fleetCrew ?? fleetCrew;
  const effectiveVesselCrew = await applyCrewInitVesselConventions(
    vessel,
    fleetCrewContext,
    rootManifestPath,
  );
  const crew = resolveCrewForVessel(fleetCrewContext, effectiveVesselCrew);

  await cleanVesselBrokenLinks(vessel, crew, dryRun, summary);
  await distributeAgents(vessel, crew, summary, dryRun);
  await distributeCommands(vessel, crew, summary, dryRun);
  await distributeSkills(vessel, crew, summary, dryRun);
  await distributePlugins(vessel, crew, summary, dryRun);
  await injectBlocks(vessel, crew, vessel.fleetCrew ?? fleetCrew, options, summary);

  if (crew.agents_md) {
    const agentsMdPlanned = await ensureVesselAgentsMdSource(
      vessel,
      crew,
      vessel.fleetCrew ?? fleetCrew,
      { dryRun, fitOut },
    );
    if (!(await pathExists(crew.agents_md)) && !(dryRun && agentsMdPlanned)) {
      console.warn(`[warn] ${vessel.name}: agents_md source missing at ${crew.agents_md}`);
    } else {
      const hostFilePath = crew.agents_md.replace(/\.md$/, `.${os.hostname()}.md`);
      const hasHostBlocks = crew.blocks?.some((b) => b.isHostBlock) ?? false;
      const useHostFile = hasHostBlocks || (await pathExists(hostFilePath));
      const agentsMdSource = useHostFile ? hostFilePath : crew.agents_md;
      const agentsMdTarget = path.join(vessel.target, 'AGENTS.md');
      // Skip self-referential symlinks (e.g. crew-repo vessel whose per-vessel
      // file lives at the target path itself).
      if (path.resolve(agentsMdTarget) !== path.resolve(agentsMdSource)) {
        await distributeSymlink({
          sourcePath: agentsMdSource,
          targetPath: agentsMdTarget,
          vessel,
          dryRun,
          summary,
        });
      }
    }
  }

  if (crew.claude_md) {
    if (!(await pathExists(crew.claude_md))) {
      console.warn(`[warn] ${vessel.name}: claude_md source missing at ${crew.claude_md}`);
    } else {
      await distributeSymlink({
        sourcePath: crew.claude_md,
        targetPath: path.join(vessel.target, 'CLAUDE.md'),
        vessel,
        dryRun,
        summary,
      });
    }
  }

  for (const [cargoName, cargoEntry] of Object.entries(crew.cargo || {})) {
    const overrideSource = composedCargoSources?.[cargoName] ?? null;
    const cargoSource = overrideSource ?? cargoEntry.source ?? cargoEntry;
    const cargoTarget = cargoEntry.target ?? cargoName;
    const isPlannedGenerated = plannedGeneratedSources?.has(cargoSource) ?? false;
    if (!(await pathExists(cargoSource)) && !(dryRun && isPlannedGenerated)) {
      console.warn(`[warn] ${vessel.name}: cargo source missing at ${cargoSource}`);
      continue;
    }
    await distributeSymlink({
      sourcePath: cargoSource,
      targetPath: path.join(vessel.target, cargoTarget),
      vessel,
      dryRun,
      summary,
    });
  }

  for (const excludePattern of crew.excludes ?? []) {
    await addToGitExclude(vessel.target, excludePattern, dryRun);
  }

  return summary;
}

function mergeSummary(total, current) {
  total.created += current.created;
  total.updated += current.updated;
  total.skipped += current.skipped;
  total.removed += current.removed;
  total.topology_permissions_injected += current.topology_permissions_injected;
  total.blocks_injected += current.blocks_injected;
  total.blocks_skipped += current.blocks_skipped;
}

/**
 * Distribute crew assets across scoped vessels.
 * @param {Array<object>} vessels
 * @param {object} options
 * @returns {Promise<{created:number,updated:number,skipped:number,removed:number}>}
 */
export async function musterVessels(vessels, options = {}) {
  const {
    dryRun = false,
    fitOut = false,
    scope = null,
    fleetCrew = null,
    manifestGraph,
    rootManifestPath,
  } = options;

  const selected = scope
    ? scopeVessels(vessels, {
        targetArg: scope,
        cwd: process.cwd(),
        manifestGraph,
        rootManifestPath,
      })
    : vessels;

  const summary = {
    created: 0,
    updated: 0,
    skipped: 0,
    removed: 0,
    topology_permissions_injected: 0,
    blocks_injected: 0,
    blocks_skipped: 0,
  };

  const fleetTopology = buildFleetTopologyBlock({ fleetCrew, vessels });

  const composition = await composeVesselConfigs(
    selected,
    fleetCrew,
    { dryRun, rootManifestPath },
    summary,
  );

  if (!composition.enabled) {
    await injectVesselPermissions(selected, fleetCrew, { dryRun, rootManifestPath }, summary);

    // Hint: suggest setting agents_md if agents/AGENTS.md exists next to the manifest
    // but agents_md is not configured at the fleet-level crew.
    if (!fleetCrew?.agents_md && rootManifestPath) {
      const conventionalAgentsMd = path.join(path.dirname(rootManifestPath), 'agents', 'AGENTS.md');
      if (await pathExists(conventionalAgentsMd)) {
        const relPath = path.relative(path.dirname(rootManifestPath), conventionalAgentsMd);
        console.log(
          `[info] config composition is disabled. Set agents_md: ${relPath} in your fleet-level crew to enable full compilation of config/agents.json into assistant configs.`,
        );
      }
    }
  }

  for (const vessel of selected) {
    const vesselSummary = await musterVessel(vessel, fleetCrew, {
      dryRun,
      composedCargoSources: composition.generatedCargoSources.get(vessel.name) ?? null,
      plannedGeneratedSources: composition.plannedGeneratedSources,
      rootManifestPath,
      fitOut,
      fleetTopology,
    });
    mergeSummary(summary, vesselSummary);
  }

  await distributeHermesSkills(fleetCrew, summary, dryRun);

  console.log(
    `[muster] created=${summary.created} updated=${summary.updated} skipped=${summary.skipped} removed=${summary.removed} topology_permissions_injected=${summary.topology_permissions_injected} blocks_injected=${summary.blocks_injected} blocks_skipped=${summary.blocks_skipped}`,
  );

  return summary;
}
