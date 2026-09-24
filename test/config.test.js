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
    'vessels:\n  - name: app\n    remote: git@example.com:app.git\n    target: repos/app\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  assert.equal(config.vessels.length, 1);
  assert.equal(config.vessels[0].name, 'app');
  assert.equal(config.vessels[0].branch, 'main');
  assert.equal(config.vessels[0].target, path.resolve(tempDir, 'repos/app'));
  assert.equal(config.vessels[0].shadow, false);
});

test('loads a declared ensign without deriving one when absent', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'ensign: bh\nvessels:\n  - name: app\n    remote: git@example.com:app.git\n',
    'utf8',
  );

  const declared = await loadFleetConfig({ cwd: tempDir });
  assert.equal(declared.ensign, 'bh');
  assert.equal(declared.vessels[0].ensign, 'bh');

  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: app\n    remote: git@example.com:app.git\n',
    'utf8',
  );
  const absent = await loadFleetConfig({ cwd: tempDir });
  assert.equal(absent.ensign, null);
  assert.equal(absent.vessels[0].ensign, null);
});

for (const invalidEnsign of ['BH', 'bh/config', 'bh.config', 'bh config', '-bh']) {
  test(`rejects invalid ensign ${invalidEnsign}`, async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      `ensign: "${invalidEnsign}"\nvessels: []\n`,
      'utf8',
    );

    await assert.rejects(() => loadFleetConfig({ cwd: tempDir }), /ensign must match/);
  });
}

test('normalizes explicit shadow booleans and retains shadows in the canonical fleet collection', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    [
      'vessels:',
      '  - name: ordinary',
      '    remote: git@example.com:ordinary.git',
      '    shadow: false',
      '  - name: support-index',
      '    remote: git@example.com:support-index.git',
      '    shadow: true',
      '',
    ].join('\n'),
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });

  assert.deepEqual(
    config.vessels.map(({ name, shadow }) => ({ name, shadow })),
    [
      { name: 'ordinary', shadow: false },
      { name: 'support-index', shadow: true },
    ],
  );
  assert.equal(config.boats, config.vessels);
});

for (const invalidShadow of ['"true"', '1', '{}', '[]']) {
  test(`rejects non-boolean vessel shadow value ${invalidShadow}`, async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'vessels:',
        '  - name: support-index',
        '    remote: git@example.com:support-index.git',
        `    shadow: ${invalidShadow}`,
        '',
      ].join('\n'),
      'utf8',
    );

    await assert.rejects(
      () => loadFleetConfig({ cwd: tempDir }),
      /Vessel "support-index".*invalid shadow field.*boolean/,
    );
  });
}

test('defaults missing target to vessel name under manifest directory', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: app\n    remote: git@example.com:app.git\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  assert.equal(config.vessels.length, 1);
  assert.equal(config.vessels[0].target, path.resolve(tempDir, 'app'));
});

test('accepts legacy boats key for backward compatibility', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'boats:\n  - name: legacy\n    remote: git@example.com:legacy.git\n    target: repos/legacy\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  assert.equal(config.vessels.length, 1);
  assert.equal(config.vessels[0].name, 'legacy');
});

test('loads ancestor manifest when running inside nested directories', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: root-app\n    remote: git@example.com:root.git\n    target: repos/root\n',
    'utf8',
  );

  const nestedDir = path.join(tempDir, 'nested', 'service');
  await mkdir(nestedDir, { recursive: true });

  const config = await loadFleetConfig({ cwd: nestedDir });
  assert.equal(config.manifestPath, path.join(tempDir, '.fleet.yml'));
  assert.equal(config.vessels.length, 1);
  assert.equal(config.vessels[0].name, 'root-app');
});

test('prefers current directory manifest over ancestor manifest', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: root-app\n    remote: git@example.com:root.git\n    target: repos/root\n',
    'utf8',
  );

  const nestedDir = path.join(tempDir, 'nested');
  await mkdir(nestedDir, { recursive: true });
  await writeFile(
    path.join(nestedDir, '.fleet.yml'),
    'vessels:\n  - name: nested-app\n    remote: git@example.com:nested.git\n    target: repos/nested\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: nestedDir });
  assert.equal(config.manifestPath, path.join(nestedDir, '.fleet.yml'));
  assert.equal(config.vessels.length, 1);
  assert.equal(config.vessels[0].name, 'nested-app');
});

test('merges included manifests depth-first', async () => {
  const tempDir = await createTempDir();
  await mkdir(path.join(tempDir, 'work'), { recursive: true });

  await writeFile(
    path.join(tempDir, 'work', 'fleet.yml'),
    'vessels:\n  - name: work-app\n    remote: git@example.com:work.git\n    target: repos/work-app\n',
    'utf8',
  );

  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'includes:\n  - work/fleet.yml\nvessels:\n  - name: personal-app\n    remote: git@example.com:personal.git\n    branch: develop\n    target: repos/personal-app\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  assert.equal(config.vessels.length, 2);
  assert.deepEqual(
    config.vessels.map((vessel) => vessel.name),
    ['work-app', 'personal-app'],
  );
  const personal = config.vessels.find((vessel) => vessel.name === 'personal-app');
  assert.equal(personal.branch, 'develop');
  assert.equal(personal.target, path.resolve(tempDir, 'repos/personal-app'));
  const work = config.vessels.find((vessel) => vessel.name === 'work-app');
  assert.equal(work.target, path.resolve(tempDir, 'work', 'repos/work-app'));
});

