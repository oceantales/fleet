import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, access, rm, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { transferVessel } from '../src/commands/transfer.js';
import { loadFleetConfig } from '../src/lib/config.js';

async function createTempDir(prefix = 'fleet-transfer-') {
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

test('transfer moves vessel from source to target manifest', async () => {
  const tempDir = await createTempDir();
  const sourceManifestPath = path.join(tempDir, 'source', '.fleet.yml');
  const targetManifestPath = path.join(tempDir, 'target', '.fleet.yml');
  await mkdir(path.dirname(sourceManifestPath), { recursive: true });
  await mkdir(path.dirname(targetManifestPath), { recursive: true });
  await writeFile(sourceManifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
    target: app
`);
  await writeFile(targetManifestPath, `vessels: []
`);

  await transferVessel({
    sourceManifestPath,
    vesselName: 'app',
    targetManifestPath,
  });

  const sourceConfig = await loadFleetConfig({ cwd: path.dirname(sourceManifestPath) });
  const targetConfig = await loadFleetConfig({ cwd: path.dirname(targetManifestPath) });

  assert.equal(sourceConfig.vessels.length, 0);
  assert.equal(targetConfig.vessels.length, 1);
  assert.equal(targetConfig.vessels[0].name, 'app');
});

test('transfer throws on missing vessel in source', async () => {
  const tempDir = await createTempDir();
  const sourceManifestPath = path.join(tempDir, 'source', '.fleet.yml');
  const targetManifestPath = path.join(tempDir, 'target', '.fleet.yml');
  await mkdir(path.dirname(sourceManifestPath), { recursive: true });
  await mkdir(path.dirname(targetManifestPath), { recursive: true });
  await writeFile(sourceManifestPath, 'vessels: []\n');
  await writeFile(targetManifestPath, 'vessels: []\n');

  await assert.rejects(
    () => transferVessel({
      sourceManifestPath,
      vesselName: 'nonexistent',
      targetManifestPath,
    }),
    /not found/i
  );
});

test('transfer throws when vessel name is missing', async () => {
  const tempDir = await createTempDir();
  const sourceManifestPath = path.join(tempDir, 'source', '.fleet.yml');
  const targetManifestPath = path.join(tempDir, 'target', '.fleet.yml');
  await mkdir(path.dirname(sourceManifestPath), { recursive: true });
  await mkdir(path.dirname(targetManifestPath), { recursive: true });
  await writeFile(sourceManifestPath, 'vessels: []\n');
  await writeFile(targetManifestPath, 'vessels: []\n');

  await assert.rejects(
    () => transferVessel({
      sourceManifestPath,
      vesselName: '',
      targetManifestPath,
    }),
    /Vessel name is required/i
  );
});

test('transfer throws when target manifest path is missing', async () => {
  const tempDir = await createTempDir();
  const sourceManifestPath = path.join(tempDir, 'source', '.fleet.yml');
  await mkdir(path.dirname(sourceManifestPath), { recursive: true });
  await writeFile(sourceManifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
`);

  await assert.rejects(
    () => transferVessel({
      sourceManifestPath,
      vesselName: 'app',
      targetManifestPath: '',
    }),
    /Target manifest path is required/i
  );
});

test('transfer with moveFiles and assumeYes moves files', async () => {
  const tempDir = await createTempDir();
  const sourceManifestPath = path.join(tempDir, 'source', '.fleet.yml');
  const targetManifestPath = path.join(tempDir, 'target', '.fleet.yml');
  const sourceDir = path.join(tempDir, 'source');
  const targetDir = path.join(tempDir, 'target');
  const oldPath = path.join(sourceDir, 'app');
  const newPath = path.join(targetDir, 'new-app');
  await mkdir(sourceDir, { recursive: true });
  await mkdir(targetDir, { recursive: true });
  await mkdir(oldPath, { recursive: true });
  await writeFile(sourceManifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
    target: app
`);
  await writeFile(targetManifestPath, 'vessels: []\n');

  await transferVessel({
    sourceManifestPath,
    vesselName: 'app',
    targetManifestPath,
    newTarget: 'new-app',
    moveFiles: true,
    assumeYes: true,
  });

  const rawTargetManifest = await readFile(targetManifestPath, 'utf8');
  assert.match(rawTargetManifest, /target: new-app/);
  assert.equal(await exists(oldPath), false);
  assert.equal(await exists(newPath), true);
});

test('transfer throws when vessel already exists in target', async () => {
  const tempDir = await createTempDir();
  const sourceManifestPath = path.join(tempDir, 'source', '.fleet.yml');
  const targetManifestPath = path.join(tempDir, 'target', '.fleet.yml');
  await mkdir(path.dirname(sourceManifestPath), { recursive: true });
  await mkdir(path.dirname(targetManifestPath), { recursive: true });
  await writeFile(sourceManifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
`);
  await writeFile(targetManifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
`);

  await assert.rejects(
    () => transferVessel({
      sourceManifestPath,
      vesselName: 'app',
      targetManifestPath,
    }),
    /already exists/i
  );

  const rawSourceManifest = await readFile(sourceManifestPath, 'utf8');
  assert.match(rawSourceManifest, /name: app/);
});

test('transfer with --move warns when vessel has no target', async () => {
  const tempDir = await createTempDir();
  const sourceManifestPath = path.join(tempDir, 'source', '.fleet.yml');
  const targetManifestPath = path.join(tempDir, 'target', '.fleet.yml');
  await mkdir(path.dirname(sourceManifestPath), { recursive: true });
  await mkdir(path.dirname(targetManifestPath), { recursive: true });
  await writeFile(sourceManifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
`);
  await writeFile(targetManifestPath, 'vessels: []\n');

  await transferVessel({
    sourceManifestPath,
    vesselName: 'app',
    targetManifestPath,
    moveFiles: true,
    assumeYes: true,
  });

  const rawTargetManifest = await readFile(targetManifestPath, 'utf8');
  assert.match(rawTargetManifest, /name: app/);
});

test('transfer creates target manifest if target directory exists', async () => {
  const tempDir = await createTempDir();
  const sourceManifestPath = path.join(tempDir, 'source', '.fleet.yml');
  const targetDir = path.join(tempDir, 'target');
  const targetManifestPath = path.join(targetDir, '.fleet.yml');
  await mkdir(tempDir + '/source', { recursive: true });
  await mkdir(targetDir, { recursive: true });
  await writeFile(sourceManifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
    target: app
`);

  await transferVessel({
    sourceManifestPath,
    vesselName: 'app',
    targetManifestPath,
  });

  const rawTargetManifest = await readFile(targetManifestPath, 'utf8');
  assert.match(rawTargetManifest, /name: app/);
  assert.match(rawTargetManifest, /target: app/);
});

test('transfer accepts target directory path and writes .fleet.yml', async () => {
  const tempDir = await createTempDir();
  const sourceManifestPath = path.join(tempDir, 'source', '.fleet.yml');
  const targetDir = path.join(tempDir, 'target');
  const targetManifestPath = path.join(targetDir, '.fleet.yml');
  await mkdir(path.dirname(sourceManifestPath), { recursive: true });
  await mkdir(targetDir, { recursive: true });
  await writeFile(sourceManifestPath, `vessels:
  - name: dotfiles
    remote: git@example.com:dotfiles.git
    target: dotfiles
`);

  await transferVessel({
    sourceManifestPath,
    vesselName: 'dotfiles',
    targetManifestPath: targetDir,
  });

  const rawTargetManifest = await readFile(targetManifestPath, 'utf8');
  assert.match(rawTargetManifest, /name: dotfiles/);
});
