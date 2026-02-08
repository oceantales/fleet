import { execFileSync } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { FleetConfigError } from '../lib/config.js';
import { parseSimpleYaml, SimpleYamlError } from '../lib/simple-yaml.js';

const DEFAULT_ASSISTANTS = ['claude', 'opencode', 'codex', 'gemini'];

const AGENTS_MD_TEMPLATE = `# Agent Instructions

<!-- This file is distributed to all vessel roots by \`fleet crew muster\`. -->
<!-- Coding assistants (Claude, OpenCode, Codex, Gemini) read this file -->
<!-- from the project root for workspace-level instructions. -->

## Project Conventions

<!-- Add your project-wide instructions here. -->
`;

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
<!-- assistants (claude, opencode, codex, gemini) by \`fleet crew muster\`. -->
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
<!-- Supported suffixes: .claude.md, .opencode.md, .codex.md, .gemini.md -->
`;

const EXAMPLE_COMMAND_TEMPLATE = `---
description: Example slash command
---

This is an example command that will be available as /example in coding assistants.

<!-- Commands are distributed to .{assistant}/commands/ by \`fleet crew muster\`. -->
<!-- Rename to your-command.md or delete this example. -->
`;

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

function joinCrewPath(basePath, ...parts) {
  const joined = path.posix.join(basePath, ...parts);
  return toPosixPath(joined);
}

export async function crewInit({ manifestPath, vessels, name, target }) {
  const vesselName = (name ?? 'agents').trim();
  if (!vesselName) {
    throw new FleetConfigError('Vessel name must not be empty.');
  }

  const manifestDir = path.dirname(manifestPath);
  const targetDir = target
    ? path.resolve(target)
    : path.resolve(path.dirname(manifestPath), vesselName);

  if (await pathExists(targetDir)) {
    throw new FleetConfigError(`Target directory already exists: ${targetDir}`);
  }

  await mkdir(path.join(targetDir, 'agents'), { recursive: true });
  await mkdir(path.join(targetDir, 'commands'), { recursive: true });
  await mkdir(path.join(targetDir, 'skills', 'example', 'references'), { recursive: true });
  await mkdir(path.join(targetDir, 'apps'), { recursive: true });

  for (const vessel of vessels) {
    const vesselAppsRoot = path.join(targetDir, 'apps', vessel.name);
    for (const berth of ['agents', 'commands', 'skills']) {
      const leafDir = path.join(vesselAppsRoot, berth);
      await mkdir(leafDir, { recursive: true });
      await writeFile(path.join(leafDir, '.gitkeep'), '', 'utf8');
    }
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

  const manifestRaw = await readFile(manifestPath, 'utf8');
  const manifest = parseManifest(manifestRaw, manifestPath);
  const includes = Array.isArray(manifest.includes) ? manifest.includes : [];
  const existingManifestVessels = Array.isArray(manifest.vessels)
    ? manifest.vessels
    : Array.isArray(manifest.boats)
      ? manifest.boats
      : [];

  if (existingManifestVessels.some((entry) => entry?.name === vesselName)) {
    throw new FleetConfigError(`Vessel "${vesselName}" already exists in ${manifestPath}.`);
  }

  const manifestVessels = [...existingManifestVessels, { name: vesselName, remote: 'local', target: targetRelative }];

  const desiredCrew = {
    assistants: DEFAULT_ASSISTANTS,
    agents: joinCrewPath(targetRelative, 'agents/'),
    commands: joinCrewPath(targetRelative, 'commands/'),
    skills: joinCrewPath(targetRelative, 'skills/'),
    agents_md: joinCrewPath(targetRelative, 'AGENTS.md'),
    claude_md: joinCrewPath(targetRelative, 'CLAUDE.md'),
  };

  const fleetCrew = isObject(manifest.crew) ? { ...manifest.crew } : {};
  for (const [key, value] of Object.entries(desiredCrew)) {
    if (fleetCrew[key] === undefined) {
      fleetCrew[key] = value;
    } else if (JSON.stringify(fleetCrew[key]) !== JSON.stringify(value)) {
      console.warn(`[warn] manifest crew.${key} already set; keeping existing value`);
    }
  }

  for (const vesselEntry of manifestVessels) {
    if (!isObject(vesselEntry) || vesselEntry.name === vesselName) {
      continue;
    }

    const desiredVesselCrew = {
      agents: joinCrewPath(targetRelative, `apps/${vesselEntry.name}/agents/`),
      commands: joinCrewPath(targetRelative, `apps/${vesselEntry.name}/commands/`),
      skills: joinCrewPath(targetRelative, `apps/${vesselEntry.name}/skills/`),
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
  }

  const updatedManifest = serializeManifest({
    includes,
    vessels: manifestVessels,
    crew: fleetCrew,
  });
  await writeFile(manifestPath, updatedManifest, 'utf8');

  console.log(`[crew-init] scaffolded vessel at ${targetDir}`);
  console.log(`[crew-init] acquired "${vesselName}" in ${manifestPath}`);
  console.log(`[crew-init] wired fleet and vessel crew paths`);

  return {
    name: vesselName,
    target: targetDir,
    targetRelative,
  };
}
