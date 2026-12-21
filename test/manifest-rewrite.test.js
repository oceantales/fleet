import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { acquireVessel } from '../src/commands/acquire.js';
import { abandonVessel } from '../src/commands/abandon.js';
import { reanchorVessel } from '../src/commands/reanchor.js';
import { transferVessel } from '../src/commands/transfer.js';
import { flagVessel } from '../src/commands/vessel.js';
import { crewInit } from '../src/commands/crew-init.js';
import { parseManifestFile, serializeManifest } from '../src/lib/manifest.js';
import { parseSimpleYaml } from '../src/lib/simple-yaml.js';
import { captureOutput, cleanupTempPaths, createTempDir } from './helpers/test-helpers.js';

afterEach(cleanupTempPaths);

// Every top-level key a command may lose, plus one Fleet does not know
// (`lookout`). Its values cover strings that only stay strings when quoted and
// a list whose items contain colons.
const HEADER = [
  '# Fleet manifest',
  'ensign: ocean-tales',
  'includes:',
  '  - path: sub/.fleet.yml',
  '    name: harbour',
  'scripts:',
  '  bootstrap: bin/setup',
  '  start: [docker, compose, up]',
  'crew:',
  '  assistants: [claude]',
  '  agents: shared/agents/',
  'lookout:',
  '  watch: dogwatch',
  '  bells: 8',
  '  version: "3.10"',
  '  enabled: "true"',
  '  ports: ["8080:80", "4443:443"]',
  '  empty: {}',
];

const VESSELS_BLOCK = [
  'vessels:',
  '  - name: dogwatch',
  '    remote: git@example.com:org/dogwatch.git',
  '    target: dogwatch',
  '  - name: lanyard',
  '    # keeps a comment',
  '    remote: local',
  '    target: lanyard',
  '    scripts:',
  '      test: npm test',
];

function manifestText(vesselLines = VESSELS_BLOCK) {
  return [...HEADER, ...vesselLines, ''].join('\n');
}

function without(document, keys) {
  return Object.fromEntries(Object.entries(document).filter(([key]) => !keys.includes(key)));
}

/**
 * Assert that every top-level key except `changed` reads back exactly as
 * before, in the same order, and return the manifest as read afterwards.
 */
async function assertKeysKept(manifestPath, before, changed) {
  const after = parseSimpleYaml(await readFile(manifestPath, 'utf8'));
  assert.deepEqual(without(after, changed), without(before, changed));
  assert.deepEqual(
    Object.keys(after).filter((key) => !changed.includes(key)),
    Object.keys(before).filter((key) => !changed.includes(key)),
  );
  return after;
}

async function setupFleet(content = manifestText()) {
  const root = await createTempDir('fleet-manifest-rewrite-');
  await mkdir(path.join(root, 'sub'), { recursive: true });
  await writeFile(path.join(root, 'sub', '.fleet.yml'), 'vessels: []\n', 'utf8');
  const manifestPath = path.join(root, '.fleet.yml');
  await writeFile(manifestPath, content, 'utf8');
  return { root, manifestPath, before: parseSimpleYaml(content) };
}

function createRepo(repoPath) {
  execFileSync('git', ['init'], { cwd: repoPath, stdio: 'ignore' });
}

test('acquire <remote> keeps every other manifest key', async () => {
  const { manifestPath, before } = await setupFleet();

  await captureOutput(() => acquireVessel({
    manifestPath,
    existingVessels: [],
    remote: 'git@example.com:org/bosun.git',
  }));

  const after = await assertKeysKept(manifestPath, before, ['vessels']);
  assert.deepEqual(after.vessels.slice(0, 2), before.vessels);
  assert.deepEqual(after.vessels[2], {
    name: 'bosun',
    remote: 'git@example.com:org/bosun.git',
    target: 'bosun',
  });
});

test('acquire --fleet keeps every other manifest key', async () => {
  const { root, manifestPath, before } = await setupFleet();
  const deck = path.join(root, 'deck');
  await mkdir(deck, { recursive: true });
  await writeFile(path.join(deck, '.fleet.yml'), 'vessels: []\n', 'utf8');

  await captureOutput(() => acquireVessel({ manifestPath, existingVessels: [], fleetPath: deck }));

  const after = await assertKeysKept(manifestPath, before, ['includes']);
  assert.deepEqual(after.includes, [...before.includes, path.join(deck, '.fleet.yml')]);
});

