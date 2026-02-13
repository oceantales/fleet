import { readFile, writeFile, rename, access } from 'node:fs/promises';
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

async function manifestExists(manifestPath) {
  try {
    await access(manifestPath);
    return true;
  } catch {
    return false;
  }
}

export async function transferVessel({
  sourceManifestPath,
  vesselName,
  targetManifestPath,
  newTarget,
  moveFiles = false,
}) {
  if (!vesselName) {
    throw new FleetConfigError('Vessel name is required: fleet transfer <vessel> <target-manifest> [new-target] [--move]');
  }

  if (!targetManifestPath) {
    throw new FleetConfigError('Target manifest path is required: fleet transfer <vessel> <target-manifest> [new-target] [--move]');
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

  if (moveFiles && resolvedOldTarget && resolvedNewTarget && resolvedOldTarget !== resolvedNewTarget) {
    try {
      await rename(resolvedOldTarget, resolvedNewTarget);
      console.log(`[transfer] Moved files from ${resolvedOldTarget} to ${resolvedNewTarget}`);
    } catch (error) {
      if (error.code === 'ENOENT') {
        console.warn(`[transfer] Source target ${resolvedOldTarget} not found, skipping file move.`);
      } else if (error.code === 'ENOTEMPTY' || error.code === 'EEXIST') {
        throw new FleetConfigError(`Target directory ${resolvedNewTarget} already exists. Remove it first or choose a different target.`);
      } else {
        throw new FleetConfigError(`Failed to move files: ${error.message}`);
      }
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
