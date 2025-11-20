import { stat } from 'node:fs/promises';
import path from 'node:path';
import { FleetConfigError } from '../lib/config.js';
import { runGit } from '../lib/git.js';
import { addBoatEntry, appendBoatToManifest, deriveNameFromRemote } from './add.js';

async function pathIsDirectory(maybePath) {
  try {
    const info = await stat(maybePath);
    return info.isDirectory();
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

async function captureExistingRepo({ manifestPath, existingBoats, repoPath, name, description }) {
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

  await appendBoatToManifest({
    manifestPath,
    existingBoats,
    boat: {
      name: candidateName,
      remote,
      target: repoRoot,
      description,
    },
    operationLabel: 'acquire',
  });
}

export async function acquireBoat({
  manifestPath,
  existingBoats,
  target,
  name,
  description,
}) {
  if (!target) {
    throw new FleetConfigError(
      'Target is required: fleet acquire <remote|path> [name] [description]',
    );
  }

  const resolvedPath = path.resolve(target);
  const isLocalPath = await pathIsDirectory(resolvedPath);

  if (isLocalPath) {
    await captureExistingRepo({
      manifestPath,
      existingBoats,
      repoPath: resolvedPath,
      name,
      description,
    });
    return;
  }

  await addBoatEntry({
    manifestPath,
    existingBoats,
    remote: target,
    name,
    description,
    operationLabel: 'acquire',
  });
}
