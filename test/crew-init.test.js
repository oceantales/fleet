import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { mkdir, readFile, lstat, readlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crewInit } from '../src/commands/crew-init.js';
import { loadFleetConfig } from '../src/lib/config.js';
import { musterVessels } from '../src/commands/muster.js';
import { runGit } from '../src/lib/git.js';
import { cleanupTempPaths, createTempDir, pathExists } from './helpers/test-helpers.js';

const execFileAsync = promisify(execFile);
const CLI = fileURLToPath(new URL('../src/cli.js', import.meta.url));

afterEach(cleanupTempPaths);

async function writeManifest(rootDir, content) {
  const manifestPath = path.join(rootDir, '.fleet.yml');
  await writeFile(manifestPath, content, 'utf8');
  return manifestPath;
}

test('crew init scaffolds fleet-wide and per-vessel directories', async () => {
  const rootDir = await createTempDir('fleet-crew-init-test-');
  const manifestPath = await writeManifest(
    rootDir,
    [
      'vessels:',
      '  - name: api',
      '    remote: local',
      '    target: api',
      '  - name: web',
      '    remote: local',
      '    target: web',
      '',
    ].join('\n'),
  );

  await crewInit({
    manifestPath,
    vessels: [
      { name: 'api', remote: 'local', target: path.join(rootDir, 'api') },
      { name: 'web', remote: 'local', target: path.join(rootDir, 'web') },
    ],
  });

  const agentsRoot = path.join(rootDir, 'agents');
  assert.equal(await pathExists(path.join(agentsRoot, 'agents')), true);
  assert.equal(await pathExists(path.join(agentsRoot, 'commands')), true);
  assert.equal(await pathExists(path.join(agentsRoot, 'skills')), true);
  assert.equal(await pathExists(path.join(agentsRoot, 'apps', 'api', 'agents', '.gitkeep')), true);
  assert.equal(await pathExists(path.join(agentsRoot, 'apps', 'api', 'commands', '.gitkeep')), true);
  assert.equal(await pathExists(path.join(agentsRoot, 'apps', 'api', 'skills', '.gitkeep')), true);
  assert.equal(await pathExists(path.join(agentsRoot, 'apps', 'api', 'AGENTS.md')), true);
  assert.equal(await pathExists(path.join(agentsRoot, 'apps', 'web', 'agents', '.gitkeep')), true);
  assert.equal(await pathExists(path.join(agentsRoot, 'apps', 'web', 'commands', '.gitkeep')), true);
  assert.equal(await pathExists(path.join(agentsRoot, 'apps', 'web', 'skills', '.gitkeep')), true);
  assert.equal(await pathExists(path.join(agentsRoot, 'apps', 'web', 'AGENTS.md')), true);
});

