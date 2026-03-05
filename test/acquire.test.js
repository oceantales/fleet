import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadFleetConfig } from '../src/lib/config.js';
import { acquireVessel } from '../src/commands/acquire.js';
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
  await writeFile(manifestPath, 'vessels: []\n', 'utf8');

  const config = await loadFleetConfig({ cwd: tempDir });
  await acquireVessel({
    manifestPath,
    existingVessels: config.vessels,
    remote: 'git@github.com:org/new-vessel.git',
  });

  const after = await loadFleetConfig({ cwd: tempDir });
  const added = after.vessels.find((b) => b.name === 'new-vessel');
  assert.ok(added);
  assert.equal(added.remote, 'git@github.com:org/new-vessel.git');
});

test('acquire honors explicit --name for vessel entries', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n', 'utf8');

  const config = await loadFleetConfig({ cwd: tempDir });
  await acquireVessel({
    manifestPath,
    existingVessels: config.vessels,
    remote: 'git@github.com:org/service.git',
    name: 'ia.agents',
    description: 'Agent service',
  });

  const after = await loadFleetConfig({ cwd: tempDir });
  const added = after.vessels.find((b) => b.name === 'ia.agents');
  assert.ok(added);
  assert.equal(added.description, 'Agent service');
});

test('acquire captures an existing local repo', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const repoDir = path.join(tempDir, 'captured');
  await initRepo(repoDir, { remote: 'git@example.com:captured.git' });

  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n', 'utf8');

  const before = await loadFleetConfig({ cwd: tempDir });
  await acquireVessel({
    manifestPath,
    existingVessels: before.vessels,
    remote: repoDir,
  });

  const after = await loadFleetConfig({ cwd: tempDir });
  const vessel = after.vessels.find((b) => b.name === 'captured');
  assert.ok(vessel);
  assert.equal(vessel.target, path.join(tempDir, 'captured'));
});

test('acquire defaults target to relative local repo path when omitted', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const workspaceDir = path.join(tempDir, 'workspace');
  const fleetDir = path.join(workspaceDir, 'base');
  const repoDir = path.join(workspaceDir, 'dotfiles');
  await mkdir(fleetDir, { recursive: true });
  await initRepo(repoDir, { remote: 'git@example.com:dotfiles.git' });

  const manifestPath = path.join(fleetDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n', 'utf8');

  const before = await loadFleetConfig({ cwd: fleetDir });
  await acquireVessel({
    manifestPath,
    existingVessels: before.vessels,
    remote: repoDir,
  });

  const manifestContents = await readFile(manifestPath, 'utf8');
  assert.match(manifestContents, /target: \.\.\/dotfiles/);

  const after = await loadFleetConfig({ cwd: fleetDir });
  const vessel = after.vessels.find((b) => b.name === 'dotfiles');
  assert.ok(vessel);
  assert.equal(vessel.target, repoDir);
});

test('acquire prompts transfer path and moves vessel between manifests when confirmed', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const sourceManifestPath = path.join(tempDir, '.fleet.yml');
  const destinationDir = path.join(tempDir, 'base');
  const destinationManifestPath = path.join(destinationDir, '.fleet.yml');
  const repoDir = path.join(tempDir, 'dotfiles');

  await mkdir(destinationDir, { recursive: true });
  await initRepo(repoDir, { remote: 'git@example.com:dotfiles.git' });
  await writeFile(sourceManifestPath, `vessels:
  - name: dotfiles
    remote: git@example.com:dotfiles.git
    target: dotfiles
`);
  await writeFile(destinationManifestPath, 'vessels: []\n', 'utf8');

  await acquireVessel({
    manifestPath: destinationManifestPath,
    existingVessels: [],
    remote: repoDir,
    assumeYes: true,
  });

  const sourceManifest = await readFile(sourceManifestPath, 'utf8');
  assert.match(sourceManifest, /vessels: \[\]/);

  const destinationManifest = await readFile(destinationManifestPath, 'utf8');
  assert.match(destinationManifest, /name: dotfiles/);
  assert.match(destinationManifest, /target: \.\.\/dotfiles/);
});

test('acquire --fleet adds a sub-fleet include', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n', 'utf8');

  const subFleetDir = path.join(tempDir, 'platform');
  await mkdir(subFleetDir, { recursive: true });
  const subFleetPath = path.join(subFleetDir, '.fleet.yml');
  await writeFile(subFleetPath, 'vessels: []\n', 'utf8');

  await acquireVessel({
    manifestPath,
    existingVessels: [],
    fleetPath: subFleetDir,
  });

  const manifestContents = await readFile(manifestPath, 'utf8');
  assert.match(manifestContents, new RegExp(`includes:\n  - ${subFleetPath.replace(/\\/g, '\\\\')}`));
});

test('acquire --fleet rejects duplicate include', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  const subFleetPath = path.join(tempDir, '.fleet.yml.sub');
  await writeFile(subFleetPath, 'vessels: []\n', 'utf8');
  await writeFile(
    manifestPath,
    `includes:\n  - path: ${subFleetPath}\nvessels: []\n`,
    'utf8',
  );

  await assert.rejects(
    () =>
      acquireVessel({
        manifestPath,
        existingVessels: [],
        fleetPath: subFleetPath,
      }),
    /already included/i,
  );
});

test('acquire --fleet errors when manifest missing', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n', 'utf8');

  await assert.rejects(
    () =>
      acquireVessel({
        manifestPath,
        existingVessels: [],
        fleetPath: path.join(tempDir, 'missing'),
      }),
    /Sub-fleet manifest not found/i,
  );
});

test('acquire --name stores label for sub-fleets', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n', 'utf8');

  const subFleetDir = path.join(tempDir, 'data');
  await mkdir(subFleetDir, { recursive: true });
  const subFleetPath = path.join(subFleetDir, '.fleet.yml');
  await writeFile(subFleetPath, 'vessels: []\n', 'utf8');

  await acquireVessel({
    manifestPath,
    existingVessels: [],
    fleetPath: subFleetDir,
    name: 'platform',
  });

  const manifestContents = await readFile(manifestPath, 'utf8');
  assert.match(manifestContents, /name: platform/);
});

test('acquire auto-detects manifest files without --fleet', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n', 'utf8');

  const subFleetDir = path.join(tempDir, 'deck');
  await mkdir(subFleetDir, { recursive: true });
  const subFleetPath = path.join(subFleetDir, '.fleet.yml');
  await writeFile(subFleetPath, 'vessels: []\n', 'utf8');

  await acquireVessel({
    manifestPath,
    existingVessels: [],
    target: subFleetPath,
    name: 'deck crew',
  });

  const manifestContents = await readFile(manifestPath, 'utf8');
  assert.match(manifestContents, /name:\s+"deck crew"/);
  assert.match(manifestContents, new RegExp(subFleetPath.replace(/\\/g, '\\\\')));
});
