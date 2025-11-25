import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { detectVesselFromCwd } from '../src/lib/vessel-context.js';

async function createTempDir() {
  return mkdtemp(path.join(os.tmpdir(), 'fleet-freight-'));
}

test('detects vessel when cwd matches target exactly', async () => {
  const tempDir = await createTempDir();
  const vesselDir = path.join(tempDir, 'alpha');
  await mkdir(vesselDir, { recursive: true });

  const vessel = { name: 'alpha', target: vesselDir };
  const detected = await detectVesselFromCwd({ vessels: [vessel], cwd: vesselDir });

  assert.equal(detected?.name, 'alpha');
});

test('detects vessel when cwd is inside target directory', async () => {
  const tempDir = await createTempDir();
  const vesselDir = path.join(tempDir, 'bravo');
  const subDir = path.join(vesselDir, 'src', 'api');
  await mkdir(subDir, { recursive: true });

  const vessel = { name: 'bravo', target: vesselDir };
  const detected = await detectVesselFromCwd({ vessels: [vessel], cwd: subDir });

  assert.equal(detected?.name, 'bravo');
});

test('handles symlinked working directory', async () => {
  const tempDir = await createTempDir();
  const realDir = path.join(tempDir, 'charlie');
  await mkdir(realDir, { recursive: true });

  const linkDir = path.join(tempDir, 'charlie-link');
  await symlink(realDir, linkDir);

  const vessel = { name: 'charlie', target: realDir };
  const detected = await detectVesselFromCwd({ vessels: [vessel], cwd: linkDir });

  assert.equal(detected?.name, 'charlie');
});

test('returns null when cwd is not a vessel target', async () => {
  const tempDir = await createTempDir();
  const otherDir = path.join(tempDir, 'delta');
  await mkdir(otherDir, { recursive: true });

  const vessel = { name: 'echo', target: path.join(tempDir, 'echo') };
  const detected = await detectVesselFromCwd({ vessels: [vessel], cwd: otherDir });

  assert.equal(detected, null);
});