test('abandon keeps every other manifest key', async () => {
  const { manifestPath, before } = await setupFleet();

  await captureOutput(() => abandonVessel({ manifestPath, vesselName: 'dogwatch' }));

  const after = await assertKeysKept(manifestPath, before, ['vessels']);
  assert.deepEqual(after.vessels, [before.vessels[1]]);
});

test('vessel reanchor keeps every other manifest key', async () => {
  const { manifestPath, before } = await setupFleet();

  await captureOutput(() => reanchorVessel({ manifestPath, vesselName: 'lanyard', newTarget: 'rigging' }));

  const after = await assertKeysKept(manifestPath, before, ['vessels']);
  assert.deepEqual(after.vessels, [
    before.vessels[0],
    { ...before.vessels[1], target: path.join('rigging', 'lanyard') },
  ]);
});

test('vessel transfer keeps every other key in both manifests', async () => {
  const { root, manifestPath, before } = await setupFleet();
  const targetDir = path.join(root, 'outpost');
  await mkdir(targetDir, { recursive: true });
  const targetManifestPath = path.join(targetDir, '.fleet.yml');
  const targetContent = [
    'ensign: outpost',
    'scripts:',
    '  start: bin/start',
    'crew:',
    '  agents: crew/agents/',
    'lookout:',
    '  watch: forenoon',
    'vessels: []',
    '',
  ].join('\n');
  await writeFile(targetManifestPath, targetContent, 'utf8');
  const targetBefore = parseSimpleYaml(targetContent);

  await captureOutput(() => transferVessel({
    sourceManifestPath: manifestPath,
    vesselName: 'lanyard',
    targetManifestPath,
  }));

  const sourceAfter = await assertKeysKept(manifestPath, before, ['vessels']);
  assert.deepEqual(sourceAfter.vessels, [before.vessels[0]]);

  const targetAfter = await assertKeysKept(targetManifestPath, targetBefore, ['vessels']);
  assert.deepEqual(targetAfter.vessels, [before.vessels[1]]);
});

async function setupFlag(vesselLines) {
  const fleet = await setupFleet(manifestText(vesselLines));
  const repoDir = path.join(fleet.root, 'lanyard');
  await mkdir(repoDir, { recursive: true });
  createRepo(repoDir);
  await captureOutput(() => flagVessel({
    vessels: [{ name: 'lanyard', target: repoDir }],
    vesselArg: 'lanyard',
    remoteUrl: 'git@example.com:org/lanyard.git',
    manifestPath: fleet.manifestPath,
  }));
  return fleet;
}