test('defaults missing target relative to the defining included manifest', async () => {
  const tempDir = await createTempDir();
  await mkdir(path.join(tempDir, 'work'), { recursive: true });

  await writeFile(
    path.join(tempDir, 'work', 'fleet.yml'),
    'vessels:\n  - name: work-app\n    remote: git@example.com:work.git\n',
    'utf8',
  );

  await writeFile(path.join(tempDir, '.fleet.yml'), 'includes:\n  - work/fleet.yml\n', 'utf8');

  const config = await loadFleetConfig({ cwd: tempDir });
  assert.equal(config.vessels.length, 1);
  assert.equal(config.vessels[0].target, path.resolve(tempDir, 'work', 'work-app'));
});

test('allows duplicate vessel names across different manifests', async () => {
  const tempDir = await createTempDir();
  await mkdir(path.join(tempDir, 'shared'), { recursive: true });

  await writeFile(
    path.join(tempDir, 'shared', 'fleet.yml'),
    'vessels:\n  - name: duplicate\n    remote: git@example.com:dup.git\n    target: repos/dup\n',
    'utf8',
  );

  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'includes:\n  - shared/fleet.yml\nvessels:\n  - name: duplicate\n    remote: git@example.com:other.git\n    target: repos/other\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  assert.equal(config.vessels.length, 2);

  const rootDuplicate = config.vessels.find((vessel) => vessel.source === path.join(tempDir, '.fleet.yml'));
  assert.equal(rootDuplicate?.name, 'duplicate');
  assert.equal(rootDuplicate?.qualifier, null);

  const includedDuplicate = config.vessels.find(
    (vessel) => vessel.source === path.join(tempDir, 'shared', 'fleet.yml'),
  );
  assert.equal(includedDuplicate?.name, 'duplicate');
  assert.equal(includedDuplicate?.qualifier, 'shared');
  assert.equal(includedDuplicate?.sourceName, 'shared');
});

test('throws when duplicate vessel names exist within one manifest', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: duplicate\n    remote: git@example.com:dup-a.git\n    target: repos/a\n  - name: duplicate\n    remote: git@example.com:dup-b.git\n    target: repos/b\n',
    'utf8',
  );

  await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
});

test('errors when manifest missing required fields', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: broken\n    target: repos/broken\n',
    'utf8',
  );

  await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
});

test('errors when default target cannot be derived from vessel name', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: ../broken\n    remote: git@example.com:broken.git\n',
    'utf8',
  );

  await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
});

test('expands home-relative target paths', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: home-app\n    remote: git@example.com:home.git\n    target: ~/Fleet/home-app\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  const homeVessel = config.vessels[0];
  assert.equal(homeVessel.target, path.join(os.homedir(), 'Fleet', 'home-app'));
});

test('errors when manifest missing entirely', async () => {
  const tempDir = await createTempDir();
  await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
});

test('loads fleet-level scripts and applies to vessels', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'scripts:\n  bootstrap: bin/setup\n  start: bin/server\n  stop: bin/halt\nvessels:\n  - name: app\n    remote: git@example.com:app.git\n    target: repos/app\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  assert.deepEqual(config.scripts, {
    bootstrap: 'bin/setup',
    start: 'bin/server',
    stop: 'bin/halt',
  });
  const vessel = config.vessels[0];
  assert.deepEqual(vessel.scripts, {
    bootstrap: 'bin/setup',
    start: 'bin/server',
    stop: 'bin/halt',
  });
});

test('vessel-level scripts override fleet-level defaults', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'scripts:\n  start: bin/server\nvessels:\n  - name: app\n    remote: git@example.com:app.git\n    target: repos/app\n    scripts:\n      start: [docker, compose, up]\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  const vessel = config.vessels[0];
  assert.deepEqual(vessel.scripts, {
    start: ['docker', 'compose', 'up'],
  });
});

test('errors on unknown script keys', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'scripts:\n  unknown: bin/x\nvessels:\n  - name: app\n    remote: git@example.com:app.git\n    target: repos/app\n',
    'utf8',
  );

  await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), /unknown key "unknown"/);
});

test('errors on empty script value', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'scripts:\n  start: ""\nvessels:\n  - name: app\n    remote: git@example.com:app.git\n    target: repos/app\n',
    'utf8',
  );

  await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), /non-empty string/);
});

test('vessel with valid flagship parses correctly', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: app\n    remote: git@example.com:app.git\n    target: repos/app\n    flagship: mother\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  assert.equal(config.vessels.length, 1);
  assert.equal(config.vessels[0].name, 'app');
  assert.equal(config.vessels[0].flagship, 'mother');
});

test('vessel without flagship defaults to undefined', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: app\n    remote: git@example.com:app.git\n    target: repos/app\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  assert.equal(config.vessels.length, 1);
  assert.equal(config.vessels[0].flagship, undefined);
});

test('errors on invalid flagship with path separator', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: app\n    remote: git@example.com:app.git\n    target: repos/app\n    flagship: "../mother"\n',
    'utf8',
  );

  await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
});

test('errors on empty flagship string', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: app\n    remote: git@example.com:app.git\n    target: repos/app\n    flagship: ""\n',
    'utf8',
  );

  await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
});
