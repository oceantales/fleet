import { access, readFile, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { detectVesselFromCwd } from '../lib/vessel-context.js';
import { streamBacklogCommand } from '../lib/backlog.js';
import { runGit } from '../lib/git.js';
import { parseManifestFile, serializeManifest } from '../lib/manifest.js';

function formatAvailableVessels(vessels) {
  const names = (vessels ?? []).map((v) => v.name).filter(Boolean);
  return names.length > 0 ? `Available vessels: ${names.join(', ')}` : 'No vessels configured.';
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

function isScpLikeUrl(value) {
  return /^[^@\s]+@[^:\s]+:.+/.test(value);
}

function isPathLike(value) {
  return (
    path.isAbsolute(value)
    || value.startsWith('./')
    || value.startsWith('../')
    || value.includes('/')
    || value.includes(path.sep)
    || value.endsWith('.git')
  );
}

function isValidRemoteUrl(value) {
  if (!value || /\s/.test(value)) {
    return false;
  }
  if (isScpLikeUrl(value)) {
    return true;
  }
  try {
    const parsed = new URL(value);
    if (!parsed.protocol || !parsed.hostname) {
      return false;
    }
    return ['http:', 'https:', 'ssh:', 'git:', 'file:'].includes(parsed.protocol);
  } catch {
    return isPathLike(value);
  }
}

function updateManifestRemote(rawContent, vesselName, remoteUrl) {
  const lines = rawContent.replace(/\r\n/g, '\n').split('\n');
  const trimmedName = String(vesselName);
  const nameMatch = (value) => {
    if (typeof value !== 'string') return false;
    const stripped = value.replace(/^['"]|['"]$/g, '');
    return stripped === trimmedName;
  };

  let vesselLineIndex = -1;
  let listIndent = null;
  for (let i = 0; i < lines.length; i += 1) {
    const match = lines[i].match(/^(\s*)-\s+name:\s*(.+)$/);
    if (!match) continue;
    if (!nameMatch(match[2].trim())) continue;
    vesselLineIndex = i;
    listIndent = match[1].length;
    break;
  }

  if (vesselLineIndex === -1) {
    return null;
  }

  let blockEnd = lines.length;
  for (let i = vesselLineIndex + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) {
      continue;
    }
    const indentMatch = line.match(/^(\s*)\S/);
    const indent = indentMatch ? indentMatch[1].length : 0;
    if (indent <= listIndent && (line.trim().startsWith('- ') || /^[A-Za-z0-9_-]+:/.test(line.trim()))) {
      blockEnd = i;
      break;
    }
  }

  const remoteLine = `${' '.repeat(listIndent + 2)}remote: ${formatScalar(remoteUrl)}`;
  for (let i = vesselLineIndex + 1; i < blockEnd; i += 1) {
    if (lines[i].trim().startsWith('remote:')) {
      const prefix = lines[i].match(/^\s*/)[0];
      lines[i] = `${prefix}remote: ${formatScalar(remoteUrl)}`;
      return `${lines.join('\n')}`.replace(/\n*$/, '\n');
    }
  }

  lines.splice(vesselLineIndex + 1, 0, remoteLine);
  return `${lines.join('\n')}`.replace(/\n*$/, '\n');
}

// The text edit only looks at `- name:` lines. Accept it only when the result
// still parses and the vessel carries the new remote; otherwise rewrite.
function remoteEditApplied(content, manifestPath, vesselName, remoteUrl) {
  try {
    const { vessels } = parseManifestFile(content, manifestPath);
    return vessels.find((entry) => entry?.name === vesselName)?.remote === remoteUrl;
  } catch {
    return false;
  }
}

async function resolveVessel({ vessels, vesselName, cwd }) {
  if (vesselName) {
    const match = vessels?.find((v) => v.name === vesselName);
    if (match) return match;
    throw new Error(`Vessel '${vesselName}' not found. ${formatAvailableVessels(vessels)}`);
  }

  const detected = await detectVesselFromCwd({ vessels, cwd });
  if (detected) return detected;

  throw new Error(`Not in a vessel directory. Specify a vessel explicitly.\n${formatAvailableVessels(vessels)}`);
}

async function ensureTargetExists(vessel) {
  try {
    await access(vessel.target, constants.F_OK);
  } catch {
    throw new Error(`Vessel target missing on disk: ${vessel.target}`);
  }
}

export async function runVesselBacklog({ vessels, vesselArg, backlogArgs = [], cwd = process.cwd() }) {
  const vessel = await resolveVessel({ vessels, vesselName: vesselArg, cwd });
  await ensureTargetExists(vessel);

  const exitCode = await streamBacklogCommand(backlogArgs, { cwd: vessel.target });
  return { exitCode, vessel };
}

const DEFAULT_SCRIPTS = {
  bootstrap: 'bin/bootstrap',
  start: 'bin/start',
  stop: 'bin/stop',
};

function resolveScript(vessel, scriptName) {
  if (vessel.scripts && scriptName in vessel.scripts) {
    return vessel.scripts[scriptName];
  }
  return DEFAULT_SCRIPTS[scriptName];
}

export async function runVesselScript({ vessels, vesselArg, scriptName, cwd = process.cwd() }) {
  const vessel = await resolveVessel({ vessels, vesselName: vesselArg, cwd });
  await ensureTargetExists(vessel);

  const script = resolveScript(vessel, scriptName);
  if (!script) {
    throw new Error(`Script "${scriptName}" is not configured for vessel "${vessel.name}".`);
  }

  let command;
  let args;
  let shell = false;
  if (Array.isArray(script)) {
    command = script[0];
    args = script.slice(1);
  } else {
    command = script;
    args = [];
    shell = true;
  }

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: vessel.target,
      stdio: 'inherit',
      shell,
    });
    child.on('error', reject);
    child.on('close', (code, signal) => {
      if (signal) {
        reject(new Error(`Script terminated by signal ${signal}`));
      } else {
        resolve({ exitCode: code ?? 0, vessel });
      }
    });
  });
}

