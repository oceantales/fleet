import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { FleetConfigError } from '../lib/config.js';
import { parseManifestFile, serializeManifest } from './add.js';
import { loadManifest } from '../lib/manifest.js';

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
 * Reanchors a vessel to a new target location within a fleet manifest.
 *
 * @param {Object} options - Options for reanchoring a vessel
 * @param {string} options.manifestPath - Path to the fleet manifest
 * @param {string} options.vesselName - Name of the vessel to reanchor
 * @param {string} options.newTarget - New target path for the vessel
 * @param {boolean} [options.moveFiles=false] - Whether to move actual files to new target
 * @param {boolean} [options.assumeYes=false] - Skip confirmation prompt
 * @returns {Promise<void>}
 * @throws {FleetConfigError} If vessel name is missing, target is missing, or path validation fails
 */
export async function reanchorVessel({
  manifestPath,
  vesselName,
  newTarget,
  moveFiles = false,
  assumeYes = false,
}) {
  if (!vesselName) {
    throw new FleetConfigError('Vessel name is required: fleet reanchor <vessel> <new-target> [--move]');
  }

  if (!newTarget) {
    throw new FleetConfigError('New target path is required: fleet reanchor <vessel> <new-target> [--move]');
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

  if (moveFiles && !oldTarget) {
    console.warn('[reanchor] Warning: --move specified but vessel has no target path to move.');
  }

  if (moveFiles && resolvedOldTarget && resolvedOldTarget !== resolvedNewTarget) {
    if (!isPathInside(resolvedNewTarget, manifestDir)) {
      throw new FleetConfigError(`Target path "${newTarget}" would escape the fleet directory. Use a path inside the manifest directory.`);
    }

    if (!assumeYes) {
      const ok = await confirm(`Move files from ${resolvedOldTarget} to ${resolvedNewTarget}? [y/N] `);
      if (!ok) {
        console.log('[reanchor] File move skipped by user confirmation.');
      } else {
        await performMove(resolvedOldTarget, resolvedNewTarget);
      }
    } else {
      await performMove(resolvedOldTarget, resolvedNewTarget);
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

async function performMove(resolvedOldTarget, resolvedNewTarget) {
  try {
    const newParent = path.dirname(resolvedNewTarget);
    await mkdir(newParent, { recursive: true });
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
