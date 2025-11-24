import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, access } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { abandonVessel } from '../src/commands/abandon.js';
import { loadFleetConfig } from '../src/lib/config.js';

async function createTempDir(prefix = 'fleet-abandon-') {
  return mkdtemp(path.join(os.tmpdir(), prefix));
}

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

test('adrift removes vessel from manifest but keeps directory', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  const vesselDir = path.join(tempDir, 'app');
  await mkdir(vesselDir, { recursive: true });
  await writeFile(manifestPath, `vessels:\n  - name: app\n    remote: git@example.com:app.git\n    target: ${vesselDir}\n`);

  await abandonVessel({ manifestPath, vesselName: 'app', scuttle: false });

  const config = await loadFleetConfig({ cwd: tempDir });
  assert.equal(config.vessels.length, 0);
  assert.equal(await exists(vesselDir), true);
});

test('scuttle deletes directory when confirmed', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  const vesselDir = path.join(tempDir, 'app');
  await mkdir(vesselDir, { recursive: true });
  await writeFile(manifestPath, `vessels:\n  - name: app\n    remote: git@example.com:app.git\n    target: ${vesselDir}\n`);

  await abandonVessel({ manifestPath, vesselName: 'app', scuttle: true, assumeYes: true });

  const config = await loadFleetConfig({ cwd: tempDir });
  assert.equal(config.vessels.length, 0);
  assert.equal(await exists(vesselDir), false);
});

test('abandon errors on missing vessel', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n');

  await assert.rejects(() => abandonVessel({ manifestPath, vesselName: 'none' }), /not found/i);
});