async function ensureGitRepository(vessel) {
  const gitDirPath = path.join(vessel.target, '.git');
  try {
    await access(gitDirPath, constants.F_OK);
    return;
  } catch {
    // Fallback to git plumbing for worktrees or alternate git dir setups.
  }

  try {
    await runGit(['rev-parse', '--git-dir'], { cwd: vessel.target });
  } catch {
    throw new Error(`Vessel target is not a git repository: ${vessel.target}`);
  }
}

export async function flagVessel({
  vessels,
  vesselArg,
  remoteUrl,
  push = false,
  cwd = process.cwd(),
  manifestPath,
}) {
  if (typeof remoteUrl !== 'string' || remoteUrl.trim().length === 0) {
    throw new Error('Remote URL is required: fleet vessel [vessel] flag <url> [--push]');
  }

  const cleanRemoteUrl = remoteUrl.trim();
  if (!isValidRemoteUrl(cleanRemoteUrl)) {
    throw new Error('Remote URL must be a valid git URL or file path.');
  }

  const vessel = await resolveVessel({ vessels, vesselName: vesselArg, cwd });
  await ensureTargetExists(vessel);
  await ensureGitRepository(vessel);

  const manifestContent = await readFile(manifestPath, 'utf8');
  const manifestData = parseManifestFile(manifestContent, manifestPath);
  const manifestVessels = Array.isArray(manifestData.vessels) ? [...manifestData.vessels] : [];
  const vesselIndex = manifestVessels.findIndex((entry) => entry?.name === vessel.name);

  if (vesselIndex === -1) {
    throw new Error(`Vessel "${vessel.name}" not found in manifest ${manifestPath}.`);
  }

  let originExists = false;
  try {
    await runGit(['remote', 'get-url', 'origin'], { cwd: vessel.target });
    originExists = true;
  } catch {
    originExists = false;
  }

  if (originExists) {
    await runGit(['remote', 'set-url', 'origin', cleanRemoteUrl], { cwd: vessel.target });
  } else {
    await runGit(['remote', 'add', 'origin', cleanRemoteUrl], { cwd: vessel.target });
  }

  const previousRemote = manifestVessels[vesselIndex]?.remote;
  if (
    typeof previousRemote === 'string'
    && previousRemote.trim().length > 0
    && previousRemote !== 'local'
    && previousRemote !== cleanRemoteUrl
  ) {
    console.warn(
      `[flag] Overriding manifest remote for "${vessel.name}" from ${previousRemote} to ${cleanRemoteUrl}`,
    );
  }

  manifestVessels[vesselIndex] = {
    ...manifestVessels[vesselIndex],
    remote: cleanRemoteUrl,
  };

  const updatedManifest = updateManifestRemote(manifestContent, vessel.name, cleanRemoteUrl);
  if (updatedManifest && remoteEditApplied(updatedManifest, manifestPath, vessel.name, cleanRemoteUrl)) {
    await writeFile(manifestPath, updatedManifest, 'utf8');
  } else {
    const fallback = serializeManifest({
      document: manifestData.document,
      vessels: manifestVessels,
    });
    await writeFile(manifestPath, fallback, 'utf8');
  }

  console.log(`[flag] Set remote for "${vessel.name}" to ${cleanRemoteUrl}`);
  console.log(`[flag] Updated manifest ${manifestPath}`);

  if (push) {
    let branch = '';
    try {
      branch = (await runGit(['branch', '--show-current'], { cwd: vessel.target })).trim();
      if (!branch) {
        throw new Error('Unable to determine current branch for push.');
      }
      await runGit(['push', '-u', 'origin', branch], { cwd: vessel.target });
      console.log(`[flag] Pushed ${branch} to origin`);
    } catch (error) {
      console.error(`[flag] Push failed: ${error.message ?? error}`);
      process.exitCode = 1;
      return {
        vessel,
        pushed: false,
        pushError: error,
      };
    }
  }

  return {
    vessel,
    pushed: push,
  };
}
