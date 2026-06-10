import { execFileSync } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { FleetConfigError } from '../lib/config.js';
import { parseSimpleYaml, SimpleYamlError } from '../lib/simple-yaml.js';
import { expandHomePath } from '../lib/paths.js';

const DEFAULT_ASSISTANTS = ['claude', 'opencode', 'codex', 'gemini', 'hermes'];

const AGENTS_MD_TEMPLATE = `# Agent Instructions

<!-- This file is distributed to all vessel roots by \`fleet crew muster\`. -->
<!-- Coding assistants (Claude, OpenCode, Codex, Gemini, Hermes) read this file -->
<!-- from the project root for workspace-level instructions. -->

## Project Conventions

<!-- Add your project-wide instructions here. -->
`;

function appAgentsTemplate(vesselName) {
  return `# Agent Instructions for \`${vesselName}\`

<!-- This file is distributed to the vessel root as AGENTS.md by \`fleet crew muster\`. -->
<!-- Customize this file with repository-specific instructions. -->

## This Repo

<!-- Add repository-specific guidance for ${vesselName} here. -->
`;
}

const CLAUDE_MD_TEMPLATE = `# Claude Instructions

<!-- This file is distributed to all vessel roots by \`fleet crew muster\`. -->
<!-- Claude Code reads this file from the project root. -->

## Guidelines

<!-- Add Claude-specific instructions here. -->
`;

const EXAMPLE_AGENT_TEMPLATE = `---
description: Example universal agent distributed to all coding assistants
mode: subagent
tools:
  write: false
  edit: false
  bash: false
---

You are an example agent. Replace this with your own agent definition.

<!-- This file has no assistant suffix, so it is distributed to ALL configured -->
<!-- assistants (claude, opencode, codex, gemini, hermes) by \`fleet crew muster\`. -->
<!-- Rename to your-agent.md or delete this example. -->
`;

const EXAMPLE_OPENCODE_AGENT_TEMPLATE = `---
description: Example OpenCode-specific agent (not distributed to other assistants)
mode: subagent
model: openai/gpt-5.3-codex
tools:
  read: true
  glob: true
  grep: true
  bash: false
---

You are an example OpenCode-specific agent.

<!-- This file is suffixed with .opencode.md, so it is distributed ONLY to -->
<!-- .opencode/agents/example.md by \`fleet crew muster\`. -->
<!-- The suffix is stripped during distribution. -->
<!-- Supported suffixes: .claude.md, .opencode.md, .codex.md, .gemini.md, .hermes.md -->
<!-- Note: .hermes.md files are parsed but skipped during distribution -->
<!-- because Hermes does not use agent files. -->
`;

const EXAMPLE_COMMAND_TEMPLATE = `---
description: Example slash command
---

This is an example command that will be available as /example in coding assistants.

<!-- Commands are distributed to .{assistant}/commands/ by \`fleet crew muster\`. -->
<!-- Rename to your-command.md or delete this example. -->
`;

const CONFIG_CLAUDE_SETTINGS_TEMPLATE = JSON.stringify(
  {
    permissions: {
      allow: [],
      deny: [],
      ask: [],
    },
  },
  null,
  2,
) + '\n';

const CONFIG_OPENCODE_TEMPLATE = JSON.stringify(
  {
    $schema: 'https://opencode.ai/config.json',
    share: 'disabled',
    permission: {
      read: {},
      edit: {},
      bash: {},
    },
  },
  null,
  2,
) + '\n';

const EXAMPLE_SKILL_TEMPLATE = `# Skill: example

Example skill demonstrating the expected skill directory structure.

## When to Use

Use this skill when the user asks about examples or demonstrations.

## Instructions

<!-- Add skill-specific instructions here. -->

## References

- \`references/\` - Reference files for this skill

<!-- Skills are distributed as directory symlinks to .{assistant}/skills/ -->
<!-- by \`fleet crew muster\`. Each skill is a subdirectory containing at -->
<!-- minimum a SKILL.md file. Delete this example and create your own. -->
`;

function toPosixPath(filePath) {
  return filePath.split(path.sep).join('/');
}

