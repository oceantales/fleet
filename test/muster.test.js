import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, readlink, symlink, writeFile, lstat } from 'node:fs/promises';
import path from 'node:path';
import {
  cleanBrokenSymlinks,
  computeRelativePath,
  musterVessels,
} from '../src/commands/muster.js';
import { cleanupTempPaths, createTempDir, pathExists } from './helpers/test-helpers.js';

afterEach(cleanupTempPaths);

async function setupCrewSources(rootDir) {
  const crewRoot = path.join(rootDir, 'crew');
  const agentsDir = path.join(crewRoot, 'agents');
  const commandsDir = path.join(crewRoot, 'commands');
  const skillsDir = path.join(crewRoot, 'skills');
  const cargoOpenSpec = path.join(crewRoot, 'cargo', 'openspec');

  await mkdir(agentsDir, { recursive: true });
  await mkdir(commandsDir, { recursive: true });
  await mkdir(path.join(skillsDir, 'review', 'references'), { recursive: true });
  await mkdir(cargoOpenSpec, { recursive: true });

  await writeFile(path.join(agentsDir, 'coder.md'), '# coder\n', 'utf8');
  await writeFile(path.join(agentsDir, 'reviewer.opencode.md'), '# reviewer\n', 'utf8');
  await writeFile(path.join(commandsDir, 'check-style.md'), '# check style\n', 'utf8');
  await writeFile(path.join(skillsDir, 'review', 'SKILL.md'), '# review skill\n', 'utf8');
  await writeFile(path.join(cargoOpenSpec, 'README.md'), 'cargo\n', 'utf8');
  await writeFile(path.join(crewRoot, 'AGENTS.md'), '# agents\n', 'utf8');
  await writeFile(path.join(crewRoot, 'CLAUDE.md'), '# claude\n', 'utf8');

  return {
    agentsDir,
    commandsDir,
    skillsDir,
    cargoOpenSpec,
    agentsMd: path.join(crewRoot, 'AGENTS.md'),
    claudeMd: path.join(crewRoot, 'CLAUDE.md'),
  };
}

async function setupVesselRepo(rootDir, vesselName) {
  const vesselRoot = path.join(rootDir, 'repos', vesselName);
  await mkdir(path.join(vesselRoot, '.git', 'info'), { recursive: true });
  await writeFile(path.join(vesselRoot, '.git', 'info', 'exclude'), '', 'utf8');
  return vesselRoot;
}

async function assertSymlinkTarget(targetPath, sourcePath) {
  const targetStat = await lstat(targetPath);
  assert.equal(targetStat.isSymbolicLink(), true, `${targetPath} should be a symlink`);
  const linkValue = await readlink(targetPath);
  assert.equal(linkValue, path.relative(path.dirname(targetPath), sourcePath));
}

function makeFleetCrew(source) {
  return {
    assistants: ['claude', 'opencode'],
    agents: [source.agentsDir],
    commands: [source.commandsDir],
    skills: [source.skillsDir],
    agents_md: source.agentsMd,
    claude_md: source.claudeMd,
    cargo: { openspec: { source: source.cargoOpenSpec, target: 'openspec' } },
    logbooks: [],
  };
}

test('computeRelativePath returns portable target-relative path', () => {
  const target = '/work/vessel/.opencode/agents/reviewer.md';
  const source = '/work/crew/agents/reviewer.opencode.md';
  assert.equal(computeRelativePath(target, source), '../../../crew/agents/reviewer.opencode.md');
});

