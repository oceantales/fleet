import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { FleetConfigError } from '../lib/config.js';
import { parseManifestFile, serializeManifest } from './add.js';
import { loadManifest } from '../lib/manifest.js';

/**
 * Rechristens a vessel in the fleet manifest.
 *
 * @param {Object} options - Options for rechristening a vessel
 * @param {string} options.manifestPath - Path to the fleet manifest
 * @param {string} options.vesselName - Current name of the vessel
 * @param {string} options.newName - New name for the vessel
 * @returns {Promise<void>}
 * @throws {FleetConfigError} If vessel name is missing, new name is missing, or vessel not found
 */
export async function rechristenVessel({
  manifestPath,
  vesselName,
  newName,
}) {
  if (!vesselName) {
    throw new FleetConfigError('Current vessel name is required: fleet rechristen <vessel> <new-name>');
  }

  if (!newName) {
    throw new FleetConfigError('New vessel name is required: fleet rechristen <vessel> <new-name>');
  }

  const raw = await loadManifest(manifestPath);
  const parsed = parseManifestFile(raw, manifestPath);
  const vesselIndex = parsed.vessels.findIndex((v) => v.name === vesselName);

  if (vesselIndex === -1) {
    const names = parsed.vessels.map((v) => v.name).join(', ');
    throw new FleetConfigError(`Vessel "${vesselName}" not found. Known vessels: ${names || '(none)'}`);
  }

  const existingWithNewName = parsed.vessels.find((v) => v.name === newName);
  if (existingWithNewName) {
    throw new FleetConfigError(`Vessel "${newName}" already exists in manifest. Choose a different name.`);
  }

  parsed.vessels[vesselIndex] = {
    ...parsed.vessels[vesselIndex],
    name: newName,
  };

  const serialized = serializeManifest({ includes: parsed.includes, crew: parsed.crew, vessels: parsed.vessels });
  await writeFile(manifestPath, serialized, 'utf8');

  console.log(`[rechristen] Renamed vessel "${vesselName}" to "${newName}"`);
  console.log(`[rechristen] Updated manifest ${manifestPath}`);
}