test('crew init writes starter templates with expected content', async () => {
  const rootDir = await createTempDir('fleet-crew-init-test-');
  const manifestPath = await writeManifest(rootDir, 'vessels: []\n');

  await crewInit({ manifestPath, vessels: [] });

  const agentsRoot = path.join(rootDir, 'agents');
  const agentsMd = await readFile(path.join(agentsRoot, 'AGENTS.md'), 'utf8');
  const claudeMd = await readFile(path.join(agentsRoot, 'CLAUDE.md'), 'utf8');
  const agentTemplate = await readFile(path.join(agentsRoot, 'agents', 'example.md'), 'utf8');
  const opencodeTemplate = await readFile(path.join(agentsRoot, 'agents', 'example.opencode.md'), 'utf8');
  const commandTemplate = await readFile(path.join(agentsRoot, 'commands', 'example.md'), 'utf8');
  const skillTemplate = await readFile(path.join(agentsRoot, 'skills', 'example', 'SKILL.md'), 'utf8');

  assert.match(agentsMd, /# Agent Instructions/);
  assert.match(claudeMd, /# Claude Instructions/);
  assert.match(agentTemplate, /description: Example universal agent/);
  assert.match(opencodeTemplate, /description: Example OpenCode-specific agent/);
  assert.match(commandTemplate, /description: Example slash command/);
  assert.match(skillTemplate, /# Skill: example/);
  assert.equal(await pathExists(path.join(agentsRoot, 'skills', 'example', 'references', '.gitkeep')), true);
});

test('crew init scaffolds config/claude-settings.json and config/opencode.json', async () => {
  const rootDir = await createTempDir('fleet-crew-init-test-');
  const manifestPath = await writeManifest(rootDir, 'vessels: []\n');

  await crewInit({ manifestPath, vessels: [] });

  const agentsRoot = path.join(rootDir, 'agents');
  const claudeSettings = JSON.parse(await readFile(path.join(agentsRoot, 'config', 'claude-settings.json'), 'utf8'));
  const opencodeConfig = JSON.parse(await readFile(path.join(agentsRoot, 'config', 'opencode.json'), 'utf8'));

  assert.deepEqual(claudeSettings, { permissions: { allow: [], deny: [], ask: [] } });
  assert.equal(opencodeConfig.$schema, 'https://opencode.ai/config.json');
  assert.equal(opencodeConfig.share, 'disabled');
  assert.deepEqual(opencodeConfig.permission, { read: {}, edit: {}, bash: {} });
});

test('crew init wires cargo entries into fleet crew manifest', async () => {
  const rootDir = await createTempDir('fleet-crew-init-test-');
  const manifestPath = await writeManifest(rootDir, 'vessels: []\n');

  await crewInit({ manifestPath, vessels: [] });

  const config = await loadFleetConfig({ cwd: rootDir });
  assert.ok(config.crew.cargo.claude_settings, 'cargo.claude_settings should be set');
  assert.ok(config.crew.cargo.opencode, 'cargo.opencode should be set');
  assert.match(config.crew.cargo.claude_settings.source, /config\/claude-settings\.json$/);
  assert.equal(config.crew.cargo.claude_settings.target, '.claude/settings.local.json');
  assert.match(config.crew.cargo.opencode.source, /config\/opencode\.json$/);
  assert.equal(config.crew.cargo.opencode.target, 'opencode.json');
});

test('crew init with empty fleet creates no per-vessel app directories', async () => {
  const rootDir = await createTempDir('fleet-crew-init-test-');
  const manifestPath = await writeManifest(rootDir, 'vessels: []\n');

  await crewInit({ manifestPath, vessels: [] });

  const appsDir = path.join(rootDir, 'agents', 'apps');
  const entries = await readFile(path.join(rootDir, '.fleet.yml'), 'utf8');
  assert.equal(await pathExists(appsDir), true);
  assert.match(entries, /name: agents/);
  assert.equal(await pathExists(path.join(appsDir, 'api')), false);
});

test('crew init refuses to overwrite existing target directory', async () => {
  const rootDir = await createTempDir('fleet-crew-init-test-');
  const manifestPath = await writeManifest(rootDir, 'vessels: []\n');
  await mkdir(path.join(rootDir, 'agents'), { recursive: true });

  await assert.rejects(() => crewInit({ manifestPath, vessels: [] }), /already exists/);
});

test('crew init preserves existing crew values and warns on conflicts', async () => {
  const rootDir = await createTempDir('fleet-crew-init-test-');
  const manifestPath = await writeManifest(
    rootDir,
    [
      'crew:',
      '  assistants:',
      '    - claude',
      '  agents: custom/agents',
      '  commands: custom/commands',
      'vessels:',
      '  - name: api',
      '    remote: local',
      '    target: api',
      '    crew:',
      '      agents: api/agents',
      '      commands: api/commands',
      '',
    ].join('\n'),
  );

  const warnings = [];
  const previousWarn = console.warn;
  console.warn = (message) => {
    warnings.push(String(message));
  };

  try {
    await crewInit({
      manifestPath,
      vessels: [{ name: 'api', remote: 'local', target: path.join(rootDir, 'api') }],
    });
  } finally {
    console.warn = previousWarn;
  }

  assert.ok(warnings.some((line) => line.includes('manifest crew.agents already set')));
  assert.ok(warnings.some((line) => line.includes('manifest crew.commands already set')));
  assert.ok(warnings.some((line) => line.includes('vessel api crew.agents already set')));
  assert.ok(warnings.some((line) => line.includes('vessel api crew.commands already set')));

  const after = await loadFleetConfig({ cwd: rootDir });
  assert.equal(after.crew.agents[0].endsWith(path.join('custom', 'agents')), true);
  assert.equal(after.crew.commands[0].endsWith(path.join('custom', 'commands')), true);
  const apiVessel = after.vessels.find((vessel) => vessel.name === 'api');
  assert.deepEqual(apiVessel?.crew?.agents, [path.join(rootDir, 'api/agents')]);
  assert.deepEqual(apiVessel?.crew?.commands, [path.join(rootDir, 'api/commands')]);
});

test('crew init rejects duplicate vessel names in manifest', async () => {
  const rootDir = await createTempDir('fleet-crew-init-test-');
  const manifestPath = await writeManifest(
    rootDir,
    [
      'vessels:',
      '  - name: agents',
      '    remote: local',
      '    target: agents',
      '',
    ].join('\n'),
  );

  await assert.rejects(() => crewInit({ manifestPath, vessels: [] }), /already exists/);
  assert.equal(await pathExists(path.join(rootDir, 'agents')), false);
});

test('crew init supports custom name and target', async () => {
  const rootDir = await createTempDir('fleet-crew-init-test-');
  const manifestPath = await writeManifest(rootDir, 'vessels: []\n');
  const customTarget = path.join(rootDir, 'ops-agents-repo');

  const result = await crewInit({
    manifestPath,
    vessels: [],
    name: 'ops-agents',
    target: customTarget,
  });

  assert.equal(result.name, 'ops-agents');
  assert.equal(result.target, customTarget);
  assert.equal(await pathExists(path.join(customTarget, 'agents')), true);

  const manifestAfter = await readFile(manifestPath, 'utf8');
  assert.match(manifestAfter, /name: ops-agents/);
  assert.match(manifestAfter, /target: ops-agents-repo/);
});

test('crew init expands tilde in target paths', async () => {
  const rootDir = await createTempDir('fleet-crew-init-test-');
  const homeDir = path.join(rootDir, 'home');
  await mkdir(homeDir, { recursive: true });
  const manifestPath = await writeManifest(rootDir, 'vessels: []\n');

  const previousHome = process.env.HOME;
  process.env.HOME = homeDir;

  try {
    const result = await crewInit({
      manifestPath,
      vessels: [],
      target: '~/crew-agents',
    });
    assert.equal(result.target, path.join(homeDir, 'crew-agents'));
  } finally {
    if (previousHome === undefined) {
      delete process.env.HOME;
    } else {
      process.env.HOME = previousHome;
    }
  }
});

test('crew init initializes git repo with scaffold commit', async () => {
  const rootDir = await createTempDir('fleet-crew-init-test-');
  const manifestPath = await writeManifest(rootDir, 'vessels: []\n');

  await crewInit({ manifestPath, vessels: [] });

  const agentsRoot = path.join(rootDir, 'agents');
  assert.equal(await pathExists(path.join(agentsRoot, '.git')), true);
  const lastSubject = (await runGit(['log', '-1', '--pretty=%s'], { cwd: agentsRoot })).trim();
  assert.equal(lastSubject, 'feat: scaffold agents vessel (generated by fleet crew init)');
});

test('crew init updates manifest with vessel entry and crew wiring', async () => {
  const rootDir = await createTempDir('fleet-crew-init-test-');
  const manifestPath = await writeManifest(
    rootDir,
    [
      'vessels:',
      '  - name: api',
      '    remote: local',
      '    target: api',
      '',
    ].join('\n'),
  );

  await crewInit({
    manifestPath,
    vessels: [{ name: 'api', remote: 'local', target: path.join(rootDir, 'api') }],
  });

  const after = await loadFleetConfig({ cwd: rootDir });
  const agentsVessel = after.vessels.find((vessel) => vessel.name === 'agents');
  const apiVessel = after.vessels.find((vessel) => vessel.name === 'api');

  assert.ok(agentsVessel);
  assert.equal(agentsVessel.remote, 'local');
  assert.match(agentsVessel.target, /agents$/);
  assert.ok(after.crew);
  assert.ok(after.crew.agents[0].endsWith(path.join('agents', 'agents')));
  assert.ok(after.crew.commands[0].endsWith(path.join('agents', 'commands')));
  assert.ok(after.crew.skills[0].endsWith(path.join('agents', 'skills')));
  assert.deepEqual(apiVessel?.crew?.agents, [path.join(rootDir, 'agents/apps/api/agents')]);
  assert.deepEqual(apiVessel?.crew?.commands, [path.join(rootDir, 'agents/apps/api/commands')]);
  assert.deepEqual(apiVessel?.crew?.skills, [path.join(rootDir, 'agents/apps/api/skills')]);
  assert.equal(apiVessel?.crew?.agents_md, path.join(rootDir, 'agents/apps/api/AGENTS.md'));
});

test('fleet crew help lists subcommands', async () => {
  const { stdout } = await execFileAsync(process.execPath, [CLI, 'crew']);

  assert.match(stdout, /Manage coding assistant crew operations/);
  assert.match(stdout, /init/);
  assert.match(stdout, /muster/);
});

test('fleet crew muster and fleet muster alias both route to muster', async () => {
  const rootDir = await createTempDir('fleet-crew-init-test-');
  const vesselRoot = path.join(rootDir, 'api');
  await mkdir(vesselRoot, { recursive: true });
  await runGit(['init'], { cwd: vesselRoot });

  const crewRoot = path.join(rootDir, 'crew');
  await mkdir(path.join(crewRoot, 'agents'), { recursive: true });
  await mkdir(path.join(crewRoot, 'commands'), { recursive: true });
  await mkdir(path.join(crewRoot, 'skills', 'example'), { recursive: true });
  await writeFile(path.join(crewRoot, 'agents', 'helper.md'), '# helper\n', 'utf8');
  await writeFile(path.join(crewRoot, 'commands', 'example.md'), '# command\n', 'utf8');
  await writeFile(path.join(crewRoot, 'skills', 'example', 'SKILL.md'), '# skill\n', 'utf8');

  await writeManifest(
    rootDir,
    [
      'vessels:',
      '  - name: api',
      '    remote: local',
      '    target: api',
      'crew:',
      '  assistants:',
      '    - claude',
      '  agents: crew/agents/',
      '  commands: crew/commands/',
      '  skills: crew/skills/',
      '',
    ].join('\n'),
  );

  const first = await execFileAsync(process.execPath, [CLI, 'crew', 'muster', '--dry-run', '--no-color'], {
    cwd: rootDir,
  });
  const second = await execFileAsync(process.execPath, [CLI, 'muster', '--dry-run', '--no-color'], {
    cwd: rootDir,
  });

  assert.match(first.stdout, /\[muster\]/);
  assert.match(second.stdout, /\[muster\]/);
  assert.doesNotMatch(first.stdout, /\u001b\[/);
  assert.doesNotMatch(second.stdout, /\u001b\[/);
});

test('end-to-end init then muster distributes crew files to vessel', async () => {
  const rootDir = await createTempDir('fleet-crew-init-test-');
  const vesselRoot = path.join(rootDir, 'api');
  await mkdir(vesselRoot, { recursive: true });
  await runGit(['init'], { cwd: vesselRoot });

  const manifestPath = await writeManifest(
    rootDir,
    [
      'vessels:',
      '  - name: api',
      '    remote: local',
      '    target: api',
      '',
    ].join('\n'),
  );

  await crewInit({
    manifestPath,
    vessels: [{ name: 'api', remote: 'local', target: vesselRoot }],
  });

  const fleet = await loadFleetConfig({ cwd: rootDir });
  await musterVessels(fleet.vessels, {
    fleetCrew: fleet.crew,
    manifestGraph: fleet.manifestGraph,
    rootManifestPath: fleet.manifestPath,
  });

  const distributedAgent = path.join(vesselRoot, '.claude', 'agents', 'example.md');
  const distributedCommand = path.join(vesselRoot, '.claude', 'commands', 'example.md');
  const distributedAgentsMd = path.join(vesselRoot, 'AGENTS.md');

  assert.equal(await pathExists(distributedAgent), true);
  assert.equal(await pathExists(distributedCommand), true);
  assert.equal(await pathExists(distributedAgentsMd), true);

  const stat = await lstat(distributedAgentsMd);
  assert.equal(stat.isSymbolicLink(), true);
  const linkedPath = await readlink(distributedAgentsMd);
  assert.match(linkedPath, /agents\/apps\/api\/AGENTS\.md$/);
});
