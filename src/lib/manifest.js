import { readFile, access } from 'node:fs/promises';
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
    await access(manifestPath);
    return true;
  } catch {
    return false;
  }
}
