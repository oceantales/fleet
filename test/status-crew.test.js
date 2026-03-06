import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { musterVessels } from '../src/commands/muster.js';
import { createStyles, detectCrewState, formatFleetStatusLines } from '../src/commands/status.js';
import { cleanupTempPaths, createTempDir } from './helpers/test-helpers.js';

afterEach(cleanupTempPaths);

async function setupCrewSource(tempDir) {
  const agentsDir = path.join(tempDir, 'crew', 'agents');
  const commandsDir = path.join(tempDir, 'crew', 'commands');
  const skillsDir = path.join(tempDir, 'crew', 'skills');
  const configDir = path.join(tempDir, 'crew', 'config');
  await mkdir(path.join(skillsDir, 'review'), { recursive: true });
  await mkdir(agentsDir, { recursive: true });
  await mkdir(commandsDir, { recursive: true });
  await mkdir(configDir, { recursive: true });
  await writeFile(path.join(agentsDir, 'coder.md'), '# coder\n', 'utf8');
  await writeFile(path.join(commandsDir, 'check.md'), '# check\n', 'utf8');
  await writeFile(path.join(skillsDir, 'review', 'SKILL.md'), '# review\n', 'utf8');
  await writeFile(path.join(configDir, 'opencode.json'), '{}\n', 'utf8');

  return {
    assistants: ['claude'],
    agents: [agentsDir],
    commands: [commandsDir],
    skills: [skillsDir],
    cargo: {
      opencode: {
        source: path.join(configDir, 'opencode.json'),
        target: 'opencode.json',
      },
    },
    logbooks: ['doc/research'],
    agents_md: null,
    claude_md: null,
  };
}

async function setupVesselRoot(tempDir, name) {
  const root = path.join(tempDir, name);
  await mkdir(path.join(root, '.git', 'info'), { recursive: true });
  await mkdir(path.join(root, 'doc', 'research'), { recursive: true });
  return root;
}

test('detectCrewState classifies mustered, stale, and not mustered', async () => {
  const tempDir = await createTempDir('fleet-status-crew-');
  const fleetCrew = await setupCrewSource(tempDir);

  const musteredRoot = await setupVesselRoot(tempDir, 'mustered');
  const musteredVessel = { name: 'mustered', target: musteredRoot, source: path.join(tempDir, '.fleet.yml') };
  await musterVessels([musteredVessel], { fleetCrew });
  const mustered = await detectCrewState(musteredVessel, { fleetCrew });
  assert.equal(mustered.state, 'mustered');

  const staleRoot = await setupVesselRoot(tempDir, 'stale');
  const staleVessel = { name: 'stale', target: staleRoot, source: path.join(tempDir, '.fleet.yml') };
  const staleTarget = path.join(staleRoot, '.claude', 'agents', 'coder.md');
  await mkdir(path.dirname(staleTarget), { recursive: true });
  const wrongSource = path.join(tempDir, 'wrong-coder.md');
  await writeFile(wrongSource, 'wrong\n', 'utf8');
  await symlink(path.relative(path.dirname(staleTarget), wrongSource), staleTarget);
  const stale = await detectCrewState(staleVessel, { fleetCrew });
  assert.equal(stale.state, 'stale');

  const freshRoot = await setupVesselRoot(tempDir, 'fresh');
  const freshVessel = { name: 'fresh', target: freshRoot, source: path.join(tempDir, '.fleet.yml') };
  const notMustered = await detectCrewState(freshVessel, { fleetCrew });
  assert.equal(notMustered.state, 'not mustered');
});

test('status output includes crew information when enabled', () => {
  const lines = formatFleetStatusLines({
    entries: [
      {
        vessel: { name: 'api', source: '/fleet/.fleet.yml' },
        summary: { isClean: true, branch: 'main' },
        crew: {
          configured: true,
          state: 'mustered',
          assistantCount: 2,
          logbookCount: 3,
          existingLogbooks: 1,
        },
      },
    ],
    showAll: true,
    showRebase: false,
    showCrew: true,
    deep: false,
    styles: { bold: (v) => v, dim: (v) => v, green: (v) => v, yellow: (v) => v, red: (v) => v, cyan: (v) => v },
    cwd: '/fleet',
    rootManifestPath: '/fleet/.fleet.yml',
    backlog: null,
  });

  assert.match(lines[0], /crew mustered/);
  assert.match(lines[0], /2 assistants/);
  assert.match(lines[0], /logbooks 1\/3/);
});

test('status output is unchanged when --crew is not enabled', () => {
  const base = formatFleetStatusLines({
    entries: [
      {
        vessel: { name: 'api', source: '/fleet/.fleet.yml' },
        summary: { isClean: true, branch: 'main' },
      },
    ],
    showAll: true,
    showRebase: false,
    showCrew: false,
    deep: false,
    styles: { bold: (v) => v, dim: (v) => v, green: (v) => v, yellow: (v) => v, red: (v) => v, cyan: (v) => v },
    cwd: '/fleet',
    rootManifestPath: '/fleet/.fleet.yml',
    backlog: null,
  });

  assert.equal(base[0], 'api on main: clean');
});

test('status output shows unconfigured crew when crew flag is set', () => {
  const lines = formatFleetStatusLines({
    entries: [
      {
        vessel: { name: 'api', source: '/fleet/.fleet.yml' },
        summary: { isClean: true, branch: 'main' },
        crew: {
          configured: false,
          state: 'unconfigured',
          assistantCount: 0,
          logbookCount: 0,
          existingLogbooks: 0,
        },
      },
    ],
    showAll: true,
    showRebase: false,
    showCrew: true,
    deep: false,
    styles: { bold: (v) => v, dim: (v) => v, green: (v) => v, yellow: (v) => v, red: (v) => v, cyan: (v) => v },
    cwd: '/fleet',
    rootManifestPath: '/fleet/.fleet.yml',
    backlog: null,
  });

  assert.match(lines[0], /crew unconfigured/);
});

test('crew formatting respects NO_COLOR output', () => {
  const previousNoColor = process.env.NO_COLOR;
  process.env.NO_COLOR = '1';

  try {
    const styles = createStyles();
    const lines = formatFleetStatusLines({
      entries: [
        {
          vessel: { name: 'api', source: '/fleet/.fleet.yml' },
          summary: { isClean: true, branch: 'main' },
          crew: {
            configured: true,
            state: 'not mustered',
            assistantCount: 1,
            logbookCount: 1,
            existingLogbooks: 0,
          },
        },
      ],
      showAll: true,
      showRebase: false,
      showCrew: true,
      deep: false,
      styles,
      cwd: '/fleet',
      rootManifestPath: '/fleet/.fleet.yml',
      backlog: null,
    });

    assert(!lines[0].includes('\u001b['));
    assert.match(lines[0], /crew not mustered/);
  } finally {
    if (previousNoColor === undefined) {
      delete process.env.NO_COLOR;
    } else {
      process.env.NO_COLOR = previousNoColor;
    }
  }
});