test('muster creates symlinks for agents, commands, skills, root files, and cargo', async () => {
  const tempDir = await createTempDir('fleet-muster-test-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const fleetCrew = makeFleetCrew(source);

  await musterVessels(
    [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
    { fleetCrew },
  );

  await assertSymlinkTarget(path.join(vesselRoot, '.claude', 'agents', 'coder.md'), path.join(source.agentsDir, 'coder.md'));
  await assertSymlinkTarget(path.join(vesselRoot, '.opencode', 'agents', 'coder.md'), path.join(source.agentsDir, 'coder.md'));
  await assertSymlinkTarget(
    path.join(vesselRoot, '.opencode', 'agents', 'reviewer.md'),
    path.join(source.agentsDir, 'reviewer.opencode.md'),
  );
  assert.equal(await pathExists(path.join(vesselRoot, '.claude', 'agents', 'reviewer.md')), false);

  await assertSymlinkTarget(
    path.join(vesselRoot, '.claude', 'commands', 'check-style.md'),
    path.join(source.commandsDir, 'check-style.md'),
  );
  await assertSymlinkTarget(
    path.join(vesselRoot, '.opencode', 'commands', 'check-style.md'),
    path.join(source.commandsDir, 'check-style.md'),
  );

  await assertSymlinkTarget(path.join(vesselRoot, '.claude', 'skills', 'review'), path.join(source.skillsDir, 'review'));
  await assertSymlinkTarget(path.join(vesselRoot, '.opencode', 'skills', 'review'), path.join(source.skillsDir, 'review'));

  await assertSymlinkTarget(path.join(vesselRoot, 'AGENTS.md'), source.agentsMd);
  await assertSymlinkTarget(path.join(vesselRoot, 'CLAUDE.md'), source.claudeMd);
  await assertSymlinkTarget(path.join(vesselRoot, 'openspec'), source.cargoOpenSpec);
});

test('git exclude adds entries once without duplicates', async () => {
  const tempDir = await createTempDir('fleet-muster-test-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const fleetCrew = makeFleetCrew(source);
  const vessel = { name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') };

  await musterVessels([vessel], { fleetCrew });
  await musterVessels([vessel], { fleetCrew });

  const exclude = await readFile(path.join(vesselRoot, '.git', 'info', 'exclude'), 'utf8');
  const entries = exclude
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const unique = new Set(entries);

  assert.equal(entries.length, unique.size);
  assert.ok(entries.includes('.opencode/agents/reviewer.md'));
  assert.ok(entries.includes('.claude/agents/coder.md'));
  assert.ok(entries.includes('AGENTS.md'));
});

test('cleanBrokenSymlinks removes broken links', async () => {
  const tempDir = await createTempDir('fleet-muster-test-');
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const brokenDir = path.join(vesselRoot, '.opencode', 'agents');
  await mkdir(brokenDir, { recursive: true });
  const brokenPath = path.join(brokenDir, 'old.md');
  await symlink(path.join(tempDir, 'does-not-exist.md'), brokenPath);

  const removed = await cleanBrokenSymlinks(brokenDir);
  assert.deepEqual(removed, [brokenPath]);
  assert.equal(await pathExists(brokenPath), false);
});

test('muster preserves existing regular files at targets', async () => {
  const tempDir = await createTempDir('fleet-muster-test-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const fleetCrew = makeFleetCrew(source);

  const protectedTarget = path.join(vesselRoot, '.opencode', 'agents', 'coder.md');
  await mkdir(path.dirname(protectedTarget), { recursive: true });
  await writeFile(protectedTarget, 'keep me\n', 'utf8');

  const summary = await musterVessels(
    [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
    { fleetCrew },
  );

  const content = await readFile(protectedTarget, 'utf8');
  assert.equal(content, 'keep me\n');
  assert.ok(summary.skipped > 0);
});

test('muster updates stale symlinks', async () => {
  const tempDir = await createTempDir('fleet-muster-test-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const fleetCrew = makeFleetCrew(source);

  const staleTarget = path.join(vesselRoot, '.opencode', 'agents', 'reviewer.md');
  await mkdir(path.dirname(staleTarget), { recursive: true });
  const staleSource = path.join(tempDir, 'old-reviewer.md');
  await writeFile(staleSource, 'old\n', 'utf8');
  await symlink(path.relative(path.dirname(staleTarget), staleSource), staleTarget);

  const summary = await musterVessels(
    [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
    { fleetCrew },
  );

  await assertSymlinkTarget(staleTarget, path.join(source.agentsDir, 'reviewer.opencode.md'));
  assert.ok(summary.updated > 0);
});

test('muster warns and skips unknown assistant suffixes', async () => {
  const tempDir = await createTempDir('fleet-muster-test-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const fleetCrew = makeFleetCrew(source);

  await writeFile(path.join(source.agentsDir, 'mystery.unknown.md'), '# mystery\n', 'utf8');

  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (message) => {
    warnings.push(String(message));
  };

  try {
    await musterVessels(
      [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
      { fleetCrew },
    );
  } finally {
    console.warn = originalWarn;
  }

  assert.ok(warnings.some((line) => line.includes('unknown assistant')));
  assert.equal(await pathExists(path.join(vesselRoot, '.claude', 'agents', 'mystery.md')), false);
  assert.equal(await pathExists(path.join(vesselRoot, '.opencode', 'agents', 'mystery.md')), false);
});

test('dry run shows planned operations without filesystem changes', async () => {
  const tempDir = await createTempDir('fleet-muster-test-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const fleetCrew = makeFleetCrew(source);
  const messages = [];
  const originalLog = console.log;
  console.log = (...args) => {
    messages.push(args.join(' '));
  };

  try {
    await musterVessels(
      [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
      { fleetCrew, dryRun: true },
    );
  } finally {
    console.log = originalLog;
  }

  assert.ok(messages.some((line) => line.includes('[dry-run] symlink')));
  assert.equal(await pathExists(path.join(vesselRoot, '.claude', 'agents', 'coder.md')), false);
});

test('muster is idempotent on second run', async () => {
  const tempDir = await createTempDir('fleet-muster-test-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const fleetCrew = makeFleetCrew(source);
  const vessel = { name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') };

  const first = await musterVessels([vessel], { fleetCrew });
  const second = await musterVessels([vessel], { fleetCrew });

  assert.ok(first.created > 0);
  assert.equal(second.created, 0);
  assert.equal(second.updated, 0);
  assert.equal(second.removed, 0);
});

test('muster supports vessel and sub-fleet scoping', async () => {
  const tempDir = await createTempDir('fleet-muster-test-');
  const source = await setupCrewSources(tempDir);
  const alphaRoot = await setupVesselRepo(tempDir, 'alpha');
  const betaRoot = await setupVesselRepo(tempDir, 'beta');
  const fleetCrew = makeFleetCrew(source);
  const rootManifest = path.join(tempDir, '.fleet.yml');
  const platformManifest = path.join(tempDir, 'platform', 'fleet.yml');
  const manifestGraph = new Map([
    [rootManifest, [platformManifest]],
    [platformManifest, []],
  ]);

  await musterVessels(
    [
      { name: 'alpha', target: alphaRoot, source: rootManifest },
      { name: 'beta', target: betaRoot, source: platformManifest, sourceName: 'platform' },
    ],
    {
      fleetCrew,
      scope: 'platform',
      manifestGraph,
      rootManifestPath: rootManifest,
    },
  );

  assert.equal(await pathExists(path.join(alphaRoot, '.claude', 'agents', 'coder.md')), false);
  assert.equal(await pathExists(path.join(betaRoot, '.claude', 'agents', 'coder.md')), true);
});

test('muster supports single-vessel scope', async () => {
  const tempDir = await createTempDir('fleet-muster-test-');
  const source = await setupCrewSources(tempDir);
  const alphaRoot = await setupVesselRepo(tempDir, 'alpha');
  const betaRoot = await setupVesselRepo(tempDir, 'beta');
  const fleetCrew = makeFleetCrew(source);

  await musterVessels(
    [
      { name: 'alpha', target: alphaRoot, source: path.join(tempDir, '.fleet.yml') },
      { name: 'beta', target: betaRoot, source: path.join(tempDir, '.fleet.yml') },
    ],
    {
      fleetCrew,
      scope: 'alpha',
    },
  );

  assert.equal(await pathExists(path.join(alphaRoot, '.claude', 'agents', 'coder.md')), true);
  assert.equal(await pathExists(path.join(betaRoot, '.claude', 'agents', 'coder.md')), false);
});

test('muster skips missing vessels and continues', async () => {
  const tempDir = await createTempDir('fleet-muster-test-');
  const source = await setupCrewSources(tempDir);
  const presentRoot = await setupVesselRepo(tempDir, 'present');
  const missingRoot = path.join(tempDir, 'repos', 'missing');
  const fleetCrew = makeFleetCrew(source);

  const summary = await musterVessels(
    [
      { name: 'present', target: presentRoot, source: path.join(tempDir, '.fleet.yml') },
      { name: 'missing', target: missingRoot, source: path.join(tempDir, '.fleet.yml') },
    ],
    { fleetCrew },
  );

  assert.equal(await pathExists(path.join(presentRoot, '.claude', 'agents', 'coder.md')), true);
  assert.ok(summary.skipped > 0);
});
