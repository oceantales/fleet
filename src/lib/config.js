import { access, readFile } from 'fs/promises';
import { constants } from 'fs';
import os from 'os';
import path from 'path';
import { parseSimpleYaml, SimpleYamlError } from './simple-yaml.js';
import {
  VESSEL_PLACEHOLDER,
  expandBlockSource,
  expandHomePath,
  hasVesselPlaceholder,
} from './paths.js';
import { getFlagshipChain, getSquadron } from './vessel-hierarchy.js';
import { STOWAGE_MODES } from './stowage.js';

const DEFAULT_CREW_ASSISTANTS = ['claude', 'opencode', 'codex', 'gemini', 'hermes'];
const SAFE_IDENTIFIER_PATTERN = /^[A-Za-z0-9._-]+$/;
const BLOCK_ID_PATTERN = /^[A-Z][A-Z0-9_]*$/;
const ENSIGN_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const PATH_SEPARATOR_PATTERN = /[\\/]/;

class FleetConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'FleetConfigError';
  }
}

class FleetConfigNotFoundError extends FleetConfigError {
  constructor(message) {
    super(message);
    this.name = 'FleetConfigNotFoundError';
  }
}

async function pathExists(filePath) {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export class FleetConfigLoader {
  constructor({ cwd = process.cwd() } = {}) {
    this.cwd = cwd;
    this.visited = new Set();
    this.vesselMap = new Map();
    this.manifestNames = new Map();
    this.includeGraph = new Map();
    this.manifestCrewMap = new Map();
    this.manifestScriptsMap = new Map();
    this.manifestEnsignMap = new Map();
    this.rootManifestPath = null;
    this.rootCrew = null;
    this.rootScripts = null;
    this.rootEnsign = null;
    this.postMuster = { command: null, cwd: null, skipped: [] };
  }

  async load() {
    const manifestPath = await this.resolveRootManifest();
    this.rootManifestPath = path.resolve(manifestPath);
    await this.collectFromManifest(manifestPath, null);
    this.pruneUnknownCoupledPairs();
    this.validateFlagships();
    const vessels = Array.from(this.vesselMap.values());
    return {
      manifestPath,
      vessels,
      boats: vessels, // legacy alias for backward compatibility
      crew: this.rootCrew,
      scripts: this.rootScripts,
      ensign: this.rootEnsign,
      postMuster: this.postMuster,
      hierarchy: {
        chainOf: (vessel) => getFlagshipChain(vessel, this.vesselMap),
        squadronOf: (vessel) => getSquadron(vessel, this.vesselMap),
      },
    };
  }

  async resolveRootManifest() {
    const manifestPath = await this.findManifestUpwards();
    if (manifestPath) {
      return manifestPath;
    }

    const homePath = path.join(os.homedir(), '.config', 'fleet', 'fleet.yml');
    if (await pathExists(homePath)) {
      return homePath;
    }

    throw new FleetConfigNotFoundError(
      `No Fleet configuration found. Create .fleet.yml in this directory, any parent, or ${homePath}.`,
    );
  }

  async findManifestUpwards() {
    let currentDir = path.resolve(this.cwd);
    while (true) {
      const candidate = path.join(currentDir, '.fleet.yml');
      if (await pathExists(candidate)) {
        return candidate;
      }

      const parent = path.dirname(currentDir);
      if (parent === currentDir) {
        break;
      }
      currentDir = parent;
    }

    return null;
  }

  async collectFromManifest(manifestPath, manifestLabel) {
    const resolved = path.resolve(manifestPath);

    if (this.visited.has(resolved)) {
      throw new FleetConfigError(`Include cycle detected involving ${resolved}`);
    }

    this.visited.add(resolved);

    if (!(await pathExists(resolved))) {
      throw new FleetConfigError(`Manifest file not found: ${resolved}`);
    }

    const rawContent = await readFile(resolved, 'utf8');
    let parsed = {};
    if (rawContent.trim()) {
      try {
        parsed = parseSimpleYaml(rawContent);
      } catch (error) {
        if (error instanceof SimpleYamlError) {
          throw new FleetConfigError(`Failed to parse ${resolved}: ${error.message}`);
        }
        throw error;
      }
    }

    const qualifier = this.deriveManifestQualifier(resolved, manifestLabel);
    if (qualifier && !this.manifestNames.has(resolved)) {
      this.manifestNames.set(resolved, qualifier);
    }

    const manifestEnsign = this.normalizeEnsign(parsed?.ensign, `Manifest ${resolved} ensign`);
    this.manifestEnsignMap.set(resolved, manifestEnsign);
    if (resolved === this.rootManifestPath) {
      this.rootEnsign = manifestEnsign;
    }

    const manifestCrew = await this.parseFleetCrew(parsed?.crew, resolved, manifestEnsign);
    this.manifestCrewMap.set(resolved, manifestCrew);
    if (resolved === this.rootManifestPath) {
      this.rootCrew = manifestCrew;
    }

    // Only the root manifest may execute code; an include can belong to someone else.
    if (resolved === this.rootManifestPath) {
      const hooks = this.normalizeHooks(parsed?.crew?.hooks, `Manifest ${resolved} crew.hooks`);
      if (hooks.post_muster !== undefined) {
        this.postMuster.command = hooks.post_muster;
        this.postMuster.cwd = path.dirname(resolved);
      }
    } else if (parsed?.crew?.hooks?.post_muster !== undefined) {
      // Not validated: the hook never runs here, and an include may target a
      // newer Fleet whose hooks this version would reject.
      this.postMuster.skipped.push(resolved);
    }

    const manifestScripts = this.normalizeScripts(parsed?.scripts, `Manifest ${resolved} scripts`);
    this.manifestScriptsMap.set(resolved, manifestScripts);
    if (resolved === this.rootManifestPath) {
      this.rootScripts = manifestScripts;
    }

    const includes = Array.isArray(parsed?.includes) ? parsed.includes : [];
    const childManifests = [];
    for (const includeEntry of includes) {
      const { includePath, includeName } = this.normalizeIncludeEntry(includeEntry, path.dirname(resolved));
      childManifests.push(includePath);
      await this.collectFromManifest(includePath, includeName);
    }
    this.includeGraph.set(resolved, childManifests);

    const vessels = this.extractVessels(parsed, resolved);
    const manifestVesselNames = new Set();
    for (const vessel of vessels) {
      const vesselName = typeof vessel === 'object' && vessel !== null ? vessel.name : null;
      if (vesselName && manifestVesselNames.has(vesselName)) {
        throw new FleetConfigError(
          `Duplicate vessel name "${vesselName}" found in ${resolved}.`,
        );
      }
      if (vesselName) {
        manifestVesselNames.add(vesselName);
      }
      await this.addVessel(vessel, resolved, manifestCrew, manifestScripts, manifestEnsign);
    }
  }

  extractVessels(parsed, sourcePath) {
    const vessels = Array.isArray(parsed?.vessels) ? parsed.vessels : [];
    const boats = Array.isArray(parsed?.boats) ? parsed.boats : [];

    if (vessels.length > 0 && boats.length > 0) {
      throw new FleetConfigError(
        `Manifest ${sourcePath} must not mix "vessels" and legacy "boats" arrays. Use one or the other.`,
      );
    }

    return vessels.length > 0 ? vessels : boats;
  }

  async addVessel(vessel, sourcePath, fleetCrew, fleetScripts, ensign) {
    if (typeof vessel !== 'object' || vessel === null) {
      throw new FleetConfigError(`Invalid vessel entry in ${sourcePath}; expected an object.`);
    }

    const { name, remote, description, branch, target, flagship, shadow } = vessel;

    if (!name || typeof name !== 'string') {
      throw new FleetConfigError(`Vessel entry in ${sourcePath} is missing a valid name.`);
    }

    if (!remote || typeof remote !== 'string') {
      throw new FleetConfigError(
        `Vessel "${name}" in ${sourcePath} is missing a valid remote git URL.`,
      );
    }

    if (target !== undefined && typeof target !== 'string') {
      throw new FleetConfigError(
        `Vessel "${name}" in ${sourcePath} is missing a valid target directory.`,
      );
    }

    if (shadow !== undefined && typeof shadow !== 'boolean') {
      throw new FleetConfigError(
        `Vessel "${name}" in ${sourcePath} has an invalid shadow field. Expected a boolean.`,
      );
    }

    if (flagship !== undefined) {
      if (typeof flagship !== 'string' || flagship.trim().length === 0) {
        throw new FleetConfigError(
          `Vessel "${name}" in ${sourcePath} has an invalid flagship. Expected a non-empty string.`,
        );
      }
      this.assertSafeIdentifier(flagship.trim(), `Vessel "${name}" flagship`);
    }

    if (vessel?.crew?.hooks !== undefined) {
      throw new FleetConfigError(
        `Vessel "${name}" in ${sourcePath} declares crew.hooks. Hooks are only allowed in the manifest's crew.`,
      );
    }

    const vesselCrew = await this.parseVesselCrew(vessel?.crew, sourcePath, name, fleetCrew);
    const resolvedTarget = target === undefined
      ? this.resolveDefaultTargetPath(name, path.dirname(sourcePath), sourcePath)
      : this.resolveTargetPath(target, path.dirname(sourcePath));

    const effectiveFleetCrew = fleetCrew ?? this.rootCrew;

    const vesselScripts = this.normalizeScripts(
      vessel?.scripts,
      `Vessel "${name}" scripts in ${sourcePath}`,
    );
    const effectiveScripts = { ...(fleetScripts ?? {}), ...vesselScripts };

    const qualifier = this.deriveManifestQualifier(path.resolve(sourcePath));
    const vesselKey = `${path.resolve(sourcePath)}::${name}`;

    this.vesselMap.set(vesselKey, {
      name,
      remote,
      description: typeof description === 'string' ? description : undefined,
      branch: branch && typeof branch === 'string' ? branch : 'main',
      target: resolvedTarget,
      source: sourcePath,
      sourceName: qualifier ?? undefined,
      qualifier,
      crew: vesselCrew,
      fleetCrew: effectiveFleetCrew ?? null,
      ensign,
      scripts: effectiveScripts,
      flagship: flagship ? flagship.trim() : undefined,
      shadow: shadow ?? false,
    });
  }

  deriveManifestQualifier(manifestPath, manifestLabel) {
    const resolved = path.resolve(manifestPath);
    if (resolved === this.rootManifestPath) {
      return null;
    }

    if (typeof manifestLabel === 'string' && manifestLabel.trim().length > 0) {
      return manifestLabel.trim();
    }

    const knownLabel = this.manifestNames.get(resolved);
    if (knownLabel) {
      return knownLabel;
    }

    return path.basename(path.dirname(resolved));
  }

  validateAssistantsList(value, contextLabel) {
    if (!Array.isArray(value)) {
      throw new FleetConfigError(`${contextLabel} must be an array of strings.`);
    }

    const assistants = [];
    for (const entry of value) {
      if (typeof entry !== 'string' || entry.trim().length === 0) {
        throw new FleetConfigError(`${contextLabel} must contain only non-empty strings.`);
      }
      const trimmed = entry.trim();
      this.assertSafeIdentifier(trimmed, `${contextLabel} entry`);
      assistants.push(trimmed);
    }

    return Array.from(new Set(assistants));
  }

  normalizeCrewPathList(value, contextLabel) {
    if (value === undefined) {
      return [];
    }

    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed.length === 0) {
        throw new FleetConfigError(`${contextLabel} path must not be empty.`);
      }
      return [trimmed];
    }

    if (!Array.isArray(value)) {
      throw new FleetConfigError(`${contextLabel} must be a string path or an array of string paths.`);
    }

    return value.map((entry) => {
      if (typeof entry !== 'string' || entry.trim().length === 0) {
        throw new FleetConfigError(`${contextLabel} must contain only non-empty string paths.`);
      }
      return entry.trim();
    });
  }

  normalizeCrewWritablePaths(value, contextLabel) {
    const entries = this.normalizeCrewPathList(value, contextLabel);

    return Array.from(new Set(entries.map((entry) => {
      const normalized = entry.replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/$/, '');
      const segments = normalized.split('/');
      const wildcardSuffix = segments.at(-1) === '**';
      const pathSegments = wildcardSuffix ? segments.slice(0, -1) : segments;

      if (
        path.isAbsolute(normalized)
        || /^[A-Za-z]:\//.test(normalized)
        || normalized === '~'
        || normalized.startsWith('~/')
        || pathSegments.length === 0
        || pathSegments.some((segment) => segment === '' || segment === '.' || segment === '..')
        || pathSegments.some((segment) => /[*?[\]{}]/.test(segment) && segment !== '{vessel}')
        || (!wildcardSuffix && segments.some((segment) => segment.includes('*')))
      ) {
        throw new FleetConfigError(
          `${contextLabel} entries must be crew-relative paths, may use {vessel}, and may end in /**. Found: ${entry}`,
        );
      }

      return `${pathSegments.join('/')}${wildcardSuffix ? '/**' : ''}`;
    })));
  }

  /**
   * Normalize a crew instruction path (`agents_md` / `claude_md`).
   *
   * Fleet-level values may carry the `{vessel}` placeholder so one declaration
   * serves every vessel; vessel-level values may not, because the vessel is
   * already known. The placeholder must be a complete path segment, matching
   * the rule applied to `writable_paths`.
   */
  normalizeCrewInstructionPath(value, contextLabel, { allowVesselPlaceholder }) {
    if (value === undefined) {
      return null;
    }
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new FleetConfigError(`${contextLabel} must be a non-empty string path.`);
    }

    const entry = value.trim();
    if (!hasVesselPlaceholder(entry)) {
      return entry;
    }

    if (!allowVesselPlaceholder) {
      throw new FleetConfigError(
        `${contextLabel} must not use {vessel}; the vessel is already known. Found: ${entry}`,
      );
    }

    const segments = entry.replaceAll('\\', '/').split('/');
    if (segments.some((segment) => segment.includes(VESSEL_PLACEHOLDER) && segment !== VESSEL_PLACEHOLDER)) {
      throw new FleetConfigError(
        `${contextLabel} may use {vessel} only as a complete path segment. Found: ${entry}`,
      );
    }

    return entry;
  }

  normalizeCoupled(value, contextLabel) {
    if (value === undefined) {
      return [];
    }

    if (!Array.isArray(value)) {
      throw new FleetConfigError(`${contextLabel} must be an array of vessel name pairs or groups.`);
    }

    const pairs = [];

    for (let i = 0; i < value.length; i++) {
      const entry = value[i];
      if (!Array.isArray(entry) || entry.length < 2) {
        throw new FleetConfigError(
          `${contextLabel}[${i}] must be an array of at least 2 vessel names.`,
        );
      }

      const names = [];
      for (let j = 0; j < entry.length; j++) {
        const name = entry[j];
        if (typeof name !== 'string' || name.trim().length === 0) {
          throw new FleetConfigError(
            `${contextLabel}[${i}][${j}] must be a non-empty vessel name string.`,
          );
        }
        const trimmed = name.trim();
        this.assertSafeIdentifier(trimmed, `${contextLabel}[${i}][${j}]`);
        if (names.includes(trimmed)) {
          throw new FleetConfigError(
            `${contextLabel}[${i}] contains duplicate vessel name "${trimmed}".`,
          );
        }
        names.push(trimmed);
      }

      // Expand group of N names into all N*(N-1)/2 pairs
      for (let a = 0; a < names.length; a++) {
        for (let b = a + 1; b < names.length; b++) {
          pairs.push([names[a], names[b]]);
        }
      }
    }

    return pairs;
  }

  normalizeCargo(value, contextLabel) {
    if (value === undefined) {
      return {};
    }

    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new FleetConfigError(`${contextLabel} must be a mapping of name to path.`);
    }

    const cargo = {};
    for (const [name, entry] of Object.entries(value)) {
      if (typeof name !== 'string' || name.trim().length === 0) {
        throw new FleetConfigError(`${contextLabel} names must be non-empty strings.`);
      }
      this.assertSafeIdentifier(name.trim(), `${contextLabel} name`);

      // Entry may be a plain string (source path, target defaults to name)
      // or an object with { source, target } for explicit target placement.
      if (typeof entry === 'string') {
        if (entry.trim().length === 0) {
          throw new FleetConfigError(`${contextLabel}.${name} must be a non-empty string path.`);
        }
        cargo[name] = { source: entry.trim(), target: name.trim() };
      } else if (typeof entry === 'object' && entry !== null && !Array.isArray(entry)) {
        if (typeof entry.source !== 'string' || entry.source.trim().length === 0) {
          throw new FleetConfigError(`${contextLabel}.${name}.source must be a non-empty string path.`);
        }
        const target = entry.target ?? name.trim();
        if (typeof target !== 'string' || target.trim().length === 0) {
          throw new FleetConfigError(`${contextLabel}.${name}.target must be a non-empty string path.`);
        }
        if (target.includes('..') || path.isAbsolute(target)) {
          throw new FleetConfigError(`${contextLabel}.${name}.target must be a relative path without "..".`);
        }
        cargo[name] = { source: entry.source.trim(), target: target.trim() };
      } else {
        throw new FleetConfigError(`${contextLabel}.${name} must be a string path or {source, target} object.`);
      }
    }

    return cargo;
  }

  assertSafeIdentifier(value, contextLabel) {
    if (!SAFE_IDENTIFIER_PATTERN.test(value) || value.includes('..') || PATH_SEPARATOR_PATTERN.test(value)) {
      throw new FleetConfigError(
        `${contextLabel} must match ${SAFE_IDENTIFIER_PATTERN} and not include path separators or "..".`,
      );
    }
  }

  normalizeBlocks(value, contextLabel) {
    if (value === undefined) {
      return [];
    }

    if (!Array.isArray(value)) {
      throw new FleetConfigError(`${contextLabel} must be an array of block objects.`);
    }

    return value.map((entry, i) => {
      if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
        throw new FleetConfigError(`${contextLabel}[${i}] must be an object with id and source.`);
      }
      const { id, source } = entry;
      if (typeof id !== 'string' || !BLOCK_ID_PATTERN.test(id)) {
        throw new FleetConfigError(
          `${contextLabel}[${i}].id must match /^[A-Z][A-Z0-9_]*$/ (uppercase identifier). Got: ${JSON.stringify(id)}`,
        );
      }
      if (typeof source !== 'string' || source.trim().length === 0) {
        throw new FleetConfigError(
          `${contextLabel}[${i}].source must be a non-empty string path.`,
        );
      }
      return { id: id.trim(), source: source.trim() };
    });
  }

  normalizeEnsign(value, contextLabel) {
    if (value === undefined) {
      return null;
    }
    if (typeof value !== 'string' || !ENSIGN_PATTERN.test(value)) {
      throw new FleetConfigError(
        `${contextLabel} must match ${ENSIGN_PATTERN}. Got: ${JSON.stringify(value)}`,
      );
    }
    return value;
  }

  normalizeLogbooks(value, contextLabel) {
    if (value === undefined) {
      return [];
    }

    if (!Array.isArray(value)) {
      throw new FleetConfigError(`${contextLabel} must be an array of relative directory paths.`);
    }

    return value.map((entry) => {
      if (typeof entry !== 'string' || entry.trim().length === 0) {
        throw new FleetConfigError(`${contextLabel} must contain only non-empty string paths.`);
      }
      const trimmed = entry.trim();
      if (path.isAbsolute(trimmed) || trimmed === '~' || trimmed.startsWith('~/')) {
        throw new FleetConfigError(`${contextLabel} entries must be relative paths. Found: ${trimmed}`);
      }
      return trimmed;
    });
  }

  resolveCrewPaths(rawCrew, manifestDir, ensign) {
    const resolvedCargo = {};
    for (const [name, cargoEntry] of Object.entries(rawCrew.cargo)) {
      resolvedCargo[name] = {
        source: this.resolveTargetPath(cargoEntry.source, manifestDir),
        target: cargoEntry.target,
      };
    }

    return {
      assistants: [...rawCrew.assistants],
      agents: rawCrew.agents.map((entry) => this.resolveTargetPath(entry, manifestDir)),
      commands: rawCrew.commands.map((entry) => this.resolveTargetPath(entry, manifestDir)),
      skills: rawCrew.skills.map((entry) => this.resolveTargetPath(entry, manifestDir)),
      plugins: rawCrew.plugins.map((entry) => this.resolveTargetPath(entry, manifestDir)),
      agents_md:
        rawCrew.agents_md !== null ? this.resolveTargetPath(rawCrew.agents_md, manifestDir) : null,
      claude_md:
        rawCrew.claude_md !== null ? this.resolveTargetPath(rawCrew.claude_md, manifestDir) : null,
      cargo: resolvedCargo,
      writable_paths: [...rawCrew.writable_paths],
      logbooks: [...rawCrew.logbooks],
      coupled: rawCrew.coupled.map((entry) => [...entry]),
      blocks: rawCrew.blocks.map((block) => ({
        id: block.id,
        source: expandBlockSource(this.resolveTargetPath(block.source, manifestDir), { ensign }),
        isHostBlock: block.source.includes('{host}') || block.source.includes('%host%'),
      })),
      excludes: [...rawCrew.excludes],
      stowage: rawCrew.stowage,
    };
  }

  async warnMissingCrewPaths(crew, contextLabel) {
    const sourcePaths = [
      ...crew.agents,
      ...crew.commands,
      ...crew.skills,
      ...crew.plugins,
      ...Object.values(crew.cargo).map((entry) => entry.source),
      ...(crew.agents_md ? [crew.agents_md] : []),
      ...(crew.claude_md ? [crew.claude_md] : []),
    ];

    for (const sourcePath of sourcePaths) {
      // Templated paths name no single file; muster warns per vessel instead.
      if (hasVesselPlaceholder(sourcePath)) {
        continue;
      }
      if (!(await pathExists(sourcePath))) {
        console.warn(`Fleet warning: ${contextLabel} source path does not exist: ${sourcePath}`);
      }
    }

    for (const block of crew.blocks ?? []) {
      if (!(await pathExists(block.source))) {
        console.warn(
          `Fleet warning: ${contextLabel} block "${block.id}" source path does not exist: ${block.source}`,
        );
      }
    }
  }

  normalizeExcludes(value, contextLabel) {
    if (value === undefined || value === null) {
      return [];
    }
    if (!Array.isArray(value)) {
      throw new FleetConfigError(`${contextLabel} must be an array of strings.`);
    }
    return value.map((entry, i) => {
      if (typeof entry !== 'string' || entry.trim().length === 0) {
        throw new FleetConfigError(`${contextLabel}[${i}] must be a non-empty string.`);
      }
      return entry.trim();
    });
  }

  /**
   * Normalize `crew.stowage`, the destination for fleet's ignore-rule region.
   *
   * Returns `undefined` when unset so that fleet→vessel precedence stays
   * meaningful; the `gitignore` default is applied when the crew is resolved.
   */
  normalizeStowage(value, contextLabel) {
    if (value === undefined || value === null) {
      return undefined;
    }
    if (typeof value !== 'string' || !STOWAGE_MODES.includes(value.trim())) {
      throw new FleetConfigError(
        `${contextLabel} must be one of: ${STOWAGE_MODES.join(', ')}.`,
      );
    }
    return value.trim();
  }

  normalizeScripts(value, contextLabel) {
    if (value === undefined) {
      return {};
    }

    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new FleetConfigError(`${contextLabel} must be an object.`);
    }

    const ALLOWED_KEYS = new Set(['bootstrap', 'start', 'stop']);
    const scripts = {};

    for (const [key, entry] of Object.entries(value)) {
      if (!ALLOWED_KEYS.has(key)) {
        throw new FleetConfigError(
          `${contextLabel} contains unknown key "${key}". Allowed: bootstrap, start, stop.`,
        );
      }

      if (typeof entry === 'string') {
        if (entry.trim().length === 0) {
          throw new FleetConfigError(`${contextLabel}.${key} must be a non-empty string.`);
        }
        scripts[key] = entry.trim();
      } else if (Array.isArray(entry)) {
        const arr = [];
        for (let i = 0; i < entry.length; i += 1) {
          if (typeof entry[i] !== 'string' || entry[i].trim().length === 0) {
            throw new FleetConfigError(`${contextLabel}.${key}[${i}] must be a non-empty string.`);
          }
          arr.push(entry[i].trim());
        }
        scripts[key] = arr;
      } else {
        throw new FleetConfigError(`${contextLabel}.${key} must be a string or an array of strings.`);
      }
    }

    return scripts;
  }

  /**
   * Normalize `crew.hooks`. Values follow `scripts`: a string runs in a shell,
   * an array is one command with its arguments.
   *
   * @param {unknown} value
   * @param {string} contextLabel
   * @returns {{post_muster?: string|string[]}}
   */
  normalizeHooks(value, contextLabel) {
    if (value === undefined) {
      return {};
    }
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new FleetConfigError(`${contextLabel} must be an object.`);
    }

    const isCommand = (entry) => typeof entry === 'string' && entry.trim().length > 0;
    const hooks = {};
    for (const [key, entry] of Object.entries(value)) {
      if (key !== 'post_muster') {
        throw new FleetConfigError(
          `${contextLabel} contains unknown key "${key}". Allowed: post_muster.`,
        );
      }
      const valid = Array.isArray(entry) ? entry.length > 0 && entry.every(isCommand) : isCommand(entry);
      if (!valid) {
        throw new FleetConfigError(
          `${contextLabel}.${key} must be a non-empty string or a non-empty array of non-empty strings.`,
        );
      }
      hooks[key] = Array.isArray(entry) ? [...entry] : entry.trim();
    }
    return hooks;
  }

  normalizeCrewRaw(crewConfig, { contextLabel, defaultAssistants, allowVesselPlaceholder = false }) {
    if (typeof crewConfig !== 'object' || crewConfig === null || Array.isArray(crewConfig)) {
      throw new FleetConfigError(`${contextLabel} must be an object.`);
    }

    const assistants =
      crewConfig.assistants !== undefined
        ? this.validateAssistantsList(crewConfig.assistants, `${contextLabel}.assistants`)
        : defaultAssistants
          ? [...DEFAULT_CREW_ASSISTANTS]
          : undefined;

    return {
      assistants,
      agents: this.normalizeCrewPathList(crewConfig.agents, `${contextLabel}.agents`),
      commands: this.normalizeCrewPathList(crewConfig.commands, `${contextLabel}.commands`),
      skills: this.normalizeCrewPathList(crewConfig.skills, `${contextLabel}.skills`),
      plugins: this.normalizeCrewPathList(crewConfig.plugins, `${contextLabel}.plugins`),
      agents_md: this.normalizeCrewInstructionPath(
        crewConfig.agents_md,
        `${contextLabel}.agents_md`,
        { allowVesselPlaceholder },
      ),
      claude_md: this.normalizeCrewInstructionPath(
        crewConfig.claude_md,
        `${contextLabel}.claude_md`,
        { allowVesselPlaceholder },
      ),
      cargo: this.normalizeCargo(crewConfig.cargo, `${contextLabel}.cargo`),
      writable_paths: this.normalizeCrewWritablePaths(
        crewConfig.writable_paths,
        `${contextLabel}.writable_paths`,
      ),
      logbooks: this.normalizeLogbooks(crewConfig.logbooks, `${contextLabel}.logbooks`),
      coupled: this.normalizeCoupled(crewConfig.coupled, `${contextLabel}.coupled`),
      blocks: this.normalizeBlocks(crewConfig.blocks, `${contextLabel}.blocks`),
      excludes: this.normalizeExcludes(crewConfig.excludes, `${contextLabel}.excludes`),
      stowage: this.normalizeStowage(crewConfig.stowage, `${contextLabel}.stowage`),
    };
  }

  async parseFleetCrew(crewConfig, sourcePath, ensign) {
    if (crewConfig === undefined) {
      return null;
    }

    const rawCrew = this.normalizeCrewRaw(crewConfig, {
      contextLabel: `Manifest ${sourcePath} crew`,
      defaultAssistants: true,
      allowVesselPlaceholder: true,
    });
    const resolvedCrew = this.resolveCrewPaths(rawCrew, path.dirname(sourcePath), ensign);
    await this.warnMissingCrewPaths(resolvedCrew, `Manifest ${sourcePath} crew`);
    return resolvedCrew;
  }

  async parseVesselCrew(crewConfig, sourcePath, vesselName, fleetCrew) {
    if (crewConfig === undefined) {
      return undefined;
    }

    const rawCrew = this.normalizeCrewRaw(crewConfig, {
      contextLabel: `Vessel "${vesselName}" crew in ${sourcePath}`,
      defaultAssistants: false,
    });

    const fleetAssistants = fleetCrew?.assistants ?? DEFAULT_CREW_ASSISTANTS;
    if (rawCrew.assistants !== undefined) {
      for (const assistant of rawCrew.assistants) {
        if (!fleetAssistants.includes(assistant)) {
          throw new FleetConfigError(
            `Vessel "${vesselName}" in ${sourcePath} declares assistant "${assistant}" not present in fleet assistants.`,
          );
        }
      }
    }

    const resolvedCrew = this.resolveCrewPaths(
      {
        ...rawCrew,
        plugins: rawCrew.plugins ?? [],
        assistants: rawCrew.assistants ?? fleetAssistants,
      },
      path.dirname(sourcePath),
      this.manifestEnsignMap.get(path.resolve(sourcePath)) ?? null,
    );
    await this.warnMissingCrewPaths(
      resolvedCrew,
      `Vessel "${vesselName}" crew in ${sourcePath}`,
    );

    const vesselCrew = {};
    if (rawCrew.assistants !== undefined) {
      vesselCrew.assistants = rawCrew.assistants;
    }
    if (resolvedCrew.agents.length > 0) {
      vesselCrew.agents = resolvedCrew.agents;
    }
    if (resolvedCrew.commands.length > 0) {
      vesselCrew.commands = resolvedCrew.commands;
    }
    if (resolvedCrew.skills.length > 0) {
      vesselCrew.skills = resolvedCrew.skills;
    }
    if (resolvedCrew.agents_md !== null) {
      vesselCrew.agents_md = resolvedCrew.agents_md;
    }
    if (resolvedCrew.claude_md !== null) {
      vesselCrew.claude_md = resolvedCrew.claude_md;
    }
    if (Object.keys(resolvedCrew.cargo).length > 0) {
      vesselCrew.cargo = resolvedCrew.cargo;
    }
    if (resolvedCrew.writable_paths.length > 0) {
      vesselCrew.writable_paths = resolvedCrew.writable_paths;
    }
    if (resolvedCrew.logbooks.length > 0) {
      vesselCrew.logbooks = resolvedCrew.logbooks;
    }
    if (resolvedCrew.coupled.length > 0) {
      vesselCrew.coupled = resolvedCrew.coupled;
    }
    if (resolvedCrew.blocks.length > 0) {
      vesselCrew.blocks = resolvedCrew.blocks;
    }
    if (resolvedCrew.excludes.length > 0) {
      vesselCrew.excludes = resolvedCrew.excludes;
    }
    if (resolvedCrew.stowage !== undefined) {
      vesselCrew.stowage = resolvedCrew.stowage;
    }

    return vesselCrew;
  }

  normalizeIncludeEntry(entry, baseDir) {
    if (typeof entry === 'string') {
      return { includePath: this.resolveIncludePath(entry, baseDir), includeName: undefined };
    }

    if (typeof entry === 'object' && entry !== null) {
      const { path: includePathValue, name } = entry;
      if (!includePathValue || typeof includePathValue !== 'string') {
        throw new FleetConfigError('Include object must provide a string "path".');
      }
      if (name !== undefined && typeof name !== 'string') {
        throw new FleetConfigError('Include name must be a string when provided.');
      }
      const resolvedPath = this.resolveIncludePath(includePathValue, baseDir);
      return { includePath: resolvedPath, includeName: name };
    }

    throw new FleetConfigError('Invalid include entry; expected string path or object with path/name.');
  }

  resolveIncludePath(includeValue, baseDir) {
    if (typeof includeValue !== 'string') {
      throw new FleetConfigError(
        `Include entries must be string paths. Found ${typeof includeValue} in ${baseDir}.`,
      );
    }

    const expanded = expandHomePath(includeValue);

    if (path.isAbsolute(expanded)) {
      return expanded;
    }

    return path.resolve(baseDir, expanded);
  }

  resolveTargetPath(targetValue, baseDir) {
    const trimmed = targetValue.trim();
    if (trimmed.length === 0) {
      throw new FleetConfigError('Target path must not be empty.');
    }

    let expanded = expandHomePath(trimmed);

    if (path.isAbsolute(expanded)) {
      return expanded;
    }

    return path.resolve(baseDir, expanded);
  }

  resolveDefaultTargetPath(name, baseDir, sourcePath) {
    const folderName = name.trim();
    if (
      folderName.length === 0
      || folderName === '.'
      || folderName === '..'
      || PATH_SEPARATOR_PATTERN.test(folderName)
    ) {
      throw new FleetConfigError(
        `Vessel "${name}" in ${sourcePath} needs an explicit target because its name cannot be used as a folder name.`,
      );
    }

    return path.resolve(baseDir, folderName);
  }

  pruneUnknownCoupledPairs() {
    const knownVesselNames = new Set(Array.from(this.vesselMap.values(), (vessel) => vessel.name));
    const processed = new Set();

    const maybeProcess = (crew) => {
      if (!crew || processed.has(crew) || !Array.isArray(crew.coupled) || crew.coupled.length === 0) {
        return;
      }
      processed.add(crew);

      const filtered = [];
      for (const pair of crew.coupled) {
        const [left, right] = pair;
        const leftKnown = knownVesselNames.has(left);
        const rightKnown = knownVesselNames.has(right);

        if (!leftKnown) {
          console.warn(`[warn] coupled pair references unknown vessel "${left}"`);
        }
        if (!rightKnown) {
          console.warn(`[warn] coupled pair references unknown vessel "${right}"`);
        }

        if (leftKnown && rightKnown) {
          filtered.push(pair);
        }
      }

      crew.coupled = filtered;
    };

    maybeProcess(this.rootCrew);
    for (const manifestCrew of this.manifestCrewMap.values()) {
      maybeProcess(manifestCrew);
    }
    for (const vessel of this.vesselMap.values()) {
      maybeProcess(vessel.fleetCrew);
      maybeProcess(vessel.crew);
    }
  }

  validateFlagships() {
    // Build manifest-local vessel name sets
    const manifestNames = new Map();
    for (const vessel of this.vesselMap.values()) {
      const source = path.resolve(vessel.source);
      if (!manifestNames.has(source)) {
        manifestNames.set(source, new Set());
      }
      manifestNames.get(source).add(vessel.name);
    }

    // Warn on unknown flagships (same manifest only)
    for (const vessel of this.vesselMap.values()) {
      if (!vessel.flagship) continue;
      const source = path.resolve(vessel.source);
      const names = manifestNames.get(source);
      if (!names.has(vessel.flagship)) {
        console.warn(`[warn] vessel "${vessel.name}" references unknown flagship "${vessel.flagship}"`);
      }
    }

    // Detect cycles
    const cycleVessels = new Set();
    for (const vessel of this.vesselMap.values()) {
      if (!vessel.flagship) continue;
      const startKey = `${path.resolve(vessel.source)}::${vessel.name}`;
      if (cycleVessels.has(startKey)) continue;

      const seen = new Map(); // key -> position in chain
      const chain = [];
      let current = vessel;
      while (current) {
        const key = `${path.resolve(current.source)}::${current.name}`;
        if (seen.has(key)) {
          const cycleStart = seen.get(key);
          for (let i = cycleStart; i < chain.length; i++) {
            cycleVessels.add(chain[i]);
          }
          break;
        }
        if (!current.flagship) break;
        seen.set(key, chain.length);
        chain.push(key);
        const source = path.resolve(current.source);
        const flagshipKey = `${source}::${current.flagship}`;
        current = this.vesselMap.get(flagshipKey);
      }
    }

    // Emit warnings for vessels in cycles and mark them
    for (const key of cycleVessels) {
      const vessel = this.vesselMap.get(key);
      if (vessel) {
        console.warn(`[warn] vessel "${vessel.name}" is part of a cyclic flagship chain`);
        vessel.cycleDetected = true;
      }
    }
  }
}

export async function loadFleetConfig(options = {}) {
  const loader = new FleetConfigLoader(options);
  const result = await loader.load();
  return {
    ...result,
    manifestGraph: loader.includeGraph,
  };
}

export { FleetConfigError, FleetConfigNotFoundError };
