import { readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { FleetConfigError } from '../lib/config.js';
import { parseManifestFile, serializeManifest } from './add.js';

async function loadManifest(manifestPath) {
  try {
    return await readFile(manifestPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new FleetConfigError(`Manifest not found at ${manifestPath}.`);
    }
    throw error;
  }
}

export async function reanchorVessel({
  manifestPath,
  vesselName,
  newTarget,
  moveFiles = false,
}) {
  if (!vesselName) {
    throw new FleetConfigError('Vessel name is required: fleet reanchor <vessel> <new-target> [--move]');
  }

  if (!newTarget) {
    throw new FleetConfigError('New target path is required: fleet reanchor <vessel> <new-target> [--move]');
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
  const resolvedNewTarget = path.resolve(manifestDir, newTarget);

  if (moveFiles && resolvedOldTarget && resolvedOldTarget !== resolvedNewTarget) {
    try {
      await rename(resolvedOldTarget, resolvedNewTarget);
      console.log(`[reanchor] Moved files from ${resolvedOldTarget} to ${resolvedNewTarget}`);
    } catch (error) {
      if (error.code === 'ENOENT') {
        console.warn(`[reanchor] Source target ${resolvedOldTarget} not found, skipping file move.`);
      } else if (error.code === 'ENOTEMPTY' || error.code === 'EEXIST') {
        throw new FleetConfigError(`Target directory ${resolvedNewTarget} already exists. Remove it first or choose a different path.`);
      } else {
        throw new FleetConfigError(`Failed to move files: ${error.message}`);
      }
    }
  }

  parsed.vessels[vesselIndex] = {
    ...vessel,
    target: newTarget,
  };

  const serialized = serializeManifest({ includes: parsed.includes, crew: parsed.crew, vessels: parsed.vessels });
  await writeFile(manifestPath, serialized, 'utf8');

  console.log(`[reanchor] Updated target for "${vesselName}" to ${newTarget}`);
  console.log(`[reanchor] Updated manifest ${manifestPath}`);
}
