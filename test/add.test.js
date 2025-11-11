import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadFleetConfig } from '../src/lib/config.js';
import { addBoatEntry } from '../src/commands/add.js';

async function createTempDir() {
  return mkdtemp(path.join(os.tmpdir(), 'fleet-add-'));
}

test('adds a new boat with derived name and description', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(
    manifestPath,
    'boats:\n  - name: existing\n    remote: git@example.com:existing.git\n    target: ./existing\n',
    'utf8',
  );

  const beforeConfig = await loadFleetConfig({ cwd: tempDir });
  await addBoatEntry({
    manifestPath,
    existingBoats: beforeConfig.boats,
    remote: 'git@github.com:org/new-repo.git',
    description: 'New repo description',
  });

  const afterConfig = await loadFleetConfig({ cwd: tempDir });
  const names = afterConfig.boats.map((boat) => boat.name);
  assert.equal(names.length, 2);
  assert.ok(names.includes('new-repo'));

  const added = afterConfig.boats.find((boat) => boat.name === 'new-repo');
  assert.equal(added.remote, 'git@github.com:org/new-repo.git');
  assert.equal(added.description, 'New repo description');
  assert.equal(added.target, path.join(tempDir, 'new-repo'));
});

test('throws when adding duplicate name or remote', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(
    manifestPath,
    'boats:\n  - name: api\n    remote: git@example.com:api.git\n    target: ./api\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });

  await assert.rejects(
    async () =>
      addBoatEntry({
        manifestPath,
        existingBoats: config.boats,
        remote: 'git@example.com:api.git',
      }),
    /already exists under boat/,
  );

  await assert.rejects(
    async () =>
      addBoatEntry({
        manifestPath,
        existingBoats: config.boats,
        remote: 'git@example.com:other.git',
        name: 'api',
      }),
    /Boat "api" already exists/,
  );
});

test('respects explicit name and multi-word description', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'boats: []\n', 'utf8');

  const config = await loadFleetConfig({ cwd: tempDir });
  await addBoatEntry({
    manifestPath,
    existingBoats: config.boats,
    remote: 'https://github.com/example/project.git',
    name: 'custom-name',
    description: 'Custom description text',
  });

  const manifestContents = await readFile(manifestPath, 'utf8');
  assert.match(manifestContents, /name: custom-name/);
  assert.match(manifestContents, /description: "?Custom description text"?/);
});
