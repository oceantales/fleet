import { readFile, access, constants } from 'node:fs/promises';
import path from 'node:path';
import { FleetConfigError } from './config.js';

export async function loadManifest(manifestPath) {
  try {
    return await readFile(manifestPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new FleetConfigError(`Manifest not found at ${manifestPath}.`);
    }
    throw error;
  }
}

export async function manifestExists(manifestPath) {
  try {
    await access(manifestPath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export async function pathExists(filePath) {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export function isPathInside(childPath, parentPath) {
  const resolvedChild = path.resolve(childPath);
  const resolvedParent = path.resolve(parentPath);
  return resolvedChild.startsWith(resolvedParent + path.sep) || resolvedChild === resolvedParent;
}

export function isInsideFleetRoot(vesselTarget, manifestDir) {
  return isPathInside(vesselTarget, manifestDir);
}
