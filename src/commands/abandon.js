import { readFile, writeFile, rm, access } from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { FleetConfigError } from '../lib/config.js';
import { loadManifest, parseManifestFile, serializeManifest } from '../lib/manifest.js';

async function confirm(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((resolve) => rl.question(question, resolve));
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}

async function pathExists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

export async function abandonVessel({ manifestPath, vesselName, scuttle = false, assumeYes = false }) {
  if (!vesselName) {
    throw new FleetConfigError('Vessel name is required: fleet abandon <name> [--scuttle|--adrift]');
  }

  const raw = await loadManifest(manifestPath);
  const parsed = parseManifestFile(raw, manifestPath);
  const idx = parsed.vessels.findIndex((v) => v.name === vesselName);
  if (idx === -1) {
    const names = parsed.vessels.map((v) => v.name).join(', ');
    throw new FleetConfigError(`Vessel "${vesselName}" not found. Known vessels: ${names || '(none)'}`);
  }

  const [removed] = parsed.vessels.splice(idx, 1);

  const serialized = serializeManifest({ document: parsed.document, vessels: parsed.vessels });
  await writeFile(manifestPath, serialized, 'utf8');

  if (!scuttle) {
    console.log(`[adrift] Removed "${vesselName}" from manifest; left files at ${removed.target}`);
    return;
  }

  const targetPath = removed.target ? path.resolve(path.dirname(manifestPath), removed.target) : null;
  if (!targetPath) {
    console.warn(`[scuttle] Removed "${vesselName}" from manifest but no target path specified.`);
    return;
  }

  const exists = await pathExists(targetPath);
  if (!exists) {
    console.warn(`[scuttle] Removed "${vesselName}"; target ${targetPath} not found.`);
    return;
  }

  if (!assumeYes) {
    const ok = await confirm(`Scuttle ${targetPath}? This will delete the directory. [y/N] `);
    if (!ok) {
      console.log('[scuttle] Deletion skipped by user confirmation.');
      return;
    }
  }

  try {
    await rm(targetPath, { recursive: true, force: true });
    console.log(`[scuttle] Deleted ${targetPath}`);
  } catch (error) {
    console.error(`[scuttle] Failed to delete ${targetPath}: ${error.message}`);
  }
}
