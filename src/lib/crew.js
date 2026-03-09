import path from 'path';

function toArray(value) {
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

function mergeSkillsByDirectoryName(fleetSkills, vesselSkills) {
  const byDirectoryName = new Map();

  for (const skillPath of fleetSkills) {
    byDirectoryName.set(path.basename(skillPath), skillPath);
  }

  for (const skillPath of vesselSkills) {
    byDirectoryName.set(path.basename(skillPath), skillPath);
  }

  return Array.from(byDirectoryName.values());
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

export function resolveCrewForVessel(fleetCrew, vesselCrew, assistants = []) {
  const effectiveAssistants =
    assistants.length > 0
      ? [...assistants]
      : vesselCrew?.assistants ?? fleetCrew?.assistants ?? ['claude', 'opencode', 'codex', 'gemini'];

  const fleetAgents = toArray(fleetCrew?.agents);
  const vesselAgents = toArray(vesselCrew?.agents);
  const fleetCommands = toArray(fleetCrew?.commands);
  const vesselCommands = toArray(vesselCrew?.commands);
  const fleetSkills = toArray(fleetCrew?.skills);
  const vesselSkills = toArray(vesselCrew?.skills);
  const fleetLogbooks = toArray(fleetCrew?.logbooks);
  const vesselLogbooks = toArray(vesselCrew?.logbooks);
  const fleetBlocks = Array.isArray(fleetCrew?.blocks) ? fleetCrew.blocks : [];
  const vesselBlocks = Array.isArray(vesselCrew?.blocks) ? vesselCrew.blocks : [];

  return {
    assistants: effectiveAssistants,
    agents: mergePathListsWithPrecedence(fleetAgents, vesselAgents),
    commands: mergePathListsWithPrecedence(fleetCommands, vesselCommands),
    skills: mergeSkillsByDirectoryName(fleetSkills, vesselSkills),
    agents_md: vesselCrew?.agents_md ?? fleetCrew?.agents_md ?? null,
    claude_md: vesselCrew?.claude_md ?? fleetCrew?.claude_md ?? null,
    cargo: mergeCargo(fleetCrew?.cargo, vesselCrew?.cargo),
    logbooks: mergeLogbooks(fleetLogbooks, vesselLogbooks),
    blocks: mergeBlocksById(fleetBlocks, vesselBlocks),
  };
}

export { mergeCargo, mergeLogbooks };
