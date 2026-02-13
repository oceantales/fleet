import { readFile, writeFile, rename, mkdir, access, constants } from 'node:fs/promises';
import path from 'node:path';
import { FleetConfigError } from '../lib/config.js';
import { parseManifestFile, serializeManifest } from './add.js';
import { loadManifest, manifestExists } from '../lib/manifest.js';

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
 * Transfers a vessel from one fleet manifest to another.
 *
 * @param {Object} options - Options for transferring a vessel
 * @param {string} options.sourceManifestPath - Path to the source fleet manifest
 * @param {string} options.vesselName - Name of the vessel to transfer
 * @param {string} options.targetManifestPath - Path to the target fleet manifest
 * @param {string|null} [options.newTarget=null] - Optional new target path for the vessel
 * @returns {Promise<void>}
 * @throws {FleetConfigError} If vessel name is missing, target manifest path is missing, or path validation fails
 */
export async function transferVessel({
  sourceManifestPath,
  vesselName,
  targetManifestPath,
  newTarget = null,
}) {
  if (!vesselName) {
    throw new FleetConfigError('Vessel name is required: fleet vessel <vessel> transfer <target-manifest> [new-target]');
  }

  if (!targetManifestPath) {
    throw new FleetConfigError('Target manifest path is required: fleet vessel <vessel> transfer <target-manifest> [new-target]');
  }

  const rawSource = await loadManifest(sourceManifestPath);
  const parsedSource = parseManifestFile(rawSource, sourceManifestPath);
  const vesselIndex = parsedSource.vessels.findIndex((v) => v.name === vesselName);

  if (vesselIndex === -1) {
    const names = parsedSource.vessels.map((v) => v.name).join(', ');
    throw new FleetConfigError(`Vessel "${vesselName}" not found in ${sourceManifestPath}. Known vessels: ${names || '(none)'}`);
  }

  const [vessel] = parsedSource.vessels.splice(vesselIndex, 1);

  const serializedSource = serializeManifest({ includes: parsedSource.includes, crew: parsedSource.crew, vessels: parsedSource.vessels });
  await writeFile(sourceManifestPath, serializedSource, 'utf8');
  console.log(`[transfer] Removed "${vesselName}" from manifest ${sourceManifestPath}`);

  let targetRaw = '';
  let parsedTarget = { includes: [], crew: undefined, vessels: [] };
  const targetExists = await manifestExists(targetManifestPath);

  if (targetExists) {
    targetRaw = await loadManifest(targetManifestPath);
    parsedTarget = parseManifestFile(targetRaw, targetManifestPath);
  } else {
    console.log(`[transfer] Target manifest ${targetManifestPath} does not exist, creating it.`);
  }

  const targetDir = path.dirname(targetManifestPath);
  const finalTarget = newTarget || vessel.target;
  const resolvedNewTarget = finalTarget ? path.resolve(targetDir, finalTarget) : null;
  const sourceDir = path.dirname(sourceManifestPath);
  const resolvedOldTarget = vessel.target ? path.resolve(sourceDir, vessel.target) : null;

  if (!vessel.target) {
    console.warn('[transfer] Warning: vessel has no target path to move.');
  } else if (resolvedOldTarget && resolvedNewTarget && resolvedOldTarget !== resolvedNewTarget) {
    if (resolvedNewTarget && !isPathInside(resolvedNewTarget, targetDir)) {
      throw new FleetConfigError(`Target path "${finalTarget}" would escape the fleet directory. Use a path inside the manifest directory.`);
    }

    const oldExists = await pathExists(resolvedOldTarget);
    const newExists = await pathExists(resolvedNewTarget);

    if (!oldExists && !newExists) {
      console.warn(`[transfer] Source target ${resolvedOldTarget} not found and target doesn't exist. Creating target directory.`);
      await mkdir(resolvedNewTarget, { recursive: true });
    } else if (!oldExists && newExists) {
      console.log(`[transfer] Files already at target ${resolvedNewTarget} (manually moved)`);
    } else if (oldExists && newExists) {
      throw new FleetConfigError(`Both source ${resolvedOldTarget} and target ${resolvedNewTarget} exist. Move files manually or remove one.`);
    } else {
      await mkdir(path.dirname(resolvedNewTarget), { recursive: true });
      await rename(resolvedOldTarget, resolvedNewTarget);
      console.log(`[transfer] Moved files from ${resolvedOldTarget} to ${resolvedNewTarget}`);
    }
  }

  const existingNames = parsedTarget.vessels.map((v) => v.name);
  if (existingNames.includes(vessel.name)) {
    throw new FleetConfigError(`Vessel "${vessel.name}" already exists in target manifest ${targetManifestPath}.`);
  }

  const newVessel = {
    ...vessel,
    target: finalTarget,
  };

  parsedTarget.vessels.push(newVessel);

  const serializedTarget = serializeManifest({ includes: parsedTarget.includes, crew: parsedTarget.crew, vessels: parsedTarget.vessels });
  await writeFile(targetManifestPath, serializedTarget, 'utf8');

  console.log(`[transfer] Added "${vesselName}" to manifest ${targetManifestPath}`);
  console.log(`[transfer] Vessel target set to ${finalTarget}`);
}
