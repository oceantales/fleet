import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadFleetConfig } from '../src/lib/config.js';
import { acquireVessel, toProviderRemoteUrl } from '../src/commands/acquire.js';

async function createTempDir(prefix = 'fleet-launch-') {
  return mkdtemp(path.join(os.tmpdir(), prefix));
}

test('acquire --launch creates local-only repo without provider', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n', 'utf8');

  const config = await loadFleetConfig({ cwd: tempDir });
  await acquireVessel({
    manifestPath,
    existingVessels: config.vessels,
    name: 'new-service',
    launch: {
      target: null,
      provider: null,
      private: true,
      defaultBranch: 'main',
    },
  });

  const after = await loadFleetConfig({ cwd: tempDir });
  const added = after.vessels.find((v) => v.name === 'new-service');
  const rawManifest = await readFile(manifestPath, 'utf8');
  assert.ok(added);
  assert.equal(added.remote, path.join(tempDir, 'new-service'));
  assert.equal(added.target, path.join(tempDir, 'new-service'));
  assert.match(rawManifest, /target: new-service/);

  await rm(tempDir, { recursive: true, force: true });
});

test('acquire --launch keeps explicit relative target relative in manifest', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n', 'utf8');

  const config = await loadFleetConfig({ cwd: tempDir });
  await acquireVessel({
    manifestPath,
    existingVessels: config.vessels,
    name: 'new-service',
    launch: {
      target: 'apps',
      provider: null,
      private: true,
      defaultBranch: 'main',
    },
  });

  const after = await loadFleetConfig({ cwd: tempDir });
  const added = after.vessels.find((v) => v.name === 'new-service');
  const rawManifest = await readFile(manifestPath, 'utf8');
  assert.ok(added);
  assert.equal(added.target, path.join(tempDir, 'apps', 'new-service'));
  assert.match(rawManifest, /target: apps\/new-service/);

  await rm(tempDir, { recursive: true, force: true });
});

test('acquire --launch scaffolds app-specific AGENTS.md when fleet crew exists', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await mkdir(path.join(tempDir, 'crew-repo', 'apps'), { recursive: true });
  await writeFile(
    manifestPath,
    [
      'crew:',
      '  agents: crew-repo/agents/',
      '  commands: crew-repo/commands/',
      '  skills: crew-repo/skills/',
      '  agents_md: crew-repo/AGENTS.md',
      'vessels: []',
      '',
    ].join('\n'),
    'utf8',
  );
  await mkdir(path.join(tempDir, 'crew-repo', 'agents'), { recursive: true });
  await mkdir(path.join(tempDir, 'crew-repo', 'commands'), { recursive: true });
  await mkdir(path.join(tempDir, 'crew-repo', 'skills'), { recursive: true });
  await writeFile(path.join(tempDir, 'crew-repo', 'AGENTS.md'), '# shared\n', 'utf8');

  const config = await loadFleetConfig({ cwd: tempDir });
  await acquireVessel({
    manifestPath,
    existingVessels: config.vessels,
    name: 'new-service',
    launch: {
      target: null,
      provider: null,
      private: true,
      defaultBranch: 'main',
    },
  });

  const rawManifest = await readFile(manifestPath, 'utf8');
  assert.match(rawManifest, /crew:\n\s+agents_md: crew-repo\/apps\/new-service\/AGENTS\.md/);
  const appAgents = await readFile(path.join(tempDir, 'crew-repo', 'apps', 'new-service', 'AGENTS.md'), 'utf8');
  assert.match(appAgents, /# Agent Instructions for `new-service`/);

  await rm(tempDir, { recursive: true, force: true });
});

test('acquire --launch requires name', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n', 'utf8');

  const config = await loadFleetConfig({ cwd: tempDir });
  await assert.rejects(
    () =>
      acquireVessel({
        manifestPath,
        existingVessels: config.vessels,
        launch: {
          target: null,
          provider: null,
          private: true,
          defaultBranch: 'main',
        },
      }),
    /Vessel name is required/,
  );

  await rm(tempDir, { recursive: true, force: true });
});

test('acquire --launch validates vessel name', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n', 'utf8');

  const config = await loadFleetConfig({ cwd: tempDir });
  await assert.rejects(
    () =>
      acquireVessel({
        manifestPath,
        existingVessels: config.vessels,
        name: 'invalid name!',
        launch: {
          target: null,
          provider: null,
          private: true,
          defaultBranch: 'main',
        },
      }),
    /Invalid vessel name/,
  );

  await rm(tempDir, { recursive: true, force: true });
});

test('acquire --launch rejects target path that exists but is not git repo', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n', 'utf8');

  const existingDir = path.join(tempDir, 'existing-service');
  await mkdir(existingDir, { recursive: true });
  await writeFile(path.join(existingDir, 'file.txt'), 'not a git repo', 'utf8');

  const config = await loadFleetConfig({ cwd: tempDir });
  await assert.rejects(
    () =>
      acquireVessel({
        manifestPath,
        existingVessels: config.vessels,
        name: 'existing-service',
        launch: {
          target: null,
          provider: null,
          private: true,
          defaultBranch: 'main',
        },
      }),
    /exists but is not a git repository/,
  );

  await rm(tempDir, { recursive: true, force: true });
});

test('acquire --launch errors on unknown provider', { concurrency: false }, async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n', 'utf8');

  const config = await loadFleetConfig({ cwd: tempDir });
  await assert.rejects(
    () =>
      acquireVessel({
        manifestPath,
        existingVessels: config.vessels,
        name: 'my-service',
        launch: {
          target: null,
          provider: 'unknown-provider',
          private: true,
          defaultBranch: 'main',
        },
      }),
    /Unknown provider/,
  );

  await rm(tempDir, { recursive: true, force: true });
});

test('toProviderRemoteUrl appends .git for provider URLs', () => {
  assert.equal(
    toProviderRemoteUrl('https://github.com/org/service', 'github.com'),
    'git@github.com:org/service.git',
  );
  assert.equal(
    toProviderRemoteUrl('https://gitlab.com/org/service/', 'gitlab.com'),
    'git@gitlab.com:org/service.git',
  );
});

test('toProviderRemoteUrl preserves existing .git suffix', () => {
  assert.equal(
    toProviderRemoteUrl('https://github.com/org/service.git', 'github.com'),
    'git@github.com:org/service.git',
  );
  assert.equal(
    toProviderRemoteUrl('git@github.com:org/service', 'github.com'),
    'git@github.com:org/service.git',
  );
});
