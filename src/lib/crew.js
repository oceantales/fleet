import path from 'path';

import { VESSEL_PLACEHOLDER, expandVesselPlaceholder, hasVesselPlaceholder } from './paths.js';
import { DEFAULT_STOWAGE_MODE } from './stowage.js';

/**
 * Pick the effective instruction path for a vessel, expanding `{vessel}` in a
 * fleet-level template. A vessel-level value always wins and is never templated.
 *
 * A fleet-level value without the placeholder names one shared file and is no
 * longer distributed; muster reports it as obsolete.
 */
function resolveInstructionPath(vesselValue, fleetValue, vesselName) {
  if (typeof vesselValue === 'string' && vesselValue.trim().length > 0) {
    return vesselValue;
  }
  if (!hasVesselPlaceholder(fleetValue)) {
    return null;
  }
  return vesselName ? expandVesselPlaceholder(fleetValue, vesselName) : null;
}

export function toArray(value) {
  if (Array.isArray(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    return [value.trim()];
  }
  return [];
}

function mergePathListsWithPrecedence(fleetList, vesselList) {
  const merged = [];
  const seen = new Set();

  for (const entry of [...vesselList, ...fleetList]) {
    if (seen.has(entry)) {
      continue;
    }
    seen.add(entry);
    merged.push(entry);
  }

  return merged;
}

function mergePluginsByDirectoryName(fleetPlugins, vesselPlugins) {
  return mergePathListsWithPrecedence(fleetPlugins, vesselPlugins);
}

function mergeSkillsByDirectoryName(fleetSkills, vesselSkills) {
  // Merge by exact path, preserving vessel-first order so that distributeSkills'
  // claimedTargets set gives vessel-level skills precedence over fleet-level skills
  // when both source directories contain a skill with the same name.
  return mergePathListsWithPrecedence(fleetSkills, vesselSkills);
}

function mergeCargo(fleetCargo = {}, vesselCargo = {}) {
  return {
    ...fleetCargo,
    ...vesselCargo,
  };
}

function mergeLogbooks(fleetLogbooks, vesselLogbooks) {
  return Array.from(new Set([...fleetLogbooks, ...vesselLogbooks]));
}

function mergeBlocksById(fleetBlocks, vesselBlocks) {
  const byId = new Map();
  for (const block of fleetBlocks) {
    byId.set(block.id, block);
  }
  // Vessel entries win on id collision
  for (const block of vesselBlocks) {
    byId.set(block.id, block);
  }
  return Array.from(byId.values());
}

function mergeCoupled(fleetCoupled = [], vesselCoupled = []) {
  const merged = [];
  const seen = new Set();

  for (const pair of [...fleetCoupled, ...vesselCoupled]) {
    if (!Array.isArray(pair) || pair.length !== 2) {
      continue;
    }
    const [left, right] = pair;
    const sorted = [left, right].sort();
    const key = `${sorted[0]}\u0000${sorted[1]}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    merged.push(sorted);
  }

  return merged;
}

export function parseAgentFileName(filename, assistants = []) {
  if (typeof filename !== 'string' || !filename.endsWith('.md')) {
    return null;
  }

  const withoutExtension = filename.slice(0, -3);
  const lastDot = withoutExtension.lastIndexOf('.');

  if (lastDot === -1) {
    return { baseName: withoutExtension, assistant: null, unknownAssistant: null };
  }

  const possibleAssistant = withoutExtension.slice(lastDot + 1);
  const baseName = withoutExtension.slice(0, lastDot);
  if (baseName.length === 0) {
    return null;
  }

  if (assistants.includes(possibleAssistant)) {
    return { baseName, assistant: possibleAssistant, unknownAssistant: null };
  }

  return { baseName, assistant: null, unknownAssistant: possibleAssistant };
}

function mergeExcludes(fleetExcludes = [], vesselExcludes = []) {
  return Array.from(new Set([...fleetExcludes, ...vesselExcludes]));
}

/**
 * Merge fleet-level and vessel-level crew configuration for one vessel.
 *
 * @param {object|null} fleetCrew
 * @param {object|null} vesselCrew
 * @param {string[]} [assistants]
 * @param {string|null} [vesselName] - Required to expand `{vessel}` in a
 *   fleet-level `agents_md` / `claude_md`.
 */
export function resolveCrewForVessel(fleetCrew, vesselCrew, assistants = [], vesselName = null) {
  const effectiveAssistants =
    assistants.length > 0
      ? [...assistants]
      : vesselCrew?.assistants ?? fleetCrew?.assistants ?? ['claude', 'opencode', 'codex', 'gemini', 'hermes'];

  const fleetAgents = toArray(fleetCrew?.agents);
  const vesselAgents = toArray(vesselCrew?.agents);
  const fleetCommands = toArray(fleetCrew?.commands);
  const vesselCommands = toArray(vesselCrew?.commands);
  const fleetSkills = toArray(fleetCrew?.skills);
  const vesselSkills = toArray(vesselCrew?.skills);
  const fleetPlugins = toArray(fleetCrew?.plugins);
  const vesselPlugins = toArray(vesselCrew?.plugins);
  const fleetLogbooks = toArray(fleetCrew?.logbooks);
  const vesselLogbooks = toArray(vesselCrew?.logbooks);
  const fleetWritablePaths = toArray(fleetCrew?.writable_paths);
  const vesselWritablePaths = toArray(vesselCrew?.writable_paths);
  const fleetBlocks = Array.isArray(fleetCrew?.blocks) ? fleetCrew.blocks : [];
  const vesselBlocks = Array.isArray(vesselCrew?.blocks) ? vesselCrew.blocks : [];
  const fleetExcludes = Array.isArray(fleetCrew?.excludes) ? fleetCrew.excludes : [];
  const vesselExcludes = Array.isArray(vesselCrew?.excludes) ? vesselCrew.excludes : [];

  return {
    assistants: effectiveAssistants,
    agents: mergePathListsWithPrecedence(fleetAgents, vesselAgents),
    commands: mergePathListsWithPrecedence(fleetCommands, vesselCommands),
    skills: mergeSkillsByDirectoryName(fleetSkills, vesselSkills),
    plugins: mergePluginsByDirectoryName(fleetPlugins, vesselPlugins),
    agents_md: resolveInstructionPath(vesselCrew?.agents_md, fleetCrew?.agents_md, vesselName),
    claude_md: resolveInstructionPath(vesselCrew?.claude_md, fleetCrew?.claude_md, vesselName),
    cargo: mergeCargo(fleetCrew?.cargo, vesselCrew?.cargo),
    writable_paths: mergePathListsWithPrecedence(fleetWritablePaths, vesselWritablePaths),
    logbooks: mergeLogbooks(fleetLogbooks, vesselLogbooks),
    coupled: mergeCoupled(fleetCrew?.coupled, vesselCrew?.coupled),
    blocks: mergeBlocksById(fleetBlocks, vesselBlocks),
    excludes: mergeExcludes(fleetExcludes, vesselExcludes),
    stowage: vesselCrew?.stowage ?? fleetCrew?.stowage ?? DEFAULT_STOWAGE_MODE,
  };
}

export { mergeCargo, mergeLogbooks, mergeCoupled };

/**
 * Derive the crew repo root from a templated instruction path.
 *
 * The rest of the crew layout is addressed as `<root>/apps/<vessel>/...`, so a
 * template is anchored by the `apps` segment directly before `{vessel}`; the
 * root is that segment's parent. Templates shaped differently yield null and
 * fall through to the directory conventions.
 */
function deriveCrewRootFromInstructionTemplate(value) {
  if (!hasVesselPlaceholder(value)) {
    return null;
  }
  const segments = value.replaceAll('\\', '/').split('/');
  const vesselIndex = segments.indexOf(VESSEL_PLACEHOLDER);
  if (vesselIndex < 1 || segments[vesselIndex - 1] !== 'apps') {
    return null;
  }
  // Callers always pass an absolute, already-resolved path, so the slice keeps
  // the leading empty segment and rejoins as an absolute path. A relative
  // template would slice to nothing; return null rather than claim the root.
  return segments.slice(0, vesselIndex - 1).join('/') || null;
}

/**
 * Derive the crew repository root from configured crew source paths.
 *
 * `agents_md` is deliberately not consulted: a fleet-level value is templated
 * and names no single directory, and a per-vessel value points inside
 * `apps/<vessel>/`, two segments below the root.
 */
export function deriveCrewRootFromConfiguredPaths(crewContext) {
  if (!crewContext || typeof crewContext !== 'object') {
    return null;
  }

  const fromTemplate = deriveCrewRootFromInstructionTemplate(crewContext.agents_md)
    ?? deriveCrewRootFromInstructionTemplate(crewContext.claude_md);
  if (fromTemplate) {
    return fromTemplate;
  }

  const directoryConventions = [
    ['agents', 'agents'],
    ['commands', 'commands'],
    ['skills', 'skills'],
  ];
  for (const [key, expectedLeaf] of directoryConventions) {
    const firstPath = toArray(crewContext[key])[0];
    if (typeof firstPath !== 'string') {
      continue;
    }
    const normalizedPath = firstPath.replace(/[\\/]+$/, '');
    if (path.basename(normalizedPath) === expectedLeaf) {
      return path.dirname(normalizedPath);
    }
  }

  if (
    typeof crewContext.claude_md === 'string'
    && crewContext.claude_md.trim().length > 0
    && !hasVesselPlaceholder(crewContext.claude_md)
  ) {
    const normalizedPath = crewContext.claude_md.replace(/[\\/]+$/, '');
    if (path.basename(normalizedPath) === 'CLAUDE.md') {
      return path.dirname(normalizedPath);
    }
  }

  for (const cargoEntry of Object.values(crewContext.cargo || {})) {
    const cargoSource = cargoEntry?.source ?? cargoEntry;
    if (typeof cargoSource !== 'string' || cargoSource.trim().length === 0) {
      continue;
    }

    const normalizedSource = cargoSource.replace(/[\\/]+$/, '');
    if (path.basename(path.dirname(normalizedSource)) !== 'config') {
      continue;
    }
    if (!['opencode.json', 'claude-settings.json'].includes(path.basename(normalizedSource))) {
      continue;
    }
    return path.dirname(path.dirname(normalizedSource));
  }

  return null;
}

export function findCrewVessel(vessels, fleetCrew) {
  const crewRoot = deriveCrewRootFromConfiguredPaths(fleetCrew);
  if (!crewRoot) {
    return null;
  }
  const resolvedCrewRoot = path.resolve(crewRoot);
  return vessels.find((vessel) => path.resolve(vessel.target) === resolvedCrewRoot) ?? null;
}
