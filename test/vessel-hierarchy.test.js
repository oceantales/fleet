import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadFleetConfig } from '../src/lib/config.js';
import { getFlagshipChain, getSquadron } from '../src/lib/vessel-hierarchy.js';

async function createTempDir() {
  return mkdtemp(path.join(os.tmpdir(), 'fleet-test-'));
}

test('warns on unknown flagship name within same manifest', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: child\n    remote: git@example.com:child.git\n    target: repos/child\n    flagship: missing-mother\n',
    'utf8',
  );

  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));

  try {
    await loadFleetConfig({ cwd: tempDir });
  } finally {
    console.warn = originalWarn;
  }

  assert.ok(warnings.some((w) => w.includes('unknown flagship') && w.includes('missing-mother')));
});

test('does not warn when flagship is known in same manifest', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: mother\n    remote: git@example.com:mother.git\n    target: repos/mother\n  - name: child\n    remote: git@example.com:child.git\n    target: repos/child\n    flagship: mother\n',
    'utf8',
  );

  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));

  let config;
  try {
    config = await loadFleetConfig({ cwd: tempDir });
  } finally {
    console.warn = originalWarn;
  }

  assert.ok(!warnings.some((w) => w.includes('unknown flagship')));
  const child = config.vessels.find((v) => v.name === 'child');
  assert.equal(child.flagship, 'mother');
});

test('warns on cyclic flagship chain', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: a\n    remote: git@example.com:a.git\n    target: repos/a\n    flagship: b\n  - name: b\n    remote: git@example.com:b.git\n    target: repos/b\n    flagship: a\n',
    'utf8',
  );

  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));

  try {
    await loadFleetConfig({ cwd: tempDir });
  } finally {
    console.warn = originalWarn;
  }

  assert.ok(warnings.some((w) => w.includes('cyclic')) && warnings.some((w) => w.includes('a')));
  assert.ok(warnings.some((w) => w.includes('cyclic')) && warnings.some((w) => w.includes('b')));
});

test('warns on multi-step cyclic flagship chain', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: a\n    remote: git@example.com:a.git\n    target: repos/a\n    flagship: b\n  - name: b\n    remote: git@example.com:b.git\n    target: repos/b\n    flagship: c\n  - name: c\n    remote: git@example.com:c.git\n    target: repos/c\n    flagship: a\n',
    'utf8',
  );

  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));

  try {
    await loadFleetConfig({ cwd: tempDir });
  } finally {
    console.warn = originalWarn;
  }

  assert.ok(warnings.some((w) => w.includes('cyclic') && w.includes('a')));
  assert.ok(warnings.some((w) => w.includes('cyclic') && w.includes('b')));
  assert.ok(warnings.some((w) => w.includes('cyclic') && w.includes('c')));
});

test('getFlagshipChain returns single-step chain', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: mother\n    remote: git@example.com:mother.git\n    target: repos/mother\n  - name: child\n    remote: git@example.com:child.git\n    target: repos/child\n    flagship: mother\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  const child = config.vessels.find((v) => v.name === 'child');
  const chain = getFlagshipChain(child, new Map(config.vessels.map((v) => [`${path.resolve(v.source)}::${v.name}`, v])));
  assert.deepEqual(chain, ['mother']);
});

test('getFlagshipChain returns multi-step chain', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: grandparent\n    remote: git@example.com:grandparent.git\n    target: repos/grandparent\n  - name: parent\n    remote: git@example.com:parent.git\n    target: repos/parent\n    flagship: grandparent\n  - name: child\n    remote: git@example.com:child.git\n    target: repos/child\n    flagship: parent\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  const child = config.vessels.find((v) => v.name === 'child');
  const vesselMap = new Map(config.vessels.map((v) => [`${path.resolve(v.source)}::${v.name}`, v]));
  const chain = getFlagshipChain(child, vesselMap);
  assert.deepEqual(chain, ['parent', 'grandparent']);
});

test('getFlagshipChain returns empty array for top-level vessel', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: top\n    remote: git@example.com:top.git\n    target: repos/top\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  const top = config.vessels.find((v) => v.name === 'top');
  const chain = getFlagshipChain(top, new Map(config.vessels.map((v) => [`${path.resolve(v.source)}::${v.name}`, v])));
  assert.deepEqual(chain, []);
});

test('getSquadron returns direct and indirect subordinates', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: flagship\n    remote: git@example.com:flagship.git\n    target: repos/flagship\n  - name: direct\n    remote: git@example.com:direct.git\n    target: repos/direct\n    flagship: flagship\n  - name: indirect\n    remote: git@example.com:indirect.git\n    target: repos/indirect\n    flagship: direct\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  const flagship = config.vessels.find((v) => v.name === 'flagship');
  const vesselMap = new Map(config.vessels.map((v) => [`${path.resolve(v.source)}::${v.name}`, v]));
  const squadron = getSquadron(flagship, vesselMap);
  assert.deepEqual(squadron.sort(), ['direct', 'indirect']);
});

test('getSquadron returns empty array for vessel with no subordinates', async () => {
  const tempDir = await createTempDir();
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'vessels:\n  - name: flagship\n    remote: git@example.com:flagship.git\n    target: repos/flagship\n  - name: child\n    remote: git@example.com:child.git\n    target: repos/child\n    flagship: flagship\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  const child = config.vessels.find((v) => v.name === 'child');
  const vesselMap = new Map(config.vessels.map((v) => [`${path.resolve(v.source)}::${v.name}`, v]));
  const squadron = getSquadron(child, vesselMap);
  assert.deepEqual(squadron, []);
});

test('getSquadron ignores vessels from other manifests', async () => {
  const tempDir = await createTempDir();
  await mkdir(path.join(tempDir, 'sub'), { recursive: true });
  await writeFile(
    path.join(tempDir, 'sub', 'fleet.yml'),
    'vessels:\n  - name: child\n    remote: git@example.com:child.git\n    target: repos/child\n    flagship: flagship\n',
    'utf8',
  );
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    'includes:\n  - sub/fleet.yml\nvessels:\n  - name: flagship\n    remote: git@example.com:flagship.git\n    target: repos/flagship\n',
    'utf8',
  );

  const config = await loadFleetConfig({ cwd: tempDir });
  const flagship = config.vessels.find((v) => v.name === 'flagship' && v.qualifier === null);
  const vesselMap = new Map(config.vessels.map((v) => [`${path.resolve(v.source)}::${v.name}`, v]));
  const squadron = getSquadron(flagship, vesselMap);
  // child is in a different manifest, so it should not appear
  assert.deepEqual(squadron, []);
});
