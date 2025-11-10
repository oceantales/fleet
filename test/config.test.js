import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadFleetConfig, FleetConfigError } from '../src/lib/config.js';

async function createTempDir() {
  return mkdtemp(path.join(os.tmpdir(), 'fleet-test-'));
}

test('loads local manifest before home manifest', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'boats:\n  - name: app\n    remote: git@example.com:app.git\n    target: repos/app\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  assert.equal(config.boats.length, 1);
  assert.equal(config.boats[0].name, 'app');
  assert.equal(config.boats[0].branch, 'main');
  assert.equal(config.boats[0].target, path.resolve(tempDir, 'repos/app'));
});

test('loads ancestor manifest when running inside nested directories', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'boats:\n  - name: root-app\n    remote: git@example.com:root.git\n    target: repos/root\n',
    'utf8',
  );

  const nestedDir = path.join(tempDir, 'nested', 'service');
  await mkdir(nestedDir, { recursive: true });

  const config = await loadFleetConfig({ cwd: nestedDir });
  assert.equal(config.manifestPath, path.join(tempDir, '.fleet.yml'));
  assert.equal(config.boats.length, 1);
  assert.equal(config.boats[0].name, 'root-app');
});

test('prefers current directory manifest over ancestor manifest', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'boats:\n  - name: root-app\n    remote: git@example.com:root.git\n    target: repos/root\n',
    'utf8',
  );

  const nestedDir = path.join(tempDir, 'nested');
  await mkdir(nestedDir, { recursive: true });
  await writeFile(
    path.join(nestedDir, '.fleet.yml'),
    'boats:\n  - name: nested-app\n    remote: git@example.com:nested.git\n    target: repos/nested\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: nestedDir });
  assert.equal(config.manifestPath, path.join(nestedDir, '.fleet.yml'));
  assert.equal(config.boats.length, 1);
  assert.equal(config.boats[0].name, 'nested-app');
});

test('merges included manifests depth-first', async () => {
  const tempDir = await createTempDir();
  await mkdir(path.join(tempDir, 'work'), { recursive: true });

  await writeFile(
    path.join(tempDir, 'work', 'fleet.yml'),
    'boats:\n  - name: work-app\n    remote: git@example.com:work.git\n    target: repos/work-app\n',
    'utf8',
  );

  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'includes:\n  - work/fleet.yml\nboats:\n  - name: personal-app\n    remote: git@example.com:personal.git\n    branch: develop\n    target: repos/personal-app\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  assert.equal(config.boats.length, 2);
  assert.deepEqual(
    config.boats.map((boat) => boat.name),
    ['work-app', 'personal-app'],
  );
  const personal = config.boats.find((boat) => boat.name === 'personal-app');
  assert.equal(personal.branch, 'develop');
  assert.equal(personal.target, path.resolve(tempDir, 'repos/personal-app'));
  const work = config.boats.find((boat) => boat.name === 'work-app');
  assert.equal(work.target, path.resolve(tempDir, 'work', 'repos/work-app'));
});

test('throws on duplicate boat names across includes', async () => {
  const tempDir = await createTempDir();
  await mkdir(path.join(tempDir, 'shared'), { recursive: true });

  await writeFile(
    path.join(tempDir, 'shared', 'fleet.yml'),
    'boats:\n  - name: duplicate\n    remote: git@example.com:dup.git\n    target: repos/dup\n',
    'utf8',
  );

  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'includes:\n  - shared/fleet.yml\nboats:\n  - name: duplicate\n    remote: git@example.com:other.git\n    target: repos/other\n',
    'utf8',
  );

  await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
});

test('errors when manifest missing required fields', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'boats:\n  - name: broken\n    remote: git@example.com:broken.git\n',
    'utf8',
  );

  await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
});

test('expands home-relative target paths', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'boats:\n  - name: home-app\n    remote: git@example.com:home.git\n    target: ~/Fleet/home-app\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  const homeBoat = config.boats[0];
  assert.equal(homeBoat.target, path.join(os.homedir(), 'Fleet', 'home-app'));
});

test('errors when manifest missing entirely', async () => {
  const tempDir = await createTempDir();
  await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
});
