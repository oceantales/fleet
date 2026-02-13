import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, access, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { reanchorVessel } from '../src/commands/reanchor.js';
import { loadFleetConfig } from '../src/lib/config.js';

async function createTempDir(prefix = 'fleet-reanchor-') {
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

test('reanchor updates vessel target in manifest', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
    target: old-path
`);

  await reanchorVessel({ manifestPath, vesselName: 'app', newTarget: 'new-path' });

  const rawManifest = await readFile(manifestPath, 'utf8');
  assert.match(rawManifest, /target: new-path/);
});

test('reanchor throws on missing vessel', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n');

  await assert.rejects(
    () => reanchorVessel({ manifestPath, vesselName: 'nonexistent', newTarget: 'new-path' }),
    /not found/i
  );
});

test('reanchor throws when target path is absolute', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
    target: old-path
`);

  await assert.rejects(
    () => reanchorVessel({ manifestPath, vesselName: 'app', newTarget: '/absolute/path' }),
    /must be relative/i
  );
});

test('reanchor throws when vessel name is missing', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n');

  await assert.rejects(
    () => reanchorVessel({ manifestPath, vesselName: '', newTarget: 'new-path' }),
    /Vessel name is required/i
  );
});

test('reanchor throws when new target is missing', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
    target: old-path
`);

  await assert.rejects(
    () => reanchorVessel({ manifestPath, vesselName: 'app', newTarget: '' }),
    /New target path is required/i
  );
});

test('reanchor throws when new target is undefined', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
    target: old-path
`);

  await assert.rejects(
    () => reanchorVessel({ manifestPath, vesselName: 'app', newTarget: undefined }),
    /New target path is required/i
  );
});

test('reanchor with moveFiles and assumeYes moves files', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  const oldPath = path.join(tempDir, 'old-app');
  const newPath = path.join(tempDir, 'new-app', 'app');
  await mkdir(oldPath, { recursive: true });
  await writeFile(manifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
    target: old-app
`);

  await reanchorVessel({ manifestPath, vesselName: 'app', newTarget: 'new-app', moveFiles: true, assumeYes: true });

  const rawManifest = await readFile(manifestPath, 'utf8');
  assert.match(rawManifest, /target: new-app\/app/);
  assert.equal(await exists(oldPath), false);
  assert.equal(await exists(newPath), true);
});

test('reanchor with --move warns when vessel has no target', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
`);

  await reanchorVessel({ manifestPath, vesselName: 'app', newTarget: 'new-path', moveFiles: true, assumeYes: true });

  const rawManifest = await readFile(manifestPath, 'utf8');
  assert.match(rawManifest, /target: new-path\/app/);
});

test('reanchor with --name renames vessel', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
    target: old-path
`);

  await reanchorVessel({ manifestPath, vesselName: 'app', newTarget: 'new-path', newName: 'renamed-app' });

  const rawManifest = await readFile(manifestPath, 'utf8');
  assert.match(rawManifest, /name: renamed-app/);
  assert.match(rawManifest, /target: new-path\/renamed-app/);
});

test('reanchor throws when renaming to existing vessel name', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
    target: app-path
  - name: other
    remote: git@example.com:other.git
    target: other-path
`);

  await assert.rejects(
    () => reanchorVessel({ manifestPath, vesselName: 'app', newTarget: 'new-path', newName: 'other' }),
    /already exists/i
  );
});

test('reanchor with --name same as current name is a no-op', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
    target: old-path
`);

  await reanchorVessel({ manifestPath, vesselName: 'app', newTarget: 'new-path', newName: 'app' });

  const rawManifest = await readFile(manifestPath, 'utf8');
  assert.match(rawManifest, /name: app/);
  assert.match(rawManifest, /target: new-path\/app/);
});
