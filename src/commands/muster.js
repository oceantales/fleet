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
import path from 'path';
import { mergeCoupled, parseAgentFileName, resolveCrewForVessel } from '../lib/crew.js';
import { injectBlock, buildStub } from '../lib/blocks.js';
import { isInsideFleetRoot, pathExists } from '../lib/manifest.js';
import { compileToClaude, compileToOpencode, mergeAgentsJson } from '../lib/config-compiler.js';
import {
  computeVesselPermissions,
  computeVesselPermissionsForVessel,
  deepMergePermissions,
} from '../lib/vessel-permissions.js';
import { scopeVessels } from './status.js';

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

async function readJsonFile(filePath, { warnPrefix = null } = {}) {
  const raw = await readFile(filePath, 'utf8');
  try {
    return JSON.parse(raw);
  } catch {
    if (warnPrefix) {
      console.warn(`${warnPrefix}: ${filePath}`);
    }
    return null;
  }
}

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

function resolveCoupledPairs(vessels, fleetCrew) {
  let coupled = Array.isArray(fleetCrew?.coupled) ? fleetCrew.coupled : [];
  for (const vessel of vessels) {
    const vesselCrew = resolveCrewForVessel(vessel.fleetCrew ?? fleetCrew, vessel.crew);
    coupled = mergeCoupled(coupled, vesselCrew.coupled);
  }
  return coupled;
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
 * @param {object} summary - Mutable summary object; increments permissions_injected.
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
  summary.permissions_injected += injectedCount;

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
    warnPrefix: '[warn] config/agents.json contains invalid JSON; skipping config composition',
  });
  if (!baseAgents) {
    return { enabled: false, generatedCargoSources, plannedGeneratedSources };
  }

  const inTreeVessels = resolveInTreeVessels(vessels, rootManifestPath);
  const inTreeNames = new Set(inTreeVessels.map((vessel) => vessel.name));
  const coupled = resolveCoupledPairs(inTreeVessels, fleetCrew);

  for (const vessel of vessels) {
    const addonPath = path.join(crewRepoRoot, 'apps', vessel.name, 'config', 'agents.json');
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
      const topology = computeVesselPermissionsForVessel(vessel, inTreeVessels, coupled);
      summary.permissions_injected +=
        countObjectEntries(topology.opencode.external_directory) + countObjectEntries(topology.opencode.edit);
      opencodeConfig = deepMergePermissions(opencodeConfig, { permission: topology.opencode });
      claudeConfig = deepMergePermissions(claudeConfig, { permissions: topology.claude });
    }

    const vesselConfigDir = path.join(crewRepoRoot, 'apps', vessel.name, 'config');
    const opencodePath = path.join(vesselConfigDir, 'opencode.json');
    const claudePath = path.join(vesselConfigDir, 'claude-settings.json');

    generatedCargoSources.set(vessel.name, {
      opencode: opencodePath,
      claude_settings: claudePath,
    });
    plannedGeneratedSources.add(opencodePath);
    plannedGeneratedSources.add(claudePath);

    if (dryRun) {
      console.log(
        `[dry-run] compose ${vessel.name} opencode external_directory=${countObjectEntries(opencodeConfig.permission?.external_directory)} edit_deny=${countObjectEntries(opencodeConfig.permission?.edit)} -> ${opencodePath}`,
      );
      console.log(
        `[dry-run] compose ${vessel.name} claude allow=${claudeConfig.permissions.allow.length} deny=${claudeConfig.permissions.deny.length} ask=${claudeConfig.permissions.ask.length} -> ${claudePath}`,
      );
      continue;
    }

    await ensureDir(vesselConfigDir, false);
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

      const sourcePath = path.join(sourceDir, entry.name);
      for (const assistant of crew.assistants) {
        const targetPath = path.join(vessel.target, `.${assistant}`, 'commands', entry.name);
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
      if (!entry.isDirectory()) {
        continue;
      }

      const sourcePath = path.join(sourceDir, entry.name);
      for (const assistant of crew.assistants) {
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

async function cleanVesselBrokenLinks(vessel, assistants, dryRun, summary) {
  const cleanupDirs = [vessel.target];
  for (const assistant of assistants) {
    cleanupDirs.push(path.join(vessel.target, `.${assistant}`));
    cleanupDirs.push(path.join(vessel.target, `.${assistant}`, 'agents'));
    cleanupDirs.push(path.join(vessel.target, `.${assistant}`, 'commands'));
    cleanupDirs.push(path.join(vessel.target, `.${assistant}`, 'skills'));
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
 * Inject configured blocks into the vessel's AGENTS.md inside the crew repo.
 * @param {object} vessel
 * @param {object} crew
 * @param {object} options
 * @param {object} summary
 */
async function injectBlocks(vessel, crew, fleetCrew, options, summary) {
  const { dryRun = false } = options;

  if (!crew.blocks || crew.blocks.length === 0) {
    return;
  }

  // Derive crew repo root from the fleet-level agents_md (not the vessel-level
  // override, which may point to a per-vessel file deeper in the tree).
  // agents_md lives at <crew_repo_root>/AGENTS.md → crewRepoRoot = dirname(agents_md).
  // e.g. ~/f/agents/AGENTS.md → crewRepoRoot = ~/f/agents
  // Injection target: <crewRepoRoot>/apps/<vessel>/AGENTS.md
  const rootAgentsMd = fleetCrew?.agents_md ?? crew.agents_md;
  if (!rootAgentsMd) {
    console.warn(
      `[warn] ${vessel.name}: skipping block injection — agents_md not set; cannot derive crew repo root`,
    );
    return;
  }

  const crewRepoRoot = path.dirname(rootAgentsMd);
  const targetPath =
    crew.agents_md && crew.agents_md !== rootAgentsMd
      ? crew.agents_md
      : path.join(crewRepoRoot, 'apps', vessel.name, 'AGENTS.md');

  // Skip injection when the vessel IS the crew repo (e.g. an "agents" vessel
  // whose target resolves to the same directory as crewRepoRoot).
  if (vessel.target && path.resolve(vessel.target) === path.resolve(crewRepoRoot)) {
    return;
  }

  // Load block contents, warn and skip missing sources
  const loadedBlocks = [];
  for (const block of crew.blocks) {
    if (!(await pathExists(block.source))) {
      console.warn(
        `[warn] ${vessel.name}: block "${block.id}" source missing at ${block.source}`,
      );
      summary.blocks_skipped += 1;
      continue;
    }
    const blockContent = await readFile(block.source, 'utf8');
    loadedBlocks.push({ id: block.id, content: blockContent.trimEnd() });
  }

  if (loadedBlocks.length === 0) {
    return;
  }

  if (dryRun) {
    console.log(
      `[dry-run] inject blocks [${loadedBlocks.map((b) => b.id).join(', ')}] -> ${targetPath}`,
    );
    summary.blocks_injected += loadedBlocks.length;
    return;
  }

  const relTarget = path.relative(process.cwd(), targetPath);
  try {
    const targetExists = await pathExists(targetPath);

    let content;
    if (!targetExists) {
      content = buildStub(vessel.name, loadedBlocks);
      await mkdir(path.dirname(targetPath), { recursive: true });
      await writeFile(targetPath, content, 'utf8');
      const ids = loadedBlocks.map((b) => b.id).join(', ');
      console.log(`[block] ${vessel.name}: created stub ${relTarget} [${ids}]`);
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
          `[warn] ${vessel.name}: skipping block "${id}" in ${relTarget} — ${result.reason}`,
        );
        skippedCount += 1;
      } else {
        const changed = result.content !== beforeBlock;
        if (changed) {
          const verb = result.status === 'appended' ? 'appended' : 'updated';
          console.log(`[block] ${vessel.name}: ${verb} ${id} -> ${relTarget}`);
        } else {
          console.log(`[block] ${vessel.name}: in sync ${id} -> ${relTarget}`);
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
 * Distribute crew assets into a single vessel workspace.
 * @param {object} vessel
 * @param {object|null} fleetCrew
 * @param {object} options
 * @returns {Promise<{created:number,updated:number,skipped:number,removed:number,blocks_injected:number,blocks_skipped:number}>}
 */
export async function musterVessel(vessel, fleetCrew, options = {}) {
  const {
    dryRun = false,
    composedCargoSources = null,
    plannedGeneratedSources = null,
  } = options;
  const summary = {
    created: 0,
    updated: 0,
    skipped: 0,
    removed: 0,
    // permissions_injected is always 0 here; the counter is set only by the
    // fleet-level injectVesselPermissions call in musterVessels, not per vessel.
    permissions_injected: 0,
    blocks_injected: 0,
    blocks_skipped: 0,
  };

  if (!(await pathExists(vessel.target))) {
    console.log(`[skip] ${vessel.name}: not checked out at ${vessel.target}`);
    summary.skipped += 1;
    return summary;
  }

  const crew = resolveCrewForVessel(vessel.fleetCrew ?? fleetCrew, vessel.crew);

  await cleanVesselBrokenLinks(vessel, crew.assistants, dryRun, summary);
  await distributeAgents(vessel, crew, summary, dryRun);
  await distributeCommands(vessel, crew, summary, dryRun);
  await distributeSkills(vessel, crew, summary, dryRun);
  await injectBlocks(vessel, crew, vessel.fleetCrew ?? fleetCrew, options, summary);

  if (crew.agents_md) {
    if (!(await pathExists(crew.agents_md))) {
      console.warn(`[warn] ${vessel.name}: agents_md source missing at ${crew.agents_md}`);
    } else {
      await distributeSymlink({
        sourcePath: crew.agents_md,
        targetPath: path.join(vessel.target, 'AGENTS.md'),
        vessel,
        dryRun,
        summary,
      });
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

  return summary;
}

function mergeSummary(total, current) {
  total.created += current.created;
  total.updated += current.updated;
  total.skipped += current.skipped;
  total.removed += current.removed;
  total.permissions_injected += current.permissions_injected;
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
    permissions_injected: 0,
    blocks_injected: 0,
    blocks_skipped: 0,
  };

  const composition = await composeVesselConfigs(
    selected,
    fleetCrew,
    { dryRun, rootManifestPath },
    summary,
  );

  if (!composition.enabled) {
    await injectVesselPermissions(selected, fleetCrew, { dryRun, rootManifestPath }, summary);
  }

  for (const vessel of selected) {
    const vesselSummary = await musterVessel(vessel, fleetCrew, {
      dryRun,
      composedCargoSources: composition.generatedCargoSources.get(vessel.name) ?? null,
      plannedGeneratedSources: composition.plannedGeneratedSources,
    });
    mergeSummary(summary, vesselSummary);
  }

  console.log(
    `[muster] created=${summary.created} updated=${summary.updated} skipped=${summary.skipped} removed=${summary.removed} permissions_injected=${summary.permissions_injected} blocks_injected=${summary.blocks_injected} blocks_skipped=${summary.blocks_skipped}`,
  );

  return summary;
}
