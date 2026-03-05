import { writeFile, rename, mkdir, stat, rm } from 'node:fs/promises';
import path from 'node:path';
import { FleetConfigError } from '../lib/config.js';
import { parseManifestFile, serializeManifest } from './add.js';
import { loadManifest, manifestExists, pathExists, isPathInside } from '../lib/manifest.js';

async function atomicWrite(filePath, content) {
  const tempPath = `${filePath}.tmp.${Date.now()}`;
  await writeFile(tempPath, content, 'utf8');
  await rename(tempPath, filePath);
}

async function statMaybe(filePath) {
  try {
    return await stat(filePath);
  } catch {
    return null;
  }
}

async function resolveManifestPath(manifestPath) {
  const resolvedPath = path.resolve(manifestPath);
  const stats = await statMaybe(resolvedPath);
  if (stats && stats.isDirectory()) {
    return path.join(resolvedPath, '.fleet.yml');
  }
  return resolvedPath;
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
  appendVesselName = true,
  allowTargetOutsideFleet = false,
}) {
  if (!vesselName) {
    throw new FleetConfigError('Vessel name is required: fleet vessel <vessel> transfer <target-manifest> [new-target]');
  }

  if (!targetManifestPath) {
    throw new FleetConfigError('Target manifest path is required: fleet vessel <vessel> transfer <target-manifest> [new-target]');
  }

  const resolvedTargetManifestPath = await resolveManifestPath(targetManifestPath);

  const rawSource = await loadManifest(sourceManifestPath);
  const parsedSource = parseManifestFile(rawSource, sourceManifestPath);
  const vesselIndex = parsedSource.vessels.findIndex((v) => v.name === vesselName);

  if (vesselIndex === -1) {
    const names = parsedSource.vessels.map((v) => v.name).join(', ');
    throw new FleetConfigError(`Vessel "${vesselName}" not found in ${sourceManifestPath}. Known vessels: ${names || '(none)'}`);
  }

  const vessel = parsedSource.vessels[vesselIndex];
  const nextSourceVessels = parsedSource.vessels.filter((_, index) => index !== vesselIndex);

  let targetRaw = '';
  let parsedTarget = { includes: [], crew: undefined, vessels: [] };
  const targetExists = await manifestExists(resolvedTargetManifestPath);

  if (targetExists) {
    targetRaw = await loadManifest(resolvedTargetManifestPath);
    parsedTarget = parseManifestFile(targetRaw, resolvedTargetManifestPath);
  } else {
    console.log(`[transfer] Target manifest ${resolvedTargetManifestPath} does not exist, creating it.`);
  }

  const targetDir = path.dirname(resolvedTargetManifestPath);
  const effectiveName = vessel.name;
  const finalTarget = newTarget
    ? (appendVesselName ? path.join(newTarget, effectiveName) : newTarget)
    : vessel.target;
  const resolvedNewTarget = finalTarget ? path.resolve(targetDir, finalTarget) : null;
  const sourceDir = path.dirname(sourceManifestPath);
  const resolvedOldTarget = vessel.target ? path.resolve(sourceDir, vessel.target) : null;

  const existingNames = parsedTarget.vessels.map((v) => v.name);
  if (existingNames.includes(vessel.name)) {
    throw new FleetConfigError(`Vessel "${vessel.name}" already exists in target manifest ${resolvedTargetManifestPath}.`);
  }

  const serializedSource = serializeManifest({
    includes: parsedSource.includes,
    crew: parsedSource.crew,
    vessels: nextSourceVessels,
  });

  const newVessel = {
    ...vessel,
    target: finalTarget,
  };
  const serializedTarget = serializeManifest({
    includes: parsedTarget.includes,
    crew: parsedTarget.crew,
    vessels: [...parsedTarget.vessels, newVessel],
  });

  let movedFiles = false;

  if (!vessel.target) {
    console.warn('[transfer] Warning: vessel has no target path to move.');
  } else if (resolvedOldTarget && resolvedNewTarget && resolvedOldTarget !== resolvedNewTarget) {
    if (!allowTargetOutsideFleet && resolvedNewTarget && !isPathInside(resolvedNewTarget, targetDir)) {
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
      movedFiles = true;
      console.log(`[transfer] Moved files from ${resolvedOldTarget} to ${resolvedNewTarget}`);
    }
  }

  try {
    await mkdir(path.dirname(resolvedTargetManifestPath), { recursive: true });
    await atomicWrite(resolvedTargetManifestPath, serializedTarget);
    await atomicWrite(sourceManifestPath, serializedSource);
  } catch (error) {
    if (movedFiles && resolvedOldTarget && resolvedNewTarget) {
      try {
        await rename(resolvedNewTarget, resolvedOldTarget);
      } catch {
        // best effort rollback
      }
    }

    try {
      await atomicWrite(sourceManifestPath, rawSource);
    } catch {
      // best effort rollback
    }

    if (targetExists) {
      try {
        await atomicWrite(resolvedTargetManifestPath, targetRaw);
      } catch {
        // best effort rollback
      }
    } else if (await pathExists(resolvedTargetManifestPath)) {
      try {
        await rm(resolvedTargetManifestPath, { force: true });
      } catch {
        // best effort rollback
      }
    }

    throw error;
  }

  console.log(`[transfer] Removed "${vesselName}" from manifest ${sourceManifestPath}`);
  console.log(`[transfer] Added "${vesselName}" to manifest ${resolvedTargetManifestPath}`);
  console.log(`[transfer] Vessel target set to ${finalTarget}`);
}
