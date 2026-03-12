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

/**
 * Assert that a vessel target (or any path) is inside the fleet root directory.
 *
 * The fleet root is the directory containing the manifest file that owns the
 * vessel. All vessel targets must remain within this tree so that muster can
 * produce portable relative paths between sibling vessel directories.
 *
 * Symlink semantics: the check is performed at the location of the symbolic
 * link itself (i.e. the link path), not at the resolved target. This means a
 * symlink whose link path is inside the fleet root passes even if its target
 * resolves outside the tree. This is intentional — the file-system layout
 * visible to the fleet manifest is what matters.
 *
 * @param {string} vesselTarget - Absolute path to the vessel's working directory.
 * @param {string} manifestDir  - Absolute path to the manifest's parent directory (fleet root).
 * @returns {boolean}
 */
export function isInsideFleetRoot(vesselTarget, manifestDir) {
  return isPathInside(vesselTarget, manifestDir);
}
