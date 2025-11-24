import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { initFleetManifest } from '../src/commands/init.js';

async function createTempDir() {
  return mkdtemp(path.join(os.tmpdir(), 'fleet-init-'));
}

test('init creates a commented manifest stub when none exists', async () => {
  const tempDir = await createTempDir();
  const created = await initFleetManifest({ cwd: tempDir });
  assert.equal(created, true);

  const manifestPath = path.join(tempDir, '.fleet.yml');
  const content = await readFile(manifestPath, 'utf8');
  assert.match(content, /Fleet manifest template/);
  assert.match(content, /^# includes:/m);
  assert.match(content, /^# vessels:/m);
  assert.match(content, /^#   - name: example-app/m);
  assert.doesNotMatch(content, /^vessels:/m);
});

test('init does not overwrite an existing manifest', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n', 'utf8');

  const created = await initFleetManifest({ cwd: tempDir });
  assert.equal(created, false);

  const content = await readFile(manifestPath, 'utf8');
  assert.equal(content, 'vessels: []\n');
});
