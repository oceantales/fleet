import { readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { FleetConfigError } from '../lib/config.js';
import { parseManifestFile, serializeManifest } from './add.js';
import { loadManifest, manifestExists } from '../lib/manifest.js';

function isPathInside(childPath, parentPath) {
  const resolvedChild = path.resolve(childPath);
  const resolvedParent = path.resolve(parentPath);
  return resolvedChild.startsWith(resolvedParent + path.sep) || resolvedChild === resolvedParent;
}

async function confirm(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((resolve) => rl.question(question, resolve));
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}

/**
 * Transfers a vessel from one fleet manifest to another.
 *
 * @param {Object} options - Options for transferring a vessel
 * @param {string} options.sourceManifestPath - Path to the source fleet manifest
 * @param {string} options.vesselName - Name of the vessel to transfer
 * @param {string} options.targetManifestPath - Path to the target fleet manifest
 * @param {string|null} [options.newTarget=null] - Optional new target path for the vessel
 * @param {boolean} [options.moveFiles=false] - Whether to move actual files to new target
 * @param {boolean} [options.assumeYes=false] - Skip confirmation prompt
 * @returns {Promise<void>}
 * @throws {FleetConfigError} If vessel name is missing, target manifest path is missing, or path validation fails
 */
export async function transferVessel({
  sourceManifestPath,
  vesselName,
  targetManifestPath,
  newTarget = null,
  moveFiles = false,
  assumeYes = false,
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

  if (moveFiles && !vessel.target) {
    console.warn('[transfer] Warning: --move specified but vessel has no target path to move.');
  }

  if (moveFiles && resolvedOldTarget && resolvedNewTarget && resolvedOldTarget !== resolvedNewTarget) {
    if (resolvedNewTarget && !isPathInside(resolvedNewTarget, targetDir)) {
      throw new FleetConfigError(`Target path "${finalTarget}" would escape the fleet directory. Use a path inside the manifest directory.`);
    }

    if (!assumeYes) {
      const ok = await confirm(`Move files from ${resolvedOldTarget} to ${resolvedNewTarget}? [y/N] `);
      if (!ok) {
        console.log('[transfer] File move skipped by user confirmation.');
      } else {
        await performMove(resolvedOldTarget, resolvedNewTarget);
      }
    } else {
      await performMove(resolvedOldTarget, resolvedNewTarget);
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

async function performMove(resolvedOldTarget, resolvedNewTarget) {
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
