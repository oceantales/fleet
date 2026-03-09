import { access, stat, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { constants } from 'node:fs';
import { execSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { execa } from 'execa';
import { FleetConfigError, loadFleetConfig } from '../lib/config.js';
import { runGit } from '../lib/git.js';
import { transferVessel } from './transfer.js';
import {
  addVesselEntry,
  appendIncludeToManifest,
  appendVesselToManifest,
  deriveNameFromRemote,
} from './add.js';

function toPosixPath(filePath) {
  return filePath.split(path.sep).join('/');
}

function appAgentsTemplate(vesselName) {
  return `# Agent Instructions for \`${vesselName}\`

<!-- This file is distributed to the vessel root as AGENTS.md by \`fleet crew muster\`. -->
<!-- Customize this file with repository-specific instructions. -->

## This Repo

<!-- Add repository-specific guidance for ${vesselName} here. -->
`;
}

function toProviderRemoteUrl(url, host) {
  if (!url || !host) {
    return null;
  }

  if (url.startsWith('git@')) {
    const remote = url.replace(/\/+$/, '');
    return remote.endsWith('.git') ? remote : `${remote}.git`;
  }

  if (!url.startsWith('https://')) {
    return null;
  }

  const prefix = `https://${host}/`;
  if (!url.startsWith(prefix)) {
    return null;
  }

  let repoPath = url.slice(prefix.length).replace(/\/+$/, '');
  if (!repoPath) {
    return null;
  }
  if (!repoPath.endsWith('.git')) {
    repoPath = `${repoPath}.git`;
  }

  return `git@${host}:${repoPath}`;
}

async function buildLaunchedVesselCrew({ manifestPath, vesselName }) {
  const manifestDir = path.dirname(manifestPath);
  let config;
  try {
    config = await loadFleetConfig({ cwd: manifestDir });
  } catch {
    return undefined;
  }

  const fleetCrew = config?.crew;
  if (!fleetCrew?.agents_md) {
    return undefined;
  }

  const crewRoot = path.dirname(fleetCrew.agents_md);
  const appAgentsPath = path.join(crewRoot, 'apps', vesselName, 'AGENTS.md');
  await mkdir(path.dirname(appAgentsPath), { recursive: true });
  try {
    await access(appAgentsPath, constants.F_OK);
  } catch {
    await writeFile(appAgentsPath, appAgentsTemplate(vesselName), 'utf8');
  }

  return {
    agents_md: toPosixPath(path.relative(manifestDir, appAgentsPath) || '.'),
  };
}

async function pathIsDirectory(maybePath) {
  try {
    const info = await stat(maybePath);
    return info.isDirectory();
  } catch {
    return false;
  }
}

/**
 * Check if a command exists on the system PATH.
 * @param {string} command - The command name to check
 * @returns {boolean} True if command exists, false otherwise
 */
function commandExists(command) {
  if (!/^[a-zA-Z0-9._-]+$/.test(command)) {
    return false;
  }
  try {
    execSync(`command -v ${command}`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates vessel name to prevent shell injection.
 * @param {string} name - The vessel name to validate
 * @throws {FleetConfigError} If name contains invalid characters
 */
function validateVesselName(name) {
  if (!/^[a-zA-Z0-9._-]+$/.test(name)) {
    throw new FleetConfigError(
      `Invalid vessel name "${name}". Use only alphanumeric characters, dots, hyphens, and underscores.`,
    );
  }
}

/**
 * Check if user is authenticated with the given provider CLI.
 * @param {string} provider - 'gitlab' or 'github'
 * @returns {boolean} True if authenticated, false otherwise
 */
function isAuthenticated(provider) {
  const cmd = provider === 'gitlab' ? 'glab' : 'gh';
  try {
    execSync(`${cmd} auth status`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function resolveRepoRoot(repoPath) {
  const output = await runGit(['rev-parse', '--show-toplevel'], { cwd: repoPath });
  const repoRoot = output.trim();
  if (!repoRoot) {
    throw new FleetConfigError(`Could not determine git root for ${repoPath}.`);
  }
  return repoRoot;
}

async function readOriginRemote(repoPath) {
  const output = await runGit(['remote', 'get-url', 'origin'], { cwd: repoPath });
  const remote = output.trim();
  if (!remote) {
    throw new FleetConfigError(`Repository at ${repoPath} has no origin remote configured.`);
  }
  return remote;
}

async function confirmDefaultYes(question, { assumeYes = false } = {}) {
  if (assumeYes || !input.isTTY || !output.isTTY) {
    return true;
  }

  const rl = createInterface({ input, output });
  try {
    const answer = await rl.question(question);
    const normalized = answer.trim().toLowerCase();
    if (normalized === '' || normalized === 'y' || normalized === 'yes') {
      return true;
    }
    return false;
  } finally {
    rl.close();
  }
}

async function findOwningVessel({ existingVessels, repoRoot, remote }) {
  const byLoadedFleet = existingVessels.find((existing) => {
    const existingTarget = path.resolve(existing.target);
    return existingTarget === repoRoot || existing.remote === remote;
  });
  if (byLoadedFleet) {
    return byLoadedFleet;
  }

  try {
    const ownerFleet = await loadFleetConfig({ cwd: repoRoot });
    return ownerFleet.vessels.find((existing) => {
      const existingTarget = path.resolve(existing.target);
      return existingTarget === repoRoot || existing.remote === remote;
    }) || null;
  } catch {
    return null;
  }
}

async function launchVessel({ name, target, provider, org, isPrivate, defaultBranch, manifestPath, existingVessels }) {
  validateVesselName(name);

  const manifestDir = path.dirname(manifestPath);
  const vesselName = name;
  let manifestTarget = vesselName;
  if (target) {
    manifestTarget = path.isAbsolute(target) ? target : path.join(target, vesselName);
  }
  const effectiveTarget = path.isAbsolute(manifestTarget)
    ? manifestTarget
    : path.resolve(manifestDir, manifestTarget);

  const targetExists = await pathIsDirectory(effectiveTarget);
  if (targetExists) {
    try {
      await resolveRepoRoot(effectiveTarget);
    } catch {
      throw new FleetConfigError(
        `Target path "${effectiveTarget}" exists but is not a git repository. Please use an empty directory or a git repository.`,
      );
    }
  } else {
    await mkdir(effectiveTarget, { recursive: true });
    await runGit(['init', '-b', defaultBranch], { cwd: effectiveTarget });

    const readmePath = path.join(effectiveTarget, 'README.md');
    await writeFile(readmePath, `# ${vesselName}\n\nCreated via Fleet.\n`);

    await runGit(['add', 'README.md'], { cwd: effectiveTarget });
    await runGit(['commit', '-m', 'Initial commit'], { cwd: effectiveTarget });
  }

  let remoteUrl = null;

  if (provider) {
    if (provider === 'gitlab') {
      if (!commandExists('glab')) {
        throw new FleetConfigError('glab CLI is not installed. Install it from https://gitlab.com/gitlab-org/cli');
      }
      if (!isAuthenticated('gitlab')) {
        throw new FleetConfigError(
          'Not authenticated with GitLab. Run "glab auth login" first.',
        );
      }
      const visibility = isPrivate === false ? 'public' : 'private';
      const repoPath = org ? `${org}/${vesselName}` : vesselName;
      try {
        const { stdout } = await execa(
          'glab',
          ['repo', 'create', repoPath, `--${visibility}`, '--description', 'Created via Fleet', '--defaultBranch', defaultBranch],
          { cwd: effectiveTarget },
        );
        const urlMatch = stdout.match(/https?:\/\/[^\s]+/);
        if (urlMatch) {
          remoteUrl = toProviderRemoteUrl(urlMatch[0], 'gitlab.com');
        }
      } catch (error) {
        const errorMsg = error.message || '';
        const remoteUrl = provider === 'gitlab'
          ? `git@gitlab.com:${repoPath}.git`
          : `git@github.com:${repoPath}.git`;
        
        if (errorMsg.toLowerCase().includes('already exists') || errorMsg.toLowerCase().includes('has already been taken')) {
          throw new FleetConfigError(
            `Repository "${repoPath}" already exists.\nTo acquire it, run:\n  fleet acquire ${remoteUrl}`,
          );
        }
        throw new FleetConfigError(`Failed to create GitLab repo: ${error.message}`);
      }
    } else if (provider === 'github') {
      if (!commandExists('gh')) {
        throw new FleetConfigError('gh CLI is not installed. Install it from https://cli.github.com');
      }
      if (!isAuthenticated('github')) {
        throw new FleetConfigError(
          'Not authenticated with GitHub. Run "gh auth login" first.',
        );
      }
      const visibility = isPrivate === false ? 'public' : 'private';
      const repoPath = org ? `${org}/${vesselName}` : vesselName;
      try {
        const { stdout } = await execa(
          'gh',
          ['repo', 'create', repoPath, `--${visibility}`, '--source=.', '--clone=false', '--description', 'Created via Fleet'],
          { cwd: effectiveTarget },
        );
        const urlMatch = stdout.match(/https?:\/\/[^\s]+/);
        if (urlMatch) {
          remoteUrl = toProviderRemoteUrl(urlMatch[0], 'github.com');
        }
      } catch (error) {
        const errorMsg = error.message || '';
        const remoteUrl = `git@github.com:${repoPath}.git`;
        
        if (errorMsg.toLowerCase().includes('already exists')) {
          throw new FleetConfigError(
            `Repository "${repoPath}" already exists.\nTo acquire it, run:\n  fleet acquire ${remoteUrl}`,
          );
        }
        throw new FleetConfigError(`Failed to create GitHub repo: ${error.message}`);
      }
    } else {
      throw new FleetConfigError(`Unknown provider: ${provider}. Use 'gitlab' or 'github'.`);
    }

    if (remoteUrl) {
      await runGit(['remote', 'add', 'origin', remoteUrl], { cwd: effectiveTarget });
    }
  }

  const manifestRemote = remoteUrl || effectiveTarget;
  const vesselCrew = await buildLaunchedVesselCrew({ manifestPath, vesselName });

  await appendVesselToManifest({
    manifestPath,
    existingVessels,
    vessel: {
      name: vesselName,
      remote: manifestRemote,
      target: manifestTarget,
      crew: vesselCrew,
    },
    operationLabel: 'launch',
  });

  return { name: vesselName, target: effectiveTarget, remote: remoteUrl };
}

async function captureExistingRepo({ manifestPath, existingVessels, repoPath, target, name, description, assumeYes = false }) {
  const absolutePath = path.resolve(repoPath);
  const isDir = await pathIsDirectory(absolutePath);
  if (!isDir) {
    throw new FleetConfigError(
      `Path ${absolutePath} is not a directory. Provide a remote URL or a repository directory.`,
    );
  }

  let repoRoot;
  try {
    repoRoot = await resolveRepoRoot(absolutePath);
  } catch (error) {
    if (error.name === 'GitCommandError') {
      throw new FleetConfigError(`Path ${absolutePath} is not a git repository.`);
    }
    throw error;
  }

  let remote;
  try {
    remote = await readOriginRemote(repoRoot);
  } catch (error) {
    if (error.name === 'GitCommandError') {
      throw new FleetConfigError(
        `Repository at ${repoRoot} has no origin remote configured.`,
      );
    }
    throw error;
  }

  const candidateName = name || deriveNameFromRemote(remote) || path.basename(repoRoot);
  if (!candidateName) {
    throw new FleetConfigError(
      'Unable to determine repository name. Please provide a name explicitly.',
    );
  }

  const manifestDir = path.dirname(manifestPath);
  const defaultRelativeTarget = path.relative(manifestDir, repoRoot) || '.';
  let effectiveTarget = defaultRelativeTarget;
  if (target && path.isAbsolute(target)) {
    effectiveTarget = target;
  } else if (target) {
    effectiveTarget = target;
  }

  const owningVessel = await findOwningVessel({ existingVessels, repoRoot, remote });
  if (owningVessel) {
    const currentManifest = path.resolve(manifestPath);
    const owningManifest = path.resolve(owningVessel.source);

    if (currentManifest === owningManifest) {
      throw new FleetConfigError(
        `Vessel "${owningVessel.name}" already belongs to this fleet manifest ${manifestPath}.`,
      );
    }

    const accepted = await confirmDefaultYes(
      `[acquire] Vessel "${owningVessel.name}" already belongs to ${owningVessel.source}. Transfer to ${manifestPath}? [Y/n] `,
      { assumeYes },
    );

    if (!accepted) {
      console.log('[acquire] Transfer skipped by user confirmation.');
      return;
    }

    await transferVessel({
      sourceManifestPath: owningVessel.source,
      vesselName: owningVessel.name,
      targetManifestPath: manifestPath,
      newTarget: effectiveTarget,
      appendVesselName: false,
      allowTargetOutsideFleet: true,
    });
    return;
  }

  await appendVesselToManifest({
    manifestPath,
    existingVessels,
    vessel: {
      name: candidateName,
      remote,
      target: effectiveTarget,
      description,
    },
    operationLabel: 'acquire',
  });
}

export async function acquireVessel({ manifestPath, existingVessels, remote, target, name, description, fleetPath, launch, assumeYes = false }) {
  const includeCandidate = await resolveIncludeCandidate({ manifestPath, fleetPath, target });
  if (includeCandidate) {
    await includeSubFleet({ manifestPath, fleetPath: includeCandidate, includeName: name, operationLabel: 'acquire' });
    return;
  }

  if (launch) {
    if (!name) {
      throw new FleetConfigError('Vessel name is required for --launch: fleet acquire --launch <name>');
    }
    await launchVessel({
      name,
      target: launch.target,
      provider: launch.provider,
      org: launch.org,
      isPrivate: launch.private,
      defaultBranch: launch.defaultBranch,
      manifestPath,
      existingVessels,
    });
    return;
  }

  if (!remote && !launch) {
    throw new FleetConfigError(
      'Remote URL or path is required: fleet acquire <remote|path> [target] [--name <name>] [--description <text>]\nOr use --launch to create a new vessel: fleet acquire --launch <name> [target]',
    );
  }

  const resolvedRemote = remote ? path.resolve(remote) : null;
  const isLocalPath = resolvedRemote ? await pathIsDirectory(resolvedRemote) : false;

  if (isLocalPath) {
    await captureExistingRepo({
      manifestPath,
      existingVessels,
      repoPath: resolvedRemote,
      target,
      name,
      description,
      assumeYes,
    });
    return;
  }

  await addVesselEntry({
    manifestPath,
    existingVessels,
    remote,
    target,
    name,
    description,
    operationLabel: 'acquire',
  });
}

async function includeSubFleet({ manifestPath, fleetPath, includeName, operationLabel }) {
  const manifestDir = path.dirname(manifestPath);
  const resolvedInput = path.isAbsolute(fleetPath)
    ? fleetPath
    : path.resolve(manifestDir, fleetPath);

  const stats = await statMaybe(resolvedInput);
  let finalPath = resolvedInput;
  if (stats && stats.isDirectory()) {
    finalPath = path.join(resolvedInput, '.fleet.yml');
  }

  const exists = await pathExists(finalPath);
  if (!exists) {
    throw new FleetConfigError(
      `Sub-fleet manifest not found at ${fleetPath}. Provide a directory containing .fleet.yml or the manifest file path.`,
    );
  }

  await appendIncludeToManifest({ manifestPath, includePath: finalPath, includeName, operationLabel });
}

async function resolveIncludeCandidate({ manifestPath, fleetPath, target }) {
  if (fleetPath) {
    return fleetPath;
  }

  if (!target || !target.endsWith('.fleet.yml')) {
    return null;
  }

  const manifestDir = path.dirname(manifestPath);
  const resolvedTarget = path.isAbsolute(target)
    ? target
    : path.resolve(manifestDir, target);
  const exists = await pathExists(resolvedTarget);
  if (!exists) {
    return null;
  }
  return target;
}

async function statMaybe(filePath) {
  try {
    return await stat(filePath);
  } catch {
    return null;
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

export { toProviderRemoteUrl };
