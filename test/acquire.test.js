import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadFleetConfig } from '../src/lib/config.js';
import { acquireBoat } from '../src/commands/acquire.js';
import { runGit } from '../src/lib/git.js';

async function createTempDir(prefix = 'fleet-acquire-') {
  return mkdtemp(path.join(os.tmpdir(), prefix));
}

async function initRepo(repoPath, { remote }) {
  await mkdir(repoPath, { recursive: true });
  await runGit(['init'], { cwd: repoPath });
  if (remote) {
    await runGit(['remote', 'add', 'origin', remote], { cwd: repoPath });
  }
}

test('acquire adds by remote URL', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'boats: []\n', 'utf8');

  const config = await loadFleetConfig({ cwd: tempDir });
  await acquireBoat({
    manifestPath,
    existingBoats: config.boats,
    target: 'git@github.com:org/new-boat.git',
  });

  const after = await loadFleetConfig({ cwd: tempDir });
  const added = after.boats.find((b) => b.name === 'new-boat');
  assert.ok(added);
  assert.equal(added.remote, 'git@github.com:org/new-boat.git');
});

test('acquire captures an existing local repo', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const repoDir = path.join(tempDir, 'captured');
  await initRepo(repoDir, { remote: 'git@example.com:captured.git' });

  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'boats: []\n', 'utf8');

  const before = await loadFleetConfig({ cwd: tempDir });
  await acquireBoat({
    manifestPath,
    existingBoats: before.boats,
    target: repoDir,
  });

  const after = await loadFleetConfig({ cwd: tempDir });
  const boat = after.boats.find((b) => b.name === 'captured');
  assert.ok(boat);
  assert.equal(boat.target, repoDir);
});
