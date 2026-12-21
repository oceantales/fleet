import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { FleetConfigError } from '../lib/config.js';
import { parseManifestFile, serializeManifest } from '../lib/manifest.js';

export function deriveNameFromRemote(remote) {
  if (!remote || typeof remote !== 'string') {
    return null;
  }
  let candidate = remote.trim();
  if (!candidate) {
    return null;
  }

  try {
    const url = new URL(candidate);
    candidate = url.pathname || candidate;
  } catch {
    const scpMatch = candidate.match(/^[^@]+@[^:]+:(.+)$/);
    if (scpMatch) {
      candidate = scpMatch[1];
    }
  }

  candidate = candidate.replace(/\/+$/, '');
  const segments = candidate.split(/[/\\]/).filter(Boolean);
  if (segments.length === 0) {
    return null;
  }

  const last = segments[segments.length - 1];
  return last.replace(/\.git$/i, '');
}

function normalizeIncludePath(includePath, manifestDir) {
  if (typeof includePath !== 'string' || includePath.trim().length === 0) {
    throw new FleetConfigError('Include path must be a non-empty string.');
  }

  if (path.isAbsolute(includePath)) {
    return includePath;
  }

  return path.resolve(manifestDir, includePath);
}

export async function appendVesselToManifest({
  manifestPath,
  existingVessels,
  vessel,
  operationLabel = 'add',
}) {
  const { name, remote, target, description, branch, crew } = vessel ?? {};

  if (!remote) {
    throw new FleetConfigError(
      `Remote URL is required: fleet ${operationLabel} <remote> [name] [description]`,
    );
  }

  if (!name) {
    throw new FleetConfigError('Vessel name is required before writing to the manifest.');
  }

  if (!target) {
    throw new FleetConfigError('Target path is required before writing to the manifest.');
  }

  const duplicateRemote = existingVessels.find((existing) => existing.remote === remote);
  if (duplicateRemote) {
    throw new FleetConfigError(
      `Remote "${remote}" already exists under vessel "${duplicateRemote.name}".`,
    );
  }

  const duplicateName = existingVessels.find((existing) => existing.name === name);
  if (duplicateName) {
    throw new FleetConfigError(
      `Vessel "${name}" already exists in manifest ${duplicateName.source}. Choose a different name.`,
    );
  }

  let manifestContent;
  try {
    manifestContent = await readFile(manifestPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new FleetConfigError(
        `Cannot ${operationLabel} vessel because manifest ${manifestPath} does not exist. Run "fleet init" first.`,
      );
    }
    throw error;
  }

  const manifestData = parseManifestFile(manifestContent, manifestPath);
  const updatedVessels = Array.isArray(manifestData.vessels)
    ? [...manifestData.vessels]
    : [];

  const nameAlreadyPresent = updatedVessels.some((entry) => entry.name === name);
  if (nameAlreadyPresent) {
    throw new FleetConfigError(`Vessel "${name}" already exists in ${manifestPath}.`);
  }

  updatedVessels.push({
    name,
    remote,
    target,
    description,
    branch,
    crew,
  });

  const serialized = serializeManifest({
    document: manifestData.document,
    vessels: updatedVessels,
  });

  await writeFile(manifestPath, serialized, 'utf8');

  console.log(`[${operationLabel}] Added "${name}" to ${manifestPath}`);
  console.log(`      remote: ${remote}`);
  console.log(`      target: ${target}`);
  if (description) {
    console.log(`      description: ${description}`);
  }
}

export async function appendIncludeToManifest({ manifestPath, includePath, includeName, operationLabel = 'add' }) {
  if (!includePath) {
    throw new FleetConfigError('Include path is required when adding a sub-fleet.');
  }

  let manifestContent;
  try {
    manifestContent = await readFile(manifestPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new FleetConfigError(
        `Cannot ${operationLabel} include because manifest ${manifestPath} does not exist. Run "fleet init" first.`,
      );
    }
    throw error;
  }

  const manifestData = parseManifestFile(manifestContent, manifestPath);
  const manifestDir = path.dirname(manifestPath);
  const normalizedPath = normalizeIncludePath(includePath, manifestDir);

  const updatedIncludes = Array.isArray(manifestData.includes)
    ? [...manifestData.includes]
    : [];

  const existingIndex = updatedIncludes.findIndex((entry) => {
    if (typeof entry === 'string') return normalizeIncludePath(entry, manifestDir) === normalizedPath;
    if (typeof entry === 'object' && entry !== null) {
      return normalizeIncludePath(entry.path, manifestDir) === normalizedPath;
    }
    return false;
  });

  if (existingIndex !== -1) {
    if (includeName) {
      updatedIncludes[existingIndex] = { path: normalizedPath, name: includeName };
    } else {
      throw new FleetConfigError(`Sub-fleet ${normalizedPath} is already included in ${manifestPath}.`);
    }
  } else {
    updatedIncludes.push(includeName ? { path: normalizedPath, name: includeName } : normalizedPath);
  }

  const serialized = serializeManifest({
    document: manifestData.document,
    includes: updatedIncludes,
  });

  await writeFile(manifestPath, serialized, 'utf8');

  const label = includeName ? `${includeName} (${normalizedPath})` : normalizedPath;
  const action = existingIndex !== -1 && includeName ? 'Updated' : 'Included';
  console.log(`[${operationLabel}] ${action} sub-fleet ${label} in ${manifestPath}`);
}

export async function addVesselEntry({
  manifestPath,
  existingVessels,
  remote,
  target,
  name,
  description,
  operationLabel = 'add',
}) {
  if (!remote) {
    throw new FleetConfigError('Remote URL is required: fleet add <remote> [name] [description]');
  }

  const candidateName = name || deriveNameFromRemote(remote);
  if (!candidateName) {
    throw new FleetConfigError('Unable to derive repository name from remote. Please specify a name explicitly.');
  }

  let effectiveTarget = candidateName;
  if (target) {
    effectiveTarget = path.join(target, candidateName);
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
    operationLabel,
  });
}