async function pathExists(filePath) {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function formatScalar(value) {
  if (value === null) {
    return 'null';
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (typeof value !== 'string') {
    return JSON.stringify(value);
  }

  if (/^[A-Za-z0-9@._~\-/:+]+$/.test(value)) {
    return value;
  }
  return JSON.stringify(value);
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function appendObject(lines, object, indent = '') {
  for (const [key, value] of Object.entries(object)) {
    if (value === undefined) {
      continue;
    }

    if (Array.isArray(value)) {
      if (value.length === 0) {
        lines.push(`${indent}${key}: []`);
      } else {
        lines.push(`${indent}${key}:`);
        for (const item of value) {
          lines.push(`${indent}  - ${formatScalar(item)}`);
        }
      }
      continue;
    }

    if (isObject(value)) {
      const keys = Object.keys(value);
      if (keys.length === 0) {
        continue;
      }
      lines.push(`${indent}${key}:`);
      appendObject(lines, value, `${indent}  `);
      continue;
    }

    lines.push(`${indent}${key}: ${formatScalar(value)}`);
  }
}

function serializeManifest({ includes, vessels, crew }) {
  const lines = [];

  if (includes.length === 0) {
    lines.push('includes: []');
  } else {
    lines.push('includes:');
    for (const include of includes) {
      if (isObject(include)) {
        lines.push(`  - path: ${formatScalar(include.path)}`);
        if (include.name !== undefined) {
          lines.push(`    name: ${formatScalar(include.name)}`);
        }
      } else {
        lines.push(`  - ${formatScalar(include)}`);
      }
    }
  }

  lines.push('');
  if (vessels.length === 0) {
    lines.push('vessels: []');
  } else {
    lines.push('vessels:');
    for (const vessel of vessels) {
      lines.push(`  - name: ${formatScalar(vessel.name)}`);
      if (vessel.remote !== undefined) {
        lines.push(`    remote: ${formatScalar(vessel.remote)}`);
      }
      if (vessel.target !== undefined) {
        lines.push(`    target: ${formatScalar(vessel.target)}`);
      }
      if (vessel.description !== undefined) {
        lines.push(`    description: ${formatScalar(vessel.description)}`);
      }
      if (vessel.branch !== undefined) {
        lines.push(`    branch: ${formatScalar(vessel.branch)}`);
      }

      for (const [key, value] of Object.entries(vessel)) {
        if (['name', 'remote', 'target', 'description', 'branch', 'crew'].includes(key)) {
          continue;
        }
        if (value === undefined || isObject(value) || Array.isArray(value)) {
          continue;
        }
        lines.push(`    ${key}: ${formatScalar(value)}`);
      }

      if (isObject(vessel.crew) && Object.keys(vessel.crew).length > 0) {
        lines.push('    crew:');
        appendObject(lines, vessel.crew, '      ');
      }
    }
  }

  if (isObject(crew) && Object.keys(crew).length > 0) {
    lines.push('');
    lines.push('crew:');
    appendObject(lines, crew, '  ');
  }

  lines.push('');
  return `${lines.join('\n')}\n`;
}

function parseManifest(raw, manifestPath) {
  if (!raw.trim()) {
    return {};
  }

  try {
    return parseSimpleYaml(raw);
  } catch (error) {
    if (error instanceof SimpleYamlError) {
      throw new FleetConfigError(`Failed to parse ${manifestPath}: ${error.message}`);
    }
    throw error;
  }
}

function normalizeLineEndings(content) {
  return content.replace(/\r\n/g, '\n');
}

function ensureTrailingNewline(content) {
  return content.endsWith('\n') ? content : `${content}\n`;
}

function isTopLevelKey(line) {
  return /^[A-Za-z0-9_-]+:\s*/.test(line.trim()) && line.match(/^\S/);
}

function findTopLevelSection(lines, key) {
  const start = lines.findIndex((line) => line.startsWith(`${key}:`));
  if (start === -1) {
    return null;
  }
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (isTopLevelKey(lines[i])) {
      end = i;
      break;
    }
  }
  return { start, end };
}

function normalizeYamlScalar(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/^['"]|['"]$/g, '');
}

function buildVesselEntryLines(vessel, indent = 2) {
  const baseIndent = ' '.repeat(indent);
  return [
    `${baseIndent}- name: ${formatScalar(vessel.name)}`,
    `${baseIndent}  remote: ${formatScalar(vessel.remote)}`,
    `${baseIndent}  target: ${formatScalar(vessel.target)}`,
  ];
}

function resolveListIndent(lines, start, end) {
  for (let i = start + 1; i < end; i += 1) {
    const match = lines[i].match(/^(\s*)-\s+/);
    if (match) {
      return match[1].length;
    }
  }
  return 2;
}

function appendVesselEntry(lines, key, vesselEntryLines) {
  const section = findTopLevelSection(lines, key);
  if (!section) {
    if (lines.length > 0 && lines[lines.length - 1].trim().length > 0) {
      lines.push('');
    }
    lines.push(`${key}:`);
    lines.push(...vesselEntryLines);
    return true;
  }

  const { start, end } = section;
  if (/^\w+:\s*\[\s*\]\s*$/.test(lines[start])) {
    lines[start] = `${key}:`;
    lines.splice(start + 1, 0, ...vesselEntryLines);
    return true;
  }

  lines.splice(end, 0, ...vesselEntryLines);
  return true;
}

function upsertCrewSection(lines, crew) {
  if (!crew || Object.keys(crew).length === 0) {
    return false;
  }

  const section = findTopLevelSection(lines, 'crew');
  if (!section) {
    if (lines.length > 0 && lines[lines.length - 1].trim().length > 0) {
      lines.push('');
    }
    lines.push('crew:');
    appendObject(lines, crew, '  ');
    return true;
  }

  const { start, end } = section;
  const existingKeys = new Set();
  for (let i = start + 1; i < end; i += 1) {
    const match = lines[i].match(/^\s{2}([A-Za-z0-9_-]+):/);
    if (match) {
      existingKeys.add(match[1]);
    }
  }

  const missing = {};
  for (const [key, value] of Object.entries(crew)) {
    if (!existingKeys.has(key)) {
      missing[key] = value;
    }
  }

  if (Object.keys(missing).length === 0) {
    return false;
  }

  const insertLines = [];
  appendObject(insertLines, missing, '  ');
  lines.splice(end, 0, ...insertLines);
  return true;
}

function findVesselBlock(lines, vesselName, vesselKey) {
  const section = findTopLevelSection(lines, vesselKey);
  if (!section) return null;
  const { start, end } = section;

  for (let i = start + 1; i < end; i += 1) {
    const match = lines[i].match(/^(\s*)-\s+name:\s*(.+)$/);
    if (!match) continue;
    const name = normalizeYamlScalar(match[2].trim());
    if (name !== vesselName) continue;

    const listIndent = match[1].length;
    let blockEnd = end;
    for (let j = i + 1; j < end; j += 1) {
      const line = lines[j];
      if (!line.trim() || line.trim().startsWith('#')) {
        continue;
      }
      const indentMatch = line.match(/^(\s*)\S/);
      const indent = indentMatch ? indentMatch[1].length : 0;
      if (indent <= listIndent && line.trim().startsWith('- ')) {
        blockEnd = j;
        break;
      }
    }
    return { start: i, end: blockEnd, indent: listIndent };
  }
  return null;
}

function upsertVesselCrew(lines, vesselName, vesselKey, desiredCrew) {
  if (!desiredCrew || Object.keys(desiredCrew).length === 0) {
    return false;
  }
  const block = findVesselBlock(lines, vesselName, vesselKey);
  if (!block) {
    return false;
  }

  const { start, end, indent } = block;
  let crewLineIndex = -1;
  let crewIndent = 0;
  for (let i = start + 1; i < end; i += 1) {
    const match = lines[i].match(/^(\s*)crew:\s*$/);
    if (match) {
      crewLineIndex = i;
      crewIndent = match[1].length;
      break;
    }
  }

  if (crewLineIndex === -1) {
    const crewLines = [`${' '.repeat(indent + 2)}crew:`];
    appendObject(crewLines, desiredCrew, ' '.repeat(indent + 4));
    lines.splice(end, 0, ...crewLines);
    return true;
  }

  let crewEnd = end;
  for (let i = crewLineIndex + 1; i < end; i += 1) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) {
      continue;
    }
    const indentMatch = line.match(/^(\s*)\S/);
    const indentValue = indentMatch ? indentMatch[1].length : 0;
    if (indentValue <= crewIndent) {
      crewEnd = i;
      break;
    }
  }

  const existingKeys = new Set();
  for (let i = crewLineIndex + 1; i < crewEnd; i += 1) {
    const match = lines[i].match(new RegExp(`^\\s{${crewIndent + 2}}([A-Za-z0-9_-]+):`));
    if (match) {
      existingKeys.add(match[1]);
    }
  }

  const missing = {};
  for (const [key, value] of Object.entries(desiredCrew)) {
    if (!existingKeys.has(key)) {
      missing[key] = value;
    }
  }

  if (Object.keys(missing).length === 0) {
    return false;
  }

  const insertLines = [];
  appendObject(insertLines, missing, ' '.repeat(crewIndent + 2));
  lines.splice(crewEnd, 0, ...insertLines);
  return true;
}

function updateCrewInitManifest({ rawContent, vesselKey, newVessel, fleetCrew, vesselCrewUpdates }) {
  const lines = normalizeLineEndings(rawContent).split('\n');
  if (lines.length === 1 && lines[0] === '') {
    lines.length = 0;
  }
  let changed = false;

  const vesselSection = findTopLevelSection(lines, vesselKey);
  const indent = vesselSection ? resolveListIndent(lines, vesselSection.start, vesselSection.end) : 2;
  const vesselEntryLines = buildVesselEntryLines(newVessel, indent);
  changed = appendVesselEntry(lines, vesselKey, vesselEntryLines) || changed;

  if (fleetCrew) {
    changed = upsertCrewSection(lines, fleetCrew) || changed;
  }

  for (const [name, desiredCrew] of vesselCrewUpdates.entries()) {
    changed = upsertVesselCrew(lines, name, vesselKey, desiredCrew) || changed;
  }

  if (!changed) {
    return null;
  }

  return ensureTrailingNewline(lines.join('\n'));
}

function joinCrewPath(basePath, ...parts) {
  const joined = path.posix.join(basePath, ...parts);
  return toPosixPath(joined);
}

/**
 * Scaffold an agents vessel, initialize git, and wire crew config into the manifest.
 * @param {{manifestPath:string,vessels:Array<object>,name?:string,target?:string|null}} options
 * @returns {Promise<{name:string,target:string,targetRelative:string}>}
 */
export async function crewInit({ manifestPath, vessels, name, target }) {
  const vesselName = (name ?? 'agents').trim();
  if (!vesselName) {
    throw new FleetConfigError('Vessel name must not be empty.');
  }

  const manifestRaw = await readFile(manifestPath, 'utf8');
  const manifest = parseManifest(manifestRaw, manifestPath);
  const includes = Array.isArray(manifest.includes) ? manifest.includes : [];
  const vesselKey = Array.isArray(manifest.vessels)
    ? 'vessels'
    : Array.isArray(manifest.boats)
      ? 'boats'
      : 'vessels';
  const existingManifestVessels = Array.isArray(manifest[vesselKey])
    ? manifest[vesselKey]
    : [];

  const seen = new Set();
  for (const vesselEntry of existingManifestVessels) {
    const entryName = vesselEntry?.name;
    if (typeof entryName !== 'string' || entryName.trim().length === 0) {
      continue;
    }
    if (seen.has(entryName)) {
      throw new FleetConfigError(`Duplicate vessel name "${entryName}" found in ${manifestPath}.`);
    }
    seen.add(entryName);
  }

  if (existingManifestVessels.some((entry) => entry?.name === vesselName)) {
    throw new FleetConfigError(`Vessel "${vesselName}" already exists in ${manifestPath}.`);
  }

  const manifestDir = path.dirname(manifestPath);
  const targetDir = target
    ? path.resolve(expandHomePath(target))
    : path.resolve(path.dirname(manifestPath), vesselName);

  if (await pathExists(targetDir)) {
    throw new FleetConfigError(`Target directory already exists: ${targetDir}`);
  }

  await mkdir(path.join(targetDir, 'agents'), { recursive: true });
  await mkdir(path.join(targetDir, 'commands'), { recursive: true });
  await mkdir(path.join(targetDir, 'config'), { recursive: true });
  await mkdir(path.join(targetDir, 'skills', 'example', 'references'), { recursive: true });
  await mkdir(path.join(targetDir, 'apps'), { recursive: true });

  for (const vessel of vessels) {
    const vesselAppsRoot = path.join(targetDir, 'apps', vessel.name);
    for (const berth of ['agents', 'commands', 'skills']) {
      const leafDir = path.join(vesselAppsRoot, berth);
      await mkdir(leafDir, { recursive: true });
      await writeFile(path.join(leafDir, '.gitkeep'), '', 'utf8');
    }
    await writeFile(path.join(vesselAppsRoot, 'AGENTS.md'), appAgentsTemplate(vessel.name), 'utf8');
  }

  await writeFile(path.join(targetDir, 'AGENTS.md'), AGENTS_MD_TEMPLATE, 'utf8');
  await writeFile(path.join(targetDir, 'CLAUDE.md'), CLAUDE_MD_TEMPLATE, 'utf8');
  await writeFile(path.join(targetDir, 'agents', 'example.md'), EXAMPLE_AGENT_TEMPLATE, 'utf8');
  await writeFile(
    path.join(targetDir, 'agents', 'example.opencode.md'),
    EXAMPLE_OPENCODE_AGENT_TEMPLATE,
    'utf8',
  );
  await writeFile(path.join(targetDir, 'commands', 'example.md'), EXAMPLE_COMMAND_TEMPLATE, 'utf8');
  await writeFile(path.join(targetDir, 'skills', 'example', 'SKILL.md'), EXAMPLE_SKILL_TEMPLATE, 'utf8');
  await writeFile(path.join(targetDir, 'skills', 'example', 'references', '.gitkeep'), '', 'utf8');
  await writeFile(path.join(targetDir, 'config', 'claude-settings.json'), CONFIG_CLAUDE_SETTINGS_TEMPLATE, 'utf8');
  await writeFile(path.join(targetDir, 'config', 'opencode.json'), CONFIG_OPENCODE_TEMPLATE, 'utf8');

  execFileSync('git', ['init'], { cwd: targetDir, stdio: 'pipe' });
  execFileSync('git', ['add', '.'], { cwd: targetDir, stdio: 'pipe' });
  execFileSync(
    'git',
    [
      '-c',
      'user.name=Fleet',
      '-c',
      'user.email=fleet@example.invalid',
      'commit',
      '-m',
      'feat: scaffold agents vessel (generated by fleet crew init)',
    ],
    { cwd: targetDir, stdio: 'pipe' },
  );

  const targetRelativeRaw = path.relative(manifestDir, targetDir) || '.';
  const targetRelative = toPosixPath(targetRelativeRaw);

  const manifestVessels = [...existingManifestVessels, { name: vesselName, remote: 'local', target: targetRelative }];

  const desiredCrew = {
    assistants: DEFAULT_ASSISTANTS,
    agents: joinCrewPath(targetRelative, 'agents/'),
    commands: joinCrewPath(targetRelative, 'commands/'),
    skills: joinCrewPath(targetRelative, 'skills/'),
    agents_md: joinCrewPath(targetRelative, 'AGENTS.md'),
    claude_md: joinCrewPath(targetRelative, 'CLAUDE.md'),
    cargo: {
      claude_settings: {
        source: joinCrewPath(targetRelative, 'config/claude-settings.json'),
        target: '.claude/settings.local.json',
      },
      opencode: {
        source: joinCrewPath(targetRelative, 'config/opencode.json'),
        target: 'opencode.json',
      },
    },
  };

  const fleetCrew = isObject(manifest.crew) ? { ...manifest.crew } : {};
  for (const [key, value] of Object.entries(desiredCrew)) {
    if (fleetCrew[key] === undefined) {
      fleetCrew[key] = value;
    } else if (JSON.stringify(fleetCrew[key]) !== JSON.stringify(value)) {
      console.warn(`[warn] manifest crew.${key} already set; keeping existing value`);
    }
  }

  const vesselCrewUpdates = new Map();
  for (const vesselEntry of manifestVessels) {
    if (!isObject(vesselEntry) || vesselEntry.name === vesselName) {
      continue;
    }

    const desiredVesselCrew = {
      agents: joinCrewPath(targetRelative, `apps/${vesselEntry.name}/agents/`),
      commands: joinCrewPath(targetRelative, `apps/${vesselEntry.name}/commands/`),
      skills: joinCrewPath(targetRelative, `apps/${vesselEntry.name}/skills/`),
      agents_md: joinCrewPath(targetRelative, `apps/${vesselEntry.name}/AGENTS.md`),
    };

    const vesselCrew = isObject(vesselEntry.crew) ? { ...vesselEntry.crew } : {};
    for (const [key, value] of Object.entries(desiredVesselCrew)) {
      if (vesselCrew[key] === undefined) {
        vesselCrew[key] = value;
      } else if (vesselCrew[key] !== value) {
        console.warn(`[warn] vessel ${vesselEntry.name} crew.${key} already set; keeping existing value`);
      }
    }
    vesselEntry.crew = vesselCrew;
    vesselCrewUpdates.set(vesselEntry.name, desiredVesselCrew);
  }

  const updatedManifest = updateCrewInitManifest({
    rawContent: manifestRaw,
    vesselKey,
    newVessel: { name: vesselName, remote: 'local', target: targetRelative },
    fleetCrew,
    vesselCrewUpdates,
  });
  if (updatedManifest) {
    await writeFile(manifestPath, updatedManifest, 'utf8');
  } else {
    const fallback = serializeManifest({
      includes,
      vessels: manifestVessels,
      crew: fleetCrew,
    });
    await writeFile(manifestPath, fallback, 'utf8');
  }

  console.log(`[crew-init] scaffolded vessel at ${targetDir}`);
  console.log(`[crew-init] acquired "${vesselName}" in ${manifestPath}`);
  console.log(`[crew-init] wired fleet and vessel crew paths`);

  return {
    name: vesselName,
    target: targetDir,
    targetRelative,
  };
}