test('vessel flag keeps every other manifest key', async () => {
  const { manifestPath, before } = await setupFlag(VESSELS_BLOCK);

  const after = await assertKeysKept(manifestPath, before, ['vessels']);
  assert.deepEqual(after.vessels, [
    before.vessels[0],
    { ...before.vessels[1], remote: 'git@example.com:org/lanyard.git' },
  ]);
  // The text edit keeps comments.
  assert.match(await readFile(manifestPath, 'utf8'), /# keeps a comment/);
});

test('vessel flag fallback rewrite keeps every other manifest key', async () => {
  // `name` is not the first key, so the text edit cannot find the vessel.
  const { manifestPath, before } = await setupFlag([
    'vessels:',
    '  - target: lanyard',
    '    name: lanyard',
    '    remote: local',
  ]);

  const after = await assertKeysKept(manifestPath, before, ['vessels']);
  assert.deepEqual(after.vessels, [
    { target: 'lanyard', name: 'lanyard', remote: 'git@example.com:org/lanyard.git' },
  ]);
});

test('vessel flag rewrites when the text edit would touch another list', async () => {
  // An unknown list holds `- name: lanyard` before `vessels:`. The text edit
  // would put the remote there; the vessel already has the same remote.
  const content = manifestText([
    'muster:',
    '  - name: lanyard',
    '    role: bosun',
    'vessels:',
    '  - name: lanyard',
    '    remote: git@example.com:org/lanyard.git',
    '    target: lanyard',
  ]);
  const { root, manifestPath, before } = await setupFleet(content);
  const repoDir = path.join(root, 'lanyard');
  await mkdir(repoDir, { recursive: true });
  createRepo(repoDir);

  await captureOutput(() => flagVessel({
    vessels: [{ name: 'lanyard', target: repoDir }],
    vesselArg: 'lanyard',
    remoteUrl: 'git@example.com:org/lanyard.git',
    manifestPath,
  }));

  await assertKeysKept(manifestPath, before, []);
});

async function runCrewInit(vesselLines, header = HEADER) {
  const fleet = await setupFleet([...header, ...vesselLines, ''].join('\n'));
  await captureOutput(() => crewInit({
    manifestPath: fleet.manifestPath,
    vessels: [{ name: 'dogwatch', remote: 'local', target: path.join(fleet.root, 'dogwatch') }],
  }));
  return fleet;
}

function assertCrewWired(after, before) {
  // Existing crew values stay; missing ones are added.
  assert.deepEqual(after.crew.assistants, before.crew.assistants);
  assert.equal(after.crew.agents, before.crew.agents);
  assert.equal(after.crew.commands, 'agents/commands/');
  const added = after.vessels.find((vessel) => vessel.name === 'agents');
  assert.deepEqual(added, { name: 'agents', remote: 'local', target: 'agents' });
  const dogwatch = after.vessels.find((vessel) => vessel.name === 'dogwatch');
  assert.equal(dogwatch.crew.agents, 'agents/apps/dogwatch/agents/');
}

test('crew init keeps every other manifest key', async () => {
  const { manifestPath, before } = await runCrewInit([
    'vessels:',
    '  - name: dogwatch',
    '    remote: local',
    '    target: dogwatch',
  ]);

  const after = await assertKeysKept(manifestPath, before, ['crew', 'vessels']);
  assertCrewWired(after, before);
  assert.match(await readFile(manifestPath, 'utf8'), /# Fleet manifest/);
});

test('crew init fallback rewrite keeps every other manifest key', async () => {
  // A flow-style vessel list defeats the text edit, so crew init rewrites.
  const { manifestPath, before } = await runCrewInit([
    'vessels: [{name: dogwatch, remote: local, target: dogwatch}]',
  ]);

  const after = await assertKeysKept(manifestPath, before, ['crew', 'vessels']);
  assertCrewWired(after, before);
});

test('crew init rewrites when the text edit would misplace crew keys', async () => {
  // A flow-style crew map defeats the text edit, which would add the new crew
  // keys at the top level.
  const header = HEADER
    .filter((line) => !['  assistants: [claude]', '  agents: shared/agents/'].includes(line))
    .map((line) => (line === 'crew:' ? 'crew: {assistants: [claude], agents: shared/agents/}' : line));
  const { manifestPath, before } = await runCrewInit([
    'vessels:',
    '  - name: dogwatch',
    '    remote: local',
    '    target: dogwatch',
  ], header);

  const after = await assertKeysKept(manifestPath, before, ['crew', 'vessels']);
  assertCrewWired(after, before);
});

test('serializeManifest round-trips values the parser would read as other types', () => {
  const content = manifestText();
  const parsed = parseManifestFile(content, 'fleet.yml');
  const written = serializeManifest({ document: parsed.document });
  assert.deepEqual(parseSimpleYaml(written), parseSimpleYaml(content));
});

test('serializeManifest writes legacy boats as vessels in place', () => {
  const parsed = parseManifestFile(
    'ensign: ocean-tales\nboats:\n  - name: dogwatch\n    remote: local\nlookout: forenoon\n',
    'fleet.yml',
  );
  const written = parseSimpleYaml(serializeManifest({ document: parsed.document }));
  assert.deepEqual(Object.keys(written), ['ensign', 'vessels', 'lookout']);
  assert.deepEqual(written.vessels, [{ name: 'dogwatch', remote: 'local' }]);
});

test('serializeManifest gives an empty manifest the starter shape', () => {
  assert.equal(
    serializeManifest({ document: {}, vessels: [{ name: 'dogwatch', remote: 'local' }] }),
    'includes: []\n\nvessels:\n  - name: dogwatch\n    remote: local\n\n',
  );
});

test('serializeManifest round-trips lists the block form cannot hold', () => {
  const document = {
    lookout: [
      { ports: ['8080', '8443'], watch: 'dogwatch' },
      { tags: [{ deep: [1, 2] }], name: 'lanyard' },
    ],
    mixed: ['8080:80', { bells: 8 }, ['a:b']],
    nested: [['a:b', 'c'], []],
    vessels: [{ tags: ['web', 'api'], name: 'dogwatch' }],
  };
  assert.deepEqual(parseSimpleYaml(serializeManifest({ document })), document);
});

test('serializeManifest prefers filled legacy boats over an empty vessels list', () => {
  const parsed = parseManifestFile(
    'vessels: []\nboats:\n  - name: dogwatch\n    remote: local\n',
    'fleet.yml',
  );
  assert.deepEqual(parsed.vessels, [{ name: 'dogwatch', remote: 'local' }]);
  const written = parseSimpleYaml(serializeManifest({ document: parsed.document, vessels: [] }));
  assert.deepEqual(written, { vessels: [] });
});
