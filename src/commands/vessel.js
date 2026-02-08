import { access, readFile, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { detectVesselFromCwd } from '../lib/vessel-context.js';
import { streamBacklogCommand } from '../lib/backlog.js';
import { runGit } from '../lib/git.js';
import { parseManifestFile, serializeManifest } from './add.js';

function formatAvailableVessels(vessels) {
  const names = (vessels ?? []).map((v) => v.name).filter(Boolean);
  return names.length > 0 ? `Available vessels: ${names.join(', ')}` : 'No vessels configured.';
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

  const vessel = await resolveVessel({ vessels, vesselName: vesselArg, cwd });
  await ensureTargetExists(vessel);
  await ensureGitRepository(vessel);

  const cleanRemoteUrl = remoteUrl.trim();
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

  const manifestContent = await readFile(manifestPath, 'utf8');
  const manifestData = parseManifestFile(manifestContent, manifestPath);
  const manifestVessels = Array.isArray(manifestData.vessels) ? [...manifestData.vessels] : [];
  const vesselIndex = manifestVessels.findIndex((entry) => entry?.name === vessel.name);

  if (vesselIndex === -1) {
    throw new Error(`Vessel "${vessel.name}" not found in manifest ${manifestPath}.`);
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

  const serialized = serializeManifest({
    includes: manifestData.includes,
    crew: manifestData.crew,
    vessels: manifestVessels,
  });
  await writeFile(manifestPath, serialized, 'utf8');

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
