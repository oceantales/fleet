import { readFile, writeFile, rename, mkdir, access, constants } from 'node:fs/promises';
import path from 'node:path';
import { FleetConfigError } from '../lib/config.js';
import { parseManifestFile, serializeManifest } from './add.js';
import { loadManifest } from '../lib/manifest.js';

function isPathInside(childPath, parentPath) {
  const resolvedChild = path.resolve(childPath);
  const resolvedParent = path.resolve(parentPath);
  return resolvedChild.startsWith(resolvedParent + path.sep) || resolvedChild === resolvedParent;
}

async function pathExists(filePath) {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Reanchors a vessel to a new target location within a fleet manifest.
 *
 * @param {Object} options - Options for reanchoring a vessel
 * @param {string} options.manifestPath - Path to the fleet manifest
 * @param {string} options.vesselName - Name of the vessel to reanchor
 * @param {string} options.newTarget - New target path for the vessel
 * @returns {Promise<void>}
 * @throws {FleetConfigError} If vessel name is missing, target is missing, or path validation fails
 */
export async function reanchorVessel({
  manifestPath,
  vesselName,
  newTarget,
}) {
  if (!vesselName) {
    throw new FleetConfigError('Vessel name is required: fleet vessel <vessel> reanchor <new-target>');
  }

  if (!newTarget) {
    throw new FleetConfigError('New target path is required: fleet vessel <vessel> reanchor <new-target>');
  }

  if (path.isAbsolute(newTarget)) {
    throw new FleetConfigError('Target path must be relative, not absolute.');
  }

  const raw = await loadManifest(manifestPath);
  const parsed = parseManifestFile(raw, manifestPath);
  const vesselIndex = parsed.vessels.findIndex((v) => v.name === vesselName);

  if (vesselIndex === -1) {
    const names = parsed.vessels.map((v) => v.name).join(', ');
    throw new FleetConfigError(`Vessel "${vesselName}" not found. Known vessels: ${names || '(none)'}`);
  }

  const vessel = parsed.vessels[vesselIndex];
  const oldTarget = vessel.target;
  const manifestDir = path.dirname(manifestPath);
  const resolvedOldTarget = oldTarget ? path.resolve(manifestDir, oldTarget) : null;

  const effectiveTarget = path.join(newTarget, vesselName);
  const resolvedNewTarget = path.resolve(manifestDir, effectiveTarget);

  if (!isPathInside(resolvedNewTarget, manifestDir)) {
    throw new FleetConfigError(`Target path "${effectiveTarget}" would escape the fleet directory. Use a path inside the manifest directory.`);
  }

  if (!oldTarget) {
    console.warn('[reanchor] Warning: vessel has no target path to move.');
  } else {
    const oldExists = await pathExists(resolvedOldTarget);
    const newExists = await pathExists(resolvedNewTarget);

    if (!oldExists && !newExists) {
      console.warn(`[reanchor] Source target ${resolvedOldTarget} not found and target doesn't exist. Creating target directory.`);
      await mkdir(resolvedNewTarget, { recursive: true });
    } else if (!oldExists && newExists) {
      console.log(`[reanchor] Files already at target ${resolvedNewTarget} (manually moved)`);
    } else if (oldExists && newExists) {
      throw new FleetConfigError(`Both source ${resolvedOldTarget} and target ${resolvedNewTarget} exist. Move files manually or remove one.`);
    } else {
      await mkdir(path.dirname(resolvedNewTarget), { recursive: true });
      await rename(resolvedOldTarget, resolvedNewTarget);
      console.log(`[reanchor] Moved files from ${resolvedOldTarget} to ${resolvedNewTarget}`);
    }
  }

  parsed.vessels[vesselIndex] = {
    ...vessel,
    target: effectiveTarget,
  };

  const serialized = serializeManifest({ includes: parsed.includes, crew: parsed.crew, vessels: parsed.vessels });
  await writeFile(manifestPath, serialized, 'utf8');

  console.log(`[reanchor] Updated target for "${vesselName}" to ${effectiveTarget}`);
  console.log(`[reanchor] Updated manifest ${manifestPath}`);
}
