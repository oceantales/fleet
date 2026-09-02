import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, readlink, symlink, unlink, writeFile, lstat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  cleanBrokenSymlinks,
  computeRelativePath,
  musterVessels,
} from '../src/commands/muster.js';
import { cleanupTempPaths, captureOutput, createTempDir, pathExists } from './helpers/test-helpers.js';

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
    crewRoot,
    agentsMd: path.join(crewRoot, 'apps', '{vessel}', 'AGENTS.md'),
    claudeMd: path.join(crewRoot, 'apps', '{vessel}', 'CLAUDE.md'),
  };
}

/**
 * Create the mandatory per-vessel instruction files inside a crew repo and
 * return their concrete paths.
 */
async function setupVesselCrewFiles(crewRoot, vesselName) {
  const vesselDir = path.join(crewRoot, 'apps', vesselName);
  await mkdir(vesselDir, { recursive: true });
  const agentsMd = path.join(vesselDir, 'AGENTS.md');
  const claudeMd = path.join(vesselDir, 'CLAUDE.md');
  await writeFile(agentsMd, `# agents for ${vesselName}\n`, 'utf8');
  await writeFile(claudeMd, `# claude for ${vesselName}\n`, 'utf8');
  return { agentsMd, claudeMd };
}

async function setupVesselRepo(rootDir, vesselName) {
  const vesselRoot = path.join(rootDir, 'repos', vesselName);
  await mkdir(path.join(vesselRoot, '.git', 'info'), { recursive: true });
  await writeFile(path.join(vesselRoot, '.git', 'info', 'exclude'), '', 'utf8');
  return vesselRoot;
}

async function setupCrewInitConventionalSources(rootDir, vesselName) {
  const crewRoot = path.join(rootDir, 'agents');
  const sharedAgentsDir = path.join(crewRoot, 'agents');
  const sharedCommandsDir = path.join(crewRoot, 'commands');
  const sharedSkillsDir = path.join(crewRoot, 'skills');
  const vesselAppRoot = path.join(crewRoot, 'apps', vesselName);
  const appAgentsDir = path.join(vesselAppRoot, 'agents');
  const appCommandsDir = path.join(vesselAppRoot, 'commands');
  const appSkillsDir = path.join(vesselAppRoot, 'skills');

  await mkdir(sharedAgentsDir, { recursive: true });
  await mkdir(sharedCommandsDir, { recursive: true });
  await mkdir(path.join(sharedSkillsDir, 'review'), { recursive: true });
  await mkdir(path.join(appSkillsDir, 'review'), { recursive: true });
  await mkdir(appAgentsDir, { recursive: true });
  await mkdir(appCommandsDir, { recursive: true });

  await writeFile(path.join(sharedAgentsDir, 'policy.md'), '# shared policy\n', 'utf8');
  await writeFile(path.join(sharedCommandsDir, 'check.md'), '# shared check\n', 'utf8');
  await writeFile(path.join(sharedSkillsDir, 'review', 'SKILL.md'), '# shared review\n', 'utf8');

  await writeFile(path.join(appAgentsDir, 'policy.md'), '# app policy\n', 'utf8');
  await writeFile(path.join(appCommandsDir, 'check.md'), '# app check\n', 'utf8');
  await writeFile(path.join(appSkillsDir, 'review', 'SKILL.md'), '# app review\n', 'utf8');
  await writeFile(path.join(vesselAppRoot, 'AGENTS.md'), '# app agents\n', 'utf8');

  await writeFile(path.join(crewRoot, 'AGENTS.md'), '# fleet agents\n', 'utf8');
  await writeFile(path.join(crewRoot, 'CLAUDE.md'), '# fleet claude\n', 'utf8');

  return {
    crewRoot,
    sharedAgentsDir,
    sharedCommandsDir,
    sharedSkillsDir,
    appAgentsDir,
    appCommandsDir,
    appSkillsDir,
    appAgentsMd: path.join(vesselAppRoot, 'AGENTS.md'),
    fleetAgentsMd: path.join(crewRoot, 'AGENTS.md'),
    fleetClaudeMd: path.join(crewRoot, 'CLAUDE.md'),
  };
}

/**
 * Set up a crew repo whose fleet-level agents_md is the vessel template
 * <crewRoot>/apps/{vessel}/AGENTS.md, so the crew root resolves to crewRoot and
 * rendering targets <crewRoot>/apps/<vessel>/AGENTS.md.
 */
async function setupCrewSourcesWithBlocks(rootDir) {
  const crewRoot = path.join(rootDir, 'crew');
  const agentsDir = path.join(crewRoot, 'agents');
  const commandsDir = path.join(crewRoot, 'commands');
  const skillsDir = path.join(crewRoot, 'skills');
  const configDir = path.join(crewRoot, 'config');

  await mkdir(agentsDir, { recursive: true });
  await mkdir(commandsDir, { recursive: true });
  await mkdir(path.join(skillsDir, 'review'), { recursive: true });
  await mkdir(configDir, { recursive: true });

  await writeFile(path.join(agentsDir, 'coder.md'), '# coder\n', 'utf8');
  await writeFile(path.join(commandsDir, 'check.md'), '# check\n', 'utf8');
  await writeFile(path.join(skillsDir, 'review', 'SKILL.md'), '# review\n', 'utf8');
  await writeFile(path.join(crewRoot, 'AGENTS.md'), '# org agents\n', 'utf8');
  await writeFile(path.join(configDir, 'security.md'), 'Security rules here.\n', 'utf8');

  return {
    agentsDir,
    commandsDir,
    skillsDir,
    crewRoot,
    agentsMd: path.join(crewRoot, 'apps', '{vessel}', 'AGENTS.md'),
    rootAgentsMd: path.join(crewRoot, 'AGENTS.md'),
    securityMd: path.join(configDir, 'security.md'),
  };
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
  const vesselFiles = await setupVesselCrewFiles(source.crewRoot, 'api');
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

  await assertSymlinkTarget(path.join(vesselRoot, 'AGENTS.md'), vesselFiles.agentsMd);
  await assertSymlinkTarget(path.join(vesselRoot, 'CLAUDE.md'), vesselFiles.claudeMd);
  await assertSymlinkTarget(path.join(vesselRoot, 'openspec'), source.cargoOpenSpec);
});

test('muster routes agent-specific commands only to their assistant', async () => {
  const tempDir = await createTempDir('fleet-muster-cmd-routing-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const fleetCrew = makeFleetCrew(source);

  // Add assistant-specific command files
  await writeFile(path.join(source.commandsDir, 'deploy.opencode.md'), '# deploy opencode\n', 'utf8');
  await writeFile(path.join(source.commandsDir, 'lint.claude.md'), '# lint claude\n', 'utf8');

  await musterVessels(
    [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
    { fleetCrew },
  );

  // Generic command still ships to both
  await assertSymlinkTarget(
    path.join(vesselRoot, '.claude', 'commands', 'check-style.md'),
    path.join(source.commandsDir, 'check-style.md'),
  );
  await assertSymlinkTarget(
    path.join(vesselRoot, '.opencode', 'commands', 'check-style.md'),
    path.join(source.commandsDir, 'check-style.md'),
  );

  // opencode-specific command ships only to opencode (suffix stripped)
  await assertSymlinkTarget(
    path.join(vesselRoot, '.opencode', 'commands', 'deploy.md'),
    path.join(source.commandsDir, 'deploy.opencode.md'),
  );
  assert.equal(
    await pathExists(path.join(vesselRoot, '.claude', 'commands', 'deploy.md')),
    false,
    'claude should not receive opencode-specific command',
  );

  // claude-specific command ships only to claude (suffix stripped)
  await assertSymlinkTarget(
    path.join(vesselRoot, '.claude', 'commands', 'lint.md'),
    path.join(source.commandsDir, 'lint.claude.md'),
  );
  assert.equal(
    await pathExists(path.join(vesselRoot, '.opencode', 'commands', 'lint.md')),
    false,
    'opencode should not receive claude-specific command',
  );
});

test('muster warns and skips unknown assistant suffixes on commands', async () => {
  const tempDir = await createTempDir('fleet-muster-cmd-unknown-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const fleetCrew = makeFleetCrew(source);

  await writeFile(path.join(source.commandsDir, 'task.unknown.md'), '# unknown task\n', 'utf8');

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
  assert.equal(await pathExists(path.join(vesselRoot, '.claude', 'commands', 'task.md')), false);
  assert.equal(await pathExists(path.join(vesselRoot, '.opencode', 'commands', 'task.md')), false);
});

test('muster applies crew-init vessel conventions when vessel crew is missing', async () => {
  const tempDir = await createTempDir('fleet-muster-convention-');
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const source = await setupCrewInitConventionalSources(tempDir, 'api');

  const fleetCrew = {
    assistants: ['claude'],
    agents: [source.sharedAgentsDir],
    commands: [source.sharedCommandsDir],
    skills: [source.sharedSkillsDir],
    agents_md: source.fleetAgentsMd,
    claude_md: source.fleetClaudeMd,
    cargo: {},
    logbooks: [],
  };

  await musterVessels(
    [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
    { fleetCrew, rootManifestPath: path.join(tempDir, '.fleet.yml') },
  );

  await assertSymlinkTarget(path.join(vesselRoot, '.claude', 'agents', 'policy.md'), path.join(source.appAgentsDir, 'policy.md'));
  await assertSymlinkTarget(path.join(vesselRoot, '.claude', 'commands', 'check.md'), path.join(source.appCommandsDir, 'check.md'));
  await assertSymlinkTarget(path.join(vesselRoot, '.claude', 'skills', 'review'), path.join(source.appSkillsDir, 'review'));
  await assertSymlinkTarget(path.join(vesselRoot, 'AGENTS.md'), source.appAgentsMd);
});

test('muster creates missing conventional vessel AGENTS.md when requested', async () => {
  const tempDir = await createTempDir('fleet-muster-fit-out-');
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const crewRoot = path.join(tempDir, 'agents');
  const appAgentsMd = path.join(crewRoot, 'apps', 'api', 'AGENTS.md');

  await mkdir(path.join(crewRoot, 'apps'), { recursive: true });

  // No agents_md at either level: the conventional crew root next to the
  // manifest supplies apps/<vessel>/AGENTS.md.
  const fleetCrew = {
    assistants: ['claude'],
    agents: [],
    commands: [],
    skills: [],
    agents_md: null,
    claude_md: null,
    cargo: {},
    logbooks: [],
  };

  await musterVessels(
    [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
    {
      fleetCrew,
      rootManifestPath: path.join(tempDir, '.fleet.yml'),
      fitOut: true,
    },
  );

  assert.equal(await pathExists(appAgentsMd), true, 'missing app AGENTS.md should be created');
  const content = await readFile(appAgentsMd, 'utf8');
  assert.ok(content.includes('# Agent Instructions for `api`'));
  assert.ok(content.includes('<!-- Add vessel-specific instructions here. -->'));
  await assertSymlinkTarget(path.join(vesselRoot, 'AGENTS.md'), appAgentsMd);
});

test('muster leaves missing conventional vessel AGENTS.md absent unless requested', async () => {
  const tempDir = await createTempDir('fleet-muster-fit-out-');
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const crewRoot = path.join(tempDir, 'agents');
  const appAgentsMd = path.join(crewRoot, 'apps', 'api', 'AGENTS.md');

  await mkdir(path.join(crewRoot, 'apps'), { recursive: true });

  // No agents_md at either level: the conventional crew root next to the
  // manifest supplies apps/<vessel>/AGENTS.md.
  const fleetCrew = {
    assistants: ['claude'],
    agents: [],
    commands: [],
    skills: [],
    agents_md: null,
    claude_md: null,
    cargo: {},
    logbooks: [],
  };

  const { warns } = await captureOutput(() =>
    musterVessels(
      [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
      { fleetCrew, rootManifestPath: path.join(tempDir, '.fleet.yml') },
    ),
  );

  assert.equal(await pathExists(appAgentsMd), false);
  assert.equal(await pathExists(path.join(vesselRoot, 'AGENTS.md')), false);
  assert.ok(warns.some((line) => line.includes('agents_md source missing')));
});

test('muster resolves every vessel from one fleet-level agents_md template', async () => {
  const tempDir = await createTempDir('fleet-muster-template-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const dogwatchRoot = await setupVesselRepo(tempDir, 'dogwatch');
  const coreFiles = await setupVesselCrewFiles(source.crewRoot, 'core');
  const dogwatchFiles = await setupVesselCrewFiles(source.crewRoot, 'dogwatch');

  // No vessel declares crew.agents_md; the fleet-level template covers both.
  const fleetCrew = makeFleetCrew(source);
  const manifestPath = path.join(tempDir, '.fleet.yml');

  const { warns } = await captureOutput(() =>
    musterVessels(
      [
        { name: 'core', target: coreRoot, source: manifestPath },
        { name: 'dogwatch', target: dogwatchRoot, source: manifestPath },
      ],
      { fleetCrew, rootManifestPath: manifestPath },
    ),
  );

  await assertSymlinkTarget(path.join(coreRoot, 'AGENTS.md'), coreFiles.agentsMd);
  await assertSymlinkTarget(path.join(dogwatchRoot, 'AGENTS.md'), dogwatchFiles.agentsMd);
  assert.ok(
    !warns.some((line) => line.includes('agents_md source missing')),
    'both vessels should resolve their own instruction file',
  );
});

test('muster warns that a fleet-level agents_md without {vessel} is obsolete', async () => {
  const tempDir = await createTempDir('fleet-muster-obsolete-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const sharedAgentsMd = path.join(source.crewRoot, 'AGENTS.md');

  const fleetCrew = {
    ...makeFleetCrew(source),
    agents_md: sharedAgentsMd,
    claude_md: null,
  };

  const { warns } = await captureOutput(() =>
    musterVessels(
      [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
      { fleetCrew },
    ),
  );

  assert.ok(
    warns.some((line) => line.includes('names one shared file and is ignored')),
    'should report the non-templated fleet-level agents_md',
  );
  assert.equal(
    await pathExists(path.join(vesselRoot, 'AGENTS.md')),
    false,
    'the shared file must not be distributed to the vessel root',
  );
});

test('muster fills missing vessel crew keys with crew-init vessel conventions', async () => {
  const tempDir = await createTempDir('fleet-muster-convention-');
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const source = await setupCrewInitConventionalSources(tempDir, 'api');

  const vesselSpecificAgentsDir = path.join(tempDir, 'custom-agent-overrides');
  await mkdir(vesselSpecificAgentsDir, { recursive: true });
  await writeFile(path.join(vesselSpecificAgentsDir, 'policy.md'), '# override policy\n', 'utf8');

  const fleetCrew = {
    assistants: ['claude'],
    agents: [source.sharedAgentsDir],
    commands: [source.sharedCommandsDir],
    skills: [source.sharedSkillsDir],
    agents_md: source.fleetAgentsMd,
    claude_md: source.fleetClaudeMd,
    cargo: {},
    logbooks: [],
  };

  await musterVessels(
    [
      {
        name: 'api',
        target: vesselRoot,
        source: path.join(tempDir, '.fleet.yml'),
        crew: {
          agents: [vesselSpecificAgentsDir],
        },
      },
    ],
    { fleetCrew, rootManifestPath: path.join(tempDir, '.fleet.yml') },
  );

  await assertSymlinkTarget(path.join(vesselRoot, '.claude', 'agents', 'policy.md'), path.join(vesselSpecificAgentsDir, 'policy.md'));
  await assertSymlinkTarget(path.join(vesselRoot, '.claude', 'commands', 'check.md'), path.join(source.appCommandsDir, 'check.md'));
  await assertSymlinkTarget(path.join(vesselRoot, '.claude', 'skills', 'review'), path.join(source.appSkillsDir, 'review'));
  await assertSymlinkTarget(path.join(vesselRoot, 'AGENTS.md'), source.appAgentsMd);
});

test('muster distributes fleet-level-only skills even when vessel-level skills dir exists', async () => {
  // Regression: mergeSkillsByDirectoryName used path.basename() as the dedup key, so
  // apps/agents/skills/ and apps/agents/apps/api/skills/ both resolved to "skills" and
  // the vessel entry silently dropped the entire fleet-level source directory.  Skills
  // that only exist in the fleet-level dir (like a newly-added "clog" skill) were never
  // symlinked.
  const tempDir = await createTempDir('fleet-muster-fleet-only-skill-');
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const source = await setupCrewInitConventionalSources(tempDir, 'api');

  // Add a fleet-level-only skill ("clog") that is NOT present in the vessel app skills dir.
  await mkdir(path.join(source.sharedSkillsDir, 'clog'), { recursive: true });
  await writeFile(path.join(source.sharedSkillsDir, 'clog', 'SKILL.md'), '# clog skill\n', 'utf8');

  const fleetCrew = {
    assistants: ['claude'],
    agents: [source.sharedAgentsDir],
    commands: [source.sharedCommandsDir],
    skills: [source.sharedSkillsDir],
    agents_md: source.fleetAgentsMd,
    claude_md: source.fleetClaudeMd,
    cargo: {},
    logbooks: [],
  };

  await musterVessels(
    [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
    { fleetCrew, rootManifestPath: path.join(tempDir, '.fleet.yml') },
  );

  // Vessel-level "review" skill still wins (vessel takes precedence over fleet).
  await assertSymlinkTarget(path.join(vesselRoot, '.claude', 'skills', 'review'), path.join(source.appSkillsDir, 'review'));
  // Fleet-level-only "clog" skill must also be distributed.
  await assertSymlinkTarget(path.join(vesselRoot, '.claude', 'skills', 'clog'), path.join(source.sharedSkillsDir, 'clog'));
});

test('muster distributes symlinked skills as directories', async () => {
  // Regression: readdir withFileTypes returns isDirectory=false for symlinks,
  // so symlinked vendor skills were silently skipped.
  const tempDir = await createTempDir('fleet-muster-symlink-skill-');
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const crewRoot = path.join(tempDir, 'agents');
  const appSkillsDir = path.join(crewRoot, 'apps', 'api', 'skills');

  await mkdir(appSkillsDir, { recursive: true });
  await writeFile(path.join(crewRoot, 'AGENTS.md'), '# fleet agents\n', 'utf8');

  // Create a real vendor skill directory outside the app skills dir
  const vendorDir = path.join(tempDir, 'vendor', 'lyric-refiner');
  await mkdir(vendorDir, { recursive: true });
  await writeFile(path.join(vendorDir, 'SKILL.md'), '# lyric refiner\n', 'utf8');

  // Symlink the vendor skill into the app skills dir
  await symlink(path.relative(appSkillsDir, vendorDir), path.join(appSkillsDir, 'lyric-refiner'));

  const fleetCrew = {
    assistants: ['claude'],
    agents: [],
    commands: [],
    skills: [],
    agents_md: path.join(crewRoot, 'AGENTS.md'),
    claude_md: null,
    cargo: {},
    logbooks: [],
  };

  await musterVessels(
    [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
    { fleetCrew, rootManifestPath: path.join(tempDir, '.fleet.yml') },
  );

  await assertSymlinkTarget(
    path.join(vesselRoot, '.claude', 'skills', 'lyric-refiner'),
    path.join(appSkillsDir, 'lyric-refiner'),
  );
});

test('git exclude adds entries once without duplicates', async () => {
  const tempDir = await createTempDir('fleet-muster-test-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  await setupVesselCrewFiles(source.crewRoot, 'api');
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

test('crew.excludes entries are added to .git/info/exclude on muster', async () => {
  const tempDir = await createTempDir('fleet-muster-test-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const fleetCrew = {
    ...makeFleetCrew(source),
    excludes: ['.opencode/package-lock.json', 'tmp/generated.log'],
  };
  const vessel = { name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') };

  await musterVessels([vessel], { fleetCrew });

  const exclude = await readFile(path.join(vesselRoot, '.git', 'info', 'exclude'), 'utf8');
  const entries = exclude
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  assert.ok(entries.includes('.opencode/package-lock.json'), 'fleet exclude entry must appear');
  assert.ok(entries.includes('tmp/generated.log'), 'second fleet exclude entry must appear');

  // Running muster a second time must not duplicate the entries.
  await musterVessels([vessel], { fleetCrew });
  const exclude2 = await readFile(path.join(vesselRoot, '.git', 'info', 'exclude'), 'utf8');
  const entries2 = exclude2
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const unique = new Set(entries2);
  assert.equal(entries2.length, unique.size, 'entries must not be duplicated on repeated muster');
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

test('muster cleans broken symlinks in removed-assistant directories', async () => {
  const tempDir = await createTempDir('fleet-muster-test-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  // Simulate a previously mustered assistant that is no longer configured.
  // Create a broken symlink in .codex/agents/ (codex is NOT in the test assistants).
  const codexAgentsDir = path.join(vesselRoot, '.codex', 'agents');
  await mkdir(codexAgentsDir, { recursive: true });
  const stalePath = path.join(codexAgentsDir, 'old-agent.md');
  await symlink(path.join(tempDir, 'gone-source.md'), stalePath);

  const fleetCrew = makeFleetCrew(source); // assistants: ['claude', 'opencode']
  const summary = await musterVessels(
    [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
    { fleetCrew },
  );

  assert.equal(await pathExists(stalePath), false, 'broken symlink in removed assistant dir should be cleaned');
  assert.ok(summary.removed > 0, 'summary should count the removed broken symlink');
});

test('muster cleans broken symlinks in cargo target parent directories', async () => {
  const tempDir = await createTempDir('fleet-muster-test-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  // Create a broken symlink in a subdirectory that matches a cargo target path.
  const subDir = path.join(vesselRoot, 'config');
  await mkdir(subDir, { recursive: true });
  const staleCargo = path.join(subDir, 'old-settings.json');
  await symlink(path.join(tempDir, 'vanished.json'), staleCargo);

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      ...makeFleetCrew(source).cargo,
      extra: { source: path.join(source.agentsDir, 'coder.md'), target: 'config/extra.json' },
    },
  };

  const summary = await musterVessels(
    [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
    { fleetCrew },
  );

  assert.equal(await pathExists(staleCargo), false, 'broken symlink in cargo target dir should be cleaned');
  assert.ok(summary.removed > 0, 'summary should count the removed broken symlink');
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
      {
        name: 'beta',
        target: betaRoot,
        source: platformManifest,
        sourceName: 'platform',
        shadow: true,
      },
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

test('muster injects vessel permissions into opencode and claude cargo configs', async () => {
  const tempDir = await createTempDir('fleet-muster-permissions-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const dogwatchRoot = await setupVesselRepo(tempDir, 'dogwatch');
  const ciRoot = await setupVesselRepo(tempDir, 'ci');
  const configDir = path.join(tempDir, 'crew', 'config');
  const opencodeConfigPath = path.join(configDir, 'opencode.json');
  const claudeConfigPath = path.join(configDir, 'claude-settings.json');

  await mkdir(configDir, { recursive: true });
  await writeFile(
    opencodeConfigPath,
    JSON.stringify(
      {
        permission: {
          external_directory: { '*': 'deny' },
          edit: { '*': 'allow' },
        },
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );
  await writeFile(
    claudeConfigPath,
    JSON.stringify({ permissions: { allow: ['Read(./**)'], deny: [], ask: [] } }, null, 2) + '\n',
    'utf8',
  );

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: opencodeConfigPath, target: 'opencode.json' },
      claude_settings: { source: claudeConfigPath, target: '.claude/settings.local.json' },
    },
    coupled: [['core', 'dogwatch']],
  };

  const summary = await musterVessels(
    [
      { name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') },
      { name: 'dogwatch', target: dogwatchRoot, source: path.join(tempDir, '.fleet.yml') },
      { name: 'ci', target: ciRoot, source: path.join(tempDir, '.fleet.yml') },
    ],
    { fleetCrew },
  );

  const opencode = JSON.parse(await readFile(opencodeConfigPath, 'utf8'));
  const claude = JSON.parse(await readFile(claudeConfigPath, 'utf8'));

  assert.equal(opencode.permission.external_directory['*'], 'deny');
  assert.equal(opencode.permission.external_directory['../core/**'], 'allow');
  assert.equal(opencode.permission.external_directory['../dogwatch/**'], 'allow');
  assert.equal(opencode.permission.external_directory['../ci/**'], 'allow');
  assert.equal(opencode.permission.external_directory[`${coreRoot}/**`], 'allow');
  assert.equal(opencode.permission.external_directory[`${dogwatchRoot}/**`], 'allow');
  assert.equal(opencode.permission.external_directory[`${ciRoot}/**`], 'allow');
  assert.equal(opencode.permission.edit['*'], 'allow');
  assert.equal(opencode.permission.edit['../ci/**'], 'deny');
  assert.equal(opencode.permission.edit[`${ciRoot}/**`], 'deny');
  // In the aggregated view, core and dogwatch also appear as deny because ci
  // (which is not coupled with them) contributes deny entries for them.
  // The per-vessel configs (generated by computeVesselPermissionsForVessel)
  // are the authoritative source — this shared cargo file is inherently lossy.
  assert.equal(opencode.permission.edit['../core/**'], 'deny');
  assert.equal(opencode.permission.edit[`${coreRoot}/**`], 'deny');

  assert.ok(claude.permissions.allow.includes('Read(../core/**)'));
  assert.ok(claude.permissions.allow.includes('Edit(../dogwatch/**)'));
  assert.ok(claude.permissions.deny.includes('Edit(../ci/**)'));
  assert.ok(claude.permissions.deny.includes('Write(../ci/**)'));
  assert.ok(summary.topology_permissions_injected > 0);
});

test('muster dry-run logs planned permission changes without modifying cargo configs', async () => {
  const tempDir = await createTempDir('fleet-muster-permissions-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const dogwatchRoot = await setupVesselRepo(tempDir, 'dogwatch');
  const configDir = path.join(tempDir, 'crew', 'config');
  const opencodeConfigPath = path.join(configDir, 'opencode.json');
  const claudeConfigPath = path.join(configDir, 'claude-settings.json');

  await mkdir(configDir, { recursive: true });
  const originalOpenCode = JSON.stringify({ permission: { external_directory: {}, edit: {} } }, null, 2) + '\n';
  const originalClaude = JSON.stringify({ permissions: { allow: [], deny: [], ask: [] } }, null, 2) + '\n';
  await writeFile(opencodeConfigPath, originalOpenCode, 'utf8');
  await writeFile(claudeConfigPath, originalClaude, 'utf8');

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: opencodeConfigPath, target: 'opencode.json' },
      claude_settings: { source: claudeConfigPath, target: '.claude/settings.local.json' },
    },
  };

  const { logs } = await captureOutput(() =>
    musterVessels(
      [
        { name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') },
        { name: 'dogwatch', target: dogwatchRoot, source: path.join(tempDir, '.fleet.yml') },
      ],
      { fleetCrew, dryRun: true },
    ),
  );

  assert.ok(logs.some((line) => line.includes('[dry-run] permissions opencode')));
  assert.equal(await readFile(opencodeConfigPath, 'utf8'), originalOpenCode);
  assert.equal(await readFile(claudeConfigPath, 'utf8'), originalClaude);
});

test('muster warns and skips permission injection for missing cargo sources', async () => {
  const tempDir = await createTempDir('fleet-muster-permissions-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const dogwatchRoot = await setupVesselRepo(tempDir, 'dogwatch');

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: path.join(tempDir, 'crew', 'config', 'missing-opencode.json'), target: 'opencode.json' },
      claude_settings: { source: path.join(tempDir, 'crew', 'config', 'missing-claude.json'), target: '.claude/settings.local.json' },
    },
  };

  const { warns } = await captureOutput(() =>
    musterVessels(
      [
        { name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') },
        { name: 'dogwatch', target: dogwatchRoot, source: path.join(tempDir, '.fleet.yml') },
      ],
      { fleetCrew },
    ),
  );

  assert.ok(warns.some((line) => line.includes('cargo source missing')));
});

test('muster warns and skips when cargo source is outside fleet root', async () => {
  const tempDir = await createTempDir('fleet-muster-permissions-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const dogwatchRoot = await setupVesselRepo(tempDir, 'dogwatch');

  // Cargo source placed outside the fleet root (tempDir) to simulate path traversal
  const outsideDir = path.join(tempDir, '..', 'outside-cargo');
  await mkdir(outsideDir, { recursive: true });
  const outsidePath = path.join(outsideDir, 'opencode.json');
  await writeFile(outsidePath, JSON.stringify({ permission: {} }, null, 2) + '\n', 'utf8');

  const manifestPath = path.join(tempDir, '.fleet.yml');
  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: outsidePath, target: 'opencode.json' },
    },
  };

  const { warns } = await captureOutput(() =>
    musterVessels(
      [
        { name: 'core', target: coreRoot, source: manifestPath },
        { name: 'dogwatch', target: dogwatchRoot, source: manifestPath },
      ],
      { fleetCrew, rootManifestPath: manifestPath },
    ),
  );

  assert.ok(warns.some((line) => line.includes('outside fleet root')));
  // Cargo file must not be modified
  const contents = JSON.parse(await readFile(outsidePath, 'utf8'));
  assert.deepEqual(contents, { permission: {} });
});

test('muster warns and excludes outlier vessels from permission injection', async () => {
  const tempDir = await createTempDir('fleet-muster-permissions-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const dogwatchRoot = await setupVesselRepo(tempDir, 'dogwatch');
  const configDir = path.join(tempDir, 'crew', 'config');
  const opencodeConfigPath = path.join(configDir, 'opencode.json');
  const claudeConfigPath = path.join(configDir, 'claude-settings.json');

  await mkdir(configDir, { recursive: true });
  await writeFile(opencodeConfigPath, JSON.stringify({ permission: { external_directory: {}, edit: {} } }, null, 2) + '\n', 'utf8');
  await writeFile(claudeConfigPath, JSON.stringify({ permissions: { allow: [], deny: [], ask: [] } }, null, 2) + '\n', 'utf8');

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: opencodeConfigPath, target: 'opencode.json' },
      claude_settings: { source: claudeConfigPath, target: '.claude/settings.local.json' },
    },
  };

  const outlierTarget = path.join(tempDir, '..', 'outside-fleet-vessel');
  await mkdir(path.join(outlierTarget, '.git', 'info'), { recursive: true });
  await writeFile(path.join(outlierTarget, '.git', 'info', 'exclude'), '', 'utf8');

  const { warns } = await captureOutput(() =>
    musterVessels(
      [
        { name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') },
        { name: 'dogwatch', target: dogwatchRoot, source: path.join(tempDir, '.fleet.yml') },
        { name: 'passwords', target: outlierTarget, source: path.join(tempDir, '.fleet.yml') },
      ],
      { fleetCrew },
    ),
  );

  const opencode = JSON.parse(await readFile(opencodeConfigPath, 'utf8'));
  assert.ok(warns.some((line) => line.includes('outside fleet root')));
  // In-tree vessels appear in the permission map
  assert.equal(opencode.permission.external_directory['../dogwatch/**'], 'allow');
  assert.equal(opencode.permission.external_directory[`${dogwatchRoot}/**`], 'allow');
  // Outlier vessel path does not appear in external_directory
  assert.ok(!('../../outside-fleet-vessel/**' in opencode.permission.external_directory));
  assert.equal(await pathExists(path.join(outlierTarget, '.claude', 'agents', 'coder.md')), true);
});

test('muster with no vessels keeps permission summary at zero', async () => {
  const tempDir = await createTempDir('fleet-muster-permissions-');
  const source = await setupCrewSources(tempDir);
  const configDir = path.join(tempDir, 'crew', 'config');
  const opencodeConfigPath = path.join(configDir, 'opencode.json');
  const claudeConfigPath = path.join(configDir, 'claude-settings.json');

  await mkdir(configDir, { recursive: true });
  await writeFile(opencodeConfigPath, JSON.stringify({ permission: { external_directory: {}, edit: {} } }, null, 2) + '\n', 'utf8');
  await writeFile(claudeConfigPath, JSON.stringify({ permissions: { allow: [], deny: [], ask: [] } }, null, 2) + '\n', 'utf8');

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: opencodeConfigPath, target: 'opencode.json' },
      claude_settings: { source: claudeConfigPath, target: '.claude/settings.local.json' },
    },
  };

  const summary = await musterVessels([], { fleetCrew });
  assert.equal(summary.topology_permissions_injected, 0);
});

test('muster respects vessel-level coupled pairs for permission injection', async () => {
  // Verifies that crew.coupled defined at the vessel level (not fleetCrew.coupled)
  // is aggregated correctly and produces write-allow permissions for the coupled pair.
  const tempDir = await createTempDir('fleet-muster-permissions-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const dogwatchRoot = await setupVesselRepo(tempDir, 'dogwatch');
  const configDir = path.join(tempDir, 'crew', 'config');
  const opencodeConfigPath = path.join(configDir, 'opencode.json');
  const claudeConfigPath = path.join(configDir, 'claude-settings.json');

  await mkdir(configDir, { recursive: true });
  await writeFile(opencodeConfigPath, JSON.stringify({ permission: { external_directory: {}, edit: {} } }, null, 2) + '\n', 'utf8');
  await writeFile(claudeConfigPath, JSON.stringify({ permissions: { allow: [], deny: [], ask: [] } }, null, 2) + '\n', 'utf8');

  // Fleet-level crew has NO coupled pairs
  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: opencodeConfigPath, target: 'opencode.json' },
      claude_settings: { source: claudeConfigPath, target: '.claude/settings.local.json' },
    },
    coupled: [],
  };

  // core vessel carries vessel-level coupled: [[core, dogwatch]]
  const vessels = [
    {
      name: 'core',
      target: coreRoot,
      source: path.join(tempDir, '.fleet.yml'),
      fleetCrew,
      crew: { coupled: [['core', 'dogwatch']] },
    },
    {
      name: 'dogwatch',
      target: dogwatchRoot,
      source: path.join(tempDir, '.fleet.yml'),
      fleetCrew,
      crew: null,
    },
  ];

  await musterVessels(vessels, { fleetCrew });

  const opencode = JSON.parse(await readFile(opencodeConfigPath, 'utf8'));
  const claude = JSON.parse(await readFile(claudeConfigPath, 'utf8'));

  // Both vessels are in-tree and coupled: neither should have an edit deny entry
  assert.equal(opencode.permission.edit['../core/**'], undefined);
  assert.equal(opencode.permission.edit['../dogwatch/**'], undefined);
  assert.equal(opencode.permission.edit[`${coreRoot}/**`], undefined);
  assert.equal(opencode.permission.edit[`${dogwatchRoot}/**`], undefined);
  // Write capabilities should be allowed for both in Claude config
  assert.ok(claude.permissions.allow.includes('Edit(../core/**)'));
  assert.ok(claude.permissions.allow.includes('Edit(../dogwatch/**)'));
});

test('muster composes per-vessel assistant configs from config/agents.json', async () => {
  const tempDir = await createTempDir('fleet-muster-compose-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const dogwatchRoot = await setupVesselRepo(tempDir, 'dogwatch');
  const configDir = path.join(tempDir, 'crew', 'config');

  await mkdir(configDir, { recursive: true });
  await writeFile(
    path.join(configDir, 'agents.json'),
    JSON.stringify(
      {
        read: { '*': 'allow', '/tmp/**': 'deny', '*.env': 'deny' },
        edit: { '*': 'allow', '/tmp/**': 'deny', '*.env': 'deny' },
        bash: { '*': 'ask', 'git status*': 'allow', 'curl*': 'ask' },
        webfetch: 'allow',
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );

  const coreAddonDir = path.join(tempDir, 'crew', 'apps', 'core', 'config');
  await mkdir(coreAddonDir, { recursive: true });
  await writeFile(
    path.join(coreAddonDir, 'agents.json'),
    JSON.stringify({ bash: { 'curl*': 'allow' } }, null, 2) + '\n',
    'utf8',
  );

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: path.join(configDir, 'opencode.json'), target: 'opencode.json' },
      claude_settings: {
        source: path.join(configDir, 'claude-settings.json'),
        target: '.claude/settings.local.json',
      },
    },
  };

  await musterVessels(
    [
      { name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') },
      { name: 'dogwatch', target: dogwatchRoot, source: path.join(tempDir, '.fleet.yml') },
    ],
    { fleetCrew },
  );

  const coreOpenCodePath = path.join(tempDir, 'crew', 'apps', 'core', 'config', 'opencode.json');
  const coreClaudePath = path.join(tempDir, 'crew', 'apps', 'core', 'config', 'claude-settings.json');
  const dogwatchOpenCodePath = path.join(tempDir, 'crew', 'apps', 'dogwatch', 'config', 'opencode.json');

  const dogwatchClaudePath = path.join(tempDir, 'crew', 'apps', 'dogwatch', 'config', 'claude-settings.json');

  const coreOpenCode = JSON.parse(await readFile(coreOpenCodePath, 'utf8'));
  const coreClaude = JSON.parse(await readFile(coreClaudePath, 'utf8'));
  const dogwatchOpenCode = JSON.parse(await readFile(dogwatchOpenCodePath, 'utf8'));
  const dogwatchClaude = JSON.parse(await readFile(dogwatchClaudePath, 'utf8'));

  assert.equal(coreOpenCode.permission.bash['curl*'], 'allow');
  assert.equal(dogwatchOpenCode.permission.bash['curl*'], 'ask');
  assert.equal(coreOpenCode.permission.external_directory['../dogwatch/**'], 'allow');
  assert.equal(coreOpenCode.permission.external_directory[`${dogwatchRoot}/**`], 'allow');
  assert.equal(coreOpenCode.permission.external_directory['../core/**'], undefined);
  assert.ok(coreClaude.permissions.allow.includes('Bash(curl:*)'));
  assert.ok(coreClaude.permissions.deny.includes('Read(//tmp/**)'));
  assert.ok(coreClaude.permissions.deny.includes('Edit(//tmp/**)'));
  assert.equal(coreClaude.permissions.deny.some((entry) => entry.includes('(./tmp/**)')), false);

  // Verify that the non-coupled vessel (dogwatch) has deny entries for core's paths,
  // confirming topology is applied correctly through the composition path.
  assert.ok(
    dogwatchClaude.permissions.deny.includes('Edit(../core/**)'),
    'dogwatch Claude config should deny Edit(../core/**)',
  );
  assert.ok(
    dogwatchClaude.permissions.deny.includes('Write(../core/**)'),
    'dogwatch Claude config should deny Write(../core/**)',
  );

  await assertSymlinkTarget(path.join(coreRoot, 'opencode.json'), coreOpenCodePath);
  await assertSymlinkTarget(path.join(coreRoot, '.claude', 'settings.local.json'), coreClaudePath);
  await assertSymlinkTarget(
    path.join(dogwatchRoot, 'opencode.json'),
    path.join(tempDir, 'crew', 'apps', 'dogwatch', 'config', 'opencode.json'),
  );
});

test('muster per-app explicit edit allow suppresses topology deny for that sibling', async () => {
  // When a per-app agents.json (addon) explicitly allows edit for a sibling
  // path, the topology deny for that same path should be suppressed — letting
  // vessels opt into write access without a coupled declaration.
  const tempDir = await createTempDir('fleet-muster-override-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const agentsRoot = await setupVesselRepo(tempDir, 'agents');
  const lanyardRoot = await setupVesselRepo(tempDir, 'lanyard');
  const configDir = path.join(tempDir, 'crew', 'config');

  await mkdir(configDir, { recursive: true });
  await writeFile(
    path.join(configDir, 'agents.json'),
    JSON.stringify(
      {
        read: { '*': 'allow' },
        edit: { '*': 'allow' },
        bash: { 'git status*': 'allow' },
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );

  // lanyard's per-app addon: explicitly allow editing ../agents/**
  const lanyardAddonDir = path.join(tempDir, 'crew', 'apps', 'lanyard', 'config');
  await mkdir(lanyardAddonDir, { recursive: true });
  await writeFile(
    path.join(lanyardAddonDir, 'agents.json'),
    JSON.stringify({ edit: { '../agents/**': 'allow' } }, null, 2) + '\n',
    'utf8',
  );

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: path.join(configDir, 'opencode.json'), target: 'opencode.json' },
      claude_settings: { source: path.join(configDir, 'claude-settings.json'), target: '.claude/settings.local.json' },
    },
    // No coupled declaration — lanyard is NOT coupled with agents
    coupled: [],
  };

  await musterVessels(
    [
      { name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') },
      { name: 'agents', target: agentsRoot, source: path.join(tempDir, '.fleet.yml') },
      { name: 'lanyard', target: lanyardRoot, source: path.join(tempDir, '.fleet.yml') },
    ],
    { fleetCrew },
  );

  const lanyardOpenCode = JSON.parse(
    await readFile(path.join(tempDir, 'crew', 'apps', 'lanyard', 'config', 'opencode.json'), 'utf8'),
  );
  const lanyardClaude = JSON.parse(
    await readFile(path.join(tempDir, 'crew', 'apps', 'lanyard', 'config', 'claude-settings.json'), 'utf8'),
  );

  // lanyard should NOT have a deny for ../agents/** (per-app allow overrides topology)
  assert.equal(
    lanyardOpenCode.permission.edit['../agents/**'],
    'allow',
    'lanyard should have explicit allow for ../agents/** from per-app agents.json',
  );
  assert.equal(
    lanyardOpenCode.permission.edit[`${agentsRoot}/**`],
    undefined,
    'absolute agents path should not be denied either',
  );

  // lanyard should still deny core (no per-app override for core)
  assert.equal(lanyardOpenCode.permission.edit['../core/**'], 'deny');
  assert.equal(lanyardOpenCode.permission.edit[`${coreRoot}/**`], 'deny');

  // Claude: agents deny entries should be suppressed
  assert.ok(
    !lanyardClaude.permissions.deny.includes('Edit(../agents/**)'),
    'lanyard Claude config should NOT deny Edit(../agents/**)',
  );
  assert.ok(
    !lanyardClaude.permissions.deny.includes('Write(../agents/**)'),
    'lanyard Claude config should NOT deny Write(../agents/**)',
  );
  assert.ok(
    !lanyardClaude.permissions.deny.includes('MultiEdit(../agents/**)'),
    'lanyard Claude config should NOT deny MultiEdit(../agents/**)',
  );

  // Claude: core deny entries should remain
  assert.ok(
    lanyardClaude.permissions.deny.includes('Edit(../core/**)'),
    'lanyard Claude config should still deny Edit(../core/**)',
  );

  // core should still have topology denies for agents and lanyard (no per-app override)
  const coreOpenCode = JSON.parse(
    await readFile(path.join(tempDir, 'crew', 'apps', 'core', 'config', 'opencode.json'), 'utf8'),
  );
  assert.equal(coreOpenCode.permission.edit['../agents/**'], 'deny');
  assert.equal(coreOpenCode.permission.edit['../lanyard/**'], 'deny');
});

test('muster compiles crew-relative writable paths without opening the rest of crew', async () => {
  const tempDir = await createTempDir('fleet-muster-writable-');
  const crewRoot = path.join(tempDir, 'quarterdeck');
  const kiRoot = path.join(tempDir, 'grapnel');
  const coreRoot = path.join(tempDir, 'core');
  const manifestPath = path.join(tempDir, '.fleet.yml');

  for (const repoRoot of [crewRoot, kiRoot, coreRoot]) {
    await mkdir(path.join(repoRoot, '.git', 'info'), { recursive: true });
    await writeFile(path.join(repoRoot, '.git', 'info', 'exclude'), '', 'utf8');
  }
  await mkdir(path.join(crewRoot, 'config'), { recursive: true });
  await mkdir(path.join(crewRoot, 'skills', 'openspec'), { recursive: true });
  await mkdir(path.join(crewRoot, 'openspec', 'changes', 'add-team-report-skill'), { recursive: true });
  await mkdir(path.join(crewRoot, 'openspec', 'private'), { recursive: true });
  await mkdir(path.join(crewRoot, 'apps', 'grapnel', 'skills', 'team-report'), { recursive: true });
  await mkdir(path.join(crewRoot, 'apps', 'grapnel', 'config'), { recursive: true });
  await mkdir(path.join(crewRoot, 'apps', 'core', 'skills', 'slot'), { recursive: true });
  await writeFile(path.join(crewRoot, 'AGENTS.md'), '# crew\n', 'utf8');
  await writeFile(path.join(crewRoot, 'apps', 'grapnel', 'AGENTS.md'), '# grapnel\n', 'utf8');
  await writeFile(path.join(crewRoot, 'skills', 'openspec', 'SKILL.md'), '# shared\n', 'utf8');
  await writeFile(path.join(crewRoot, 'apps', 'grapnel', 'skills', 'team-report', 'SKILL.md'), '# app\n', 'utf8');
  await writeFile(path.join(crewRoot, 'apps', 'core', 'skills', 'slot', 'SKILL.md'), '# other app\n', 'utf8');
  await writeFile(path.join(crewRoot, 'openspec', 'changes', 'add-team-report-skill', 'tasks.md'), '# tasks\n', 'utf8');
  await writeFile(path.join(crewRoot, 'openspec', 'private', 'secret.md'), '# secret\n', 'utf8');
  await writeFile(
    path.join(crewRoot, 'config', 'agents.json'),
    `${JSON.stringify({
      read: { '*': 'allow' },
      edit: { '*': 'allow' },
      external_directory: { '*': 'deny' },
    }, null, 2)}\n`,
    'utf8',
  );
  await writeFile(
    path.join(crewRoot, 'apps', 'grapnel', 'config', 'agents.json'),
    `${JSON.stringify({
      edit: {
        '../quarterdeck/apps/grapnel/AGENTS.md': 'allow',
        '../quarterdeck/openspec/private/**': 'deny',
      },
    }, null, 2)}\n`,
    'utf8',
  );

  const fleetCrew = {
    assistants: ['claude', 'opencode'],
    agents: [],
    commands: [],
    skills: [],
    agents_md: path.join(crewRoot, 'AGENTS.md'),
    claude_md: null,
    writable_paths: ['apps/{vessel}/skills/**', 'openspec/**'],
    cargo: {
      opencode: { source: path.join(crewRoot, 'config', 'opencode.json'), target: 'opencode.json' },
      claude_settings: {
        source: path.join(crewRoot, 'config', 'claude-settings.json'),
        target: '.claude/settings.local.json',
      },
    },
    coupled: [['grapnel', 'quarterdeck']],
  };
  const vessels = [
    { name: 'grapnel', target: kiRoot, source: manifestPath },
    { name: 'core', target: coreRoot, source: manifestPath },
    { name: 'quarterdeck', target: crewRoot, source: manifestPath },
  ];

  await musterVessels(vessels, { fleetCrew, rootManifestPath: manifestPath });

  const opencodePath = path.join(crewRoot, 'apps', 'grapnel', 'config', 'opencode.json');
  const claudePath = path.join(crewRoot, 'apps', 'grapnel', 'config', 'claude-settings.json');
  const opencode = JSON.parse(await readFile(opencodePath, 'utf8'));
  const claude = JSON.parse(await readFile(claudePath, 'utf8'));
  const crewRelative = '../quarterdeck/**';
  const crewAbsolute = `${crewRoot}/**`;
  const relativeSkill = '../quarterdeck/apps/grapnel/skills/**';
  const absoluteSkill = `${crewRoot}/apps/grapnel/skills/**`;
  const relativeOpenSpec = '../quarterdeck/openspec/**';
  const absoluteOpenSpec = `${crewRoot}/openspec/**`;
  const editKeys = Object.keys(opencode.permission.edit);
  const effectiveRule = (rules, candidate) => {
    let result;
    for (const [pattern, level] of Object.entries(rules)) {
      const base = pattern.endsWith('/**') ? pattern.slice(0, -3) : pattern;
      if (pattern === '*' || candidate === base || (pattern.endsWith('/**') && candidate.startsWith(`${base}/`))) {
        result = level;
      }
    }
    return result;
  };

  assert.equal(opencode.permission.edit[crewRelative], 'deny');
  assert.equal(opencode.permission.edit[crewAbsolute], 'deny');
  assert.equal(opencode.permission.edit[relativeSkill], 'allow');
  assert.equal(opencode.permission.edit[absoluteSkill], 'allow');
  assert.equal(opencode.permission.edit[relativeOpenSpec], 'allow');
  assert.equal(opencode.permission.edit[absoluteOpenSpec], 'allow');
  assert.equal(effectiveRule(opencode.permission.external_directory, crewRelative), 'allow');
  assert.equal(effectiveRule(opencode.permission.external_directory, crewAbsolute), 'allow');
  assert.ok(editKeys.indexOf(crewRelative) < editKeys.indexOf(relativeSkill));
  assert.ok(editKeys.indexOf(crewAbsolute) < editKeys.indexOf(absoluteSkill));
  assert.equal(opencode.permission.edit['../quarterdeck/apps/grapnel/AGENTS.md'], 'allow');
  assert.equal(opencode.permission.edit[path.join(crewRoot, 'apps', 'grapnel', 'AGENTS.md')], 'allow');
  assert.equal(
    effectiveRule(opencode.permission.edit, '../quarterdeck/apps/grapnel/skills/team-report/SKILL.md'),
    'allow',
  );
  assert.equal(
    effectiveRule(opencode.permission.edit, path.join(crewRoot, 'apps', 'grapnel', 'skills', 'team-report', 'SKILL.md')),
    'allow',
  );
  assert.equal(
    effectiveRule(opencode.permission.edit, '../quarterdeck/openspec/changes/add-team-report-skill/tasks.md'),
    'allow',
  );
  assert.equal(
    effectiveRule(opencode.permission.edit, path.join(crewRoot, 'openspec', 'changes', 'add-team-report-skill', 'tasks.md')),
    'allow',
  );
  assert.equal(effectiveRule(opencode.permission.edit, '../quarterdeck/apps/core/skills/slot/SKILL.md'), 'deny');
  assert.equal(effectiveRule(opencode.permission.edit, '../quarterdeck/skills/openspec/SKILL.md'), 'deny');
  assert.equal(effectiveRule(opencode.permission.edit, '../quarterdeck/config/agents.json'), 'deny');
  assert.equal(effectiveRule(opencode.permission.edit, '../quarterdeck/apps/grapnel/config/opencode.json'), 'deny');
  assert.equal(effectiveRule(opencode.permission.edit, '../quarterdeck/openspec/private/secret.md'), 'deny');
  assert.equal(effectiveRule(opencode.permission.edit, path.join(crewRoot, 'openspec', 'private', 'secret.md')), 'deny');

  assert.ok(claude.permissions.allow.includes(`Edit(${relativeSkill})`));
  assert.ok(claude.permissions.allow.includes(`Write(${relativeSkill})`));
  assert.ok(claude.permissions.allow.includes(`MultiEdit(${relativeSkill})`));
  assert.ok(claude.permissions.allow.includes(`Edit(/${absoluteSkill})`));
  assert.ok(claude.permissions.allow.includes(`Edit(${relativeOpenSpec})`));
  assert.ok(claude.permissions.allow.includes(`Edit(/${absoluteOpenSpec})`));
  assert.ok(claude.permissions.allow.includes('Edit(../quarterdeck/apps/grapnel/AGENTS.md)'));
  assert.ok(!claude.permissions.deny.includes(`Edit(${crewRelative})`));
  assert.ok(claude.permissions.deny.includes('Edit(../quarterdeck/apps/core/**)'));
  assert.ok(claude.permissions.deny.includes('Edit(../quarterdeck/skills/**)'));
  assert.ok(claude.permissions.deny.includes('Edit(../quarterdeck/config/**)'));
  assert.ok(claude.permissions.deny.includes('Edit(../quarterdeck/apps/grapnel/config/**)'));
  assert.ok(claude.permissions.deny.includes('Write(../quarterdeck/apps/grapnel/config/**)'));
  assert.ok(claude.permissions.deny.includes('MultiEdit(../quarterdeck/apps/grapnel/config/**)'));
  assert.ok(claude.permissions.deny.includes('Edit(../quarterdeck/openspec/private/**)'));
  assert.ok(claude.permissions.deny.includes(`Edit(/${crewRoot}/openspec/private/**)`));
  assert.ok(claude.permissions.additionalDirectories.includes(crewRoot));

  const coreOpenCode = JSON.parse(
    await readFile(path.join(crewRoot, 'apps', 'core', 'config', 'opencode.json'), 'utf8'),
  );
  assert.equal(
    effectiveRule(coreOpenCode.permission.edit, '../quarterdeck/apps/core/skills/slot/SKILL.md'),
    'allow',
  );
  assert.equal(
    effectiveRule(coreOpenCode.permission.edit, '../quarterdeck/apps/grapnel/skills/team-report/SKILL.md'),
    'deny',
  );

  const crewVesselOpenCode = JSON.parse(
    await readFile(path.join(crewRoot, 'apps', 'quarterdeck', 'config', 'opencode.json'), 'utf8'),
  );
  assert.equal(crewVesselOpenCode.permission.edit?.['./**'], undefined);

  const firstOpenCode = await readFile(opencodePath, 'utf8');
  const firstClaude = await readFile(claudePath, 'utf8');
  await musterVessels(vessels, { fleetCrew, rootManifestPath: manifestPath });
  assert.equal(await readFile(opencodePath, 'utf8'), firstOpenCode);
  assert.equal(await readFile(claudePath, 'utf8'), firstClaude);
});

test('muster composition writes baseline to root-level config/opencode.json and config/claude-settings.json', async () => {
  const tempDir = await createTempDir('fleet-muster-compose-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const configDir = path.join(tempDir, 'crew', 'config');

  await mkdir(configDir, { recursive: true });
  await writeFile(
    path.join(configDir, 'agents.json'),
    JSON.stringify(
      {
        read: { '*': 'allow', '*.env': 'deny' },
        edit: { '*': 'allow', '*.env': 'deny' },
        bash: { 'git status*': 'allow', 'curl*': 'ask' },
        webfetch: 'allow',
        task: 'allow',
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: path.join(configDir, 'opencode.json'), target: 'opencode.json' },
      claude_settings: {
        source: path.join(configDir, 'claude-settings.json'),
        target: '.claude/settings.local.json',
      },
    },
  };

  await musterVessels(
    [{ name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') }],
    { fleetCrew },
  );

  // Root-level config files should be compiled from baseline agents.json
  const rootOpenCode = JSON.parse(await readFile(path.join(configDir, 'opencode.json'), 'utf8'));
  const rootClaude = JSON.parse(await readFile(path.join(configDir, 'claude-settings.json'), 'utf8'));

  // Verify baseline is fully expanded in root-level opencode.json
  assert.equal(rootOpenCode.$schema, 'https://opencode.ai/config.json');
  assert.deepEqual(rootOpenCode.permission.read, { '*': 'allow', '*.env': 'deny' });
  assert.equal(rootOpenCode.permission.bash['git status*'], 'allow');
  assert.equal(rootOpenCode.permission.bash['curl*'], 'ask');
  assert.equal(rootOpenCode.permission.webfetch, 'allow');
  assert.equal(rootOpenCode.permission.task, 'allow');

  // Root-level should have NO topology entries (baseline only)
  assert.equal(rootOpenCode.permission.external_directory, undefined);

  // Verify baseline is fully expanded in root-level claude-settings.json
  assert.ok(rootClaude.permissions.allow.includes('Bash(git status:*)'));
  assert.ok(rootClaude.permissions.ask.includes('Bash(curl:*)'));
  assert.ok(rootClaude.permissions.allow.includes('Read(./**/*.env.deny)') === false);
  // No topology entries (no Edit/Write denies from sibling vessels)
  const topologyDenies = rootClaude.permissions.deny.filter((entry) => /\.\.\/.+\/\*\*/.test(entry));
  assert.deepEqual(topologyDenies, []);
});

test('muster falls back to shared cargo config when config/agents.json is missing', async () => {
  const tempDir = await createTempDir('fleet-muster-compose-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const configDir = path.join(tempDir, 'crew', 'config');
  const opencodeConfigPath = path.join(configDir, 'opencode.json');
  const claudeConfigPath = path.join(configDir, 'claude-settings.json');

  await mkdir(configDir, { recursive: true });
  await writeFile(opencodeConfigPath, JSON.stringify({ permission: {} }, null, 2) + '\n', 'utf8');
  await writeFile(claudeConfigPath, JSON.stringify({ permissions: { allow: [], deny: [], ask: [] } }, null, 2) + '\n', 'utf8');

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: opencodeConfigPath, target: 'opencode.json' },
      claude_settings: { source: claudeConfigPath, target: '.claude/settings.local.json' },
    },
  };

  const { warns } = await captureOutput(() =>
    musterVessels([{ name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') }], { fleetCrew }),
  );

  assert.ok(warns.some((line) => line.includes('config/agents.json not found')));
  await assertSymlinkTarget(path.join(coreRoot, 'opencode.json'), opencodeConfigPath);
  await assertSymlinkTarget(path.join(coreRoot, '.claude', 'settings.local.json'), claudeConfigPath);
});

test('muster warns and skips invalid vessel addon during config composition', async () => {
  const tempDir = await createTempDir('fleet-muster-compose-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const configDir = path.join(tempDir, 'crew', 'config');

  await mkdir(configDir, { recursive: true });
  await writeFile(
    path.join(configDir, 'agents.json'),
    JSON.stringify({ bash: { 'curl*': 'ask' } }, null, 2) + '\n',
    'utf8',
  );

  const addonDir = path.join(tempDir, 'crew', 'apps', 'core', 'config');
  await mkdir(addonDir, { recursive: true });
  await writeFile(path.join(addonDir, 'agents.json'), '{invalid json', 'utf8');

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: path.join(configDir, 'opencode.json'), target: 'opencode.json' },
      claude_settings: { source: path.join(configDir, 'claude-settings.json'), target: '.claude/settings.local.json' },
    },
  };

  const { warns } = await captureOutput(() =>
    musterVessels([{ name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') }], { fleetCrew }),
  );

  const coreOpenCode = JSON.parse(
    await readFile(path.join(tempDir, 'crew', 'apps', 'core', 'config', 'opencode.json'), 'utf8'),
  );
  assert.ok(warns.some((line) => line.includes('invalid JSON in vessel addon')));
  assert.equal(coreOpenCode.permission.bash['curl*'], 'ask');
});

test('muster warns and falls back when config/agents.json is invalid', async () => {
  const tempDir = await createTempDir('fleet-muster-compose-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const configDir = path.join(tempDir, 'crew', 'config');
  const opencodeConfigPath = path.join(configDir, 'opencode.json');

  await mkdir(configDir, { recursive: true });
  await writeFile(path.join(configDir, 'agents.json'), '{invalid json', 'utf8');
  await writeFile(opencodeConfigPath, JSON.stringify({ permission: {} }, null, 2) + '\n', 'utf8');

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: opencodeConfigPath, target: 'opencode.json' },
    },
  };

  const { warns } = await captureOutput(() =>
    musterVessels([{ name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') }], { fleetCrew }),
  );

  assert.ok(warns.some((line) => line.includes('invalid JSON in crew repo agents baseline')));
  await assertSymlinkTarget(path.join(coreRoot, 'opencode.json'), opencodeConfigPath);
});

test('muster dry-run logs planned composition without writing per-vessel config files', async () => {
  const tempDir = await createTempDir('fleet-muster-compose-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const configDir = path.join(tempDir, 'crew', 'config');

  await mkdir(configDir, { recursive: true });
  await writeFile(path.join(configDir, 'agents.json'), JSON.stringify({ bash: { 'git status*': 'allow' } }, null, 2), 'utf8');

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: path.join(configDir, 'opencode.json'), target: 'opencode.json' },
      claude_settings: { source: path.join(configDir, 'claude-settings.json'), target: '.claude/settings.local.json' },
    },
  };

  const { logs } = await captureOutput(() =>
    musterVessels(
      [{ name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') }],
      { fleetCrew, dryRun: true },
    ),
  );

  assert.ok(logs.some((line) => line.includes('[dry-run] compile baseline')));
  assert.ok(logs.some((line) => line.includes('[dry-run] compose core opencode')));
  assert.equal(await pathExists(path.join(configDir, 'opencode.json')), false, 'root-level opencode.json should not be written in dry-run');
  assert.equal(await pathExists(path.join(configDir, 'claude-settings.json')), false, 'root-level claude-settings.json should not be written in dry-run');
  assert.equal(await pathExists(path.join(tempDir, 'crew', 'apps', 'core', 'config', 'opencode.json')), false);
});

test('muster composition is idempotent across repeated runs', async () => {
  const tempDir = await createTempDir('fleet-muster-compose-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const configDir = path.join(tempDir, 'crew', 'config');

  await mkdir(configDir, { recursive: true });
  await writeFile(
    path.join(configDir, 'agents.json'),
    JSON.stringify({ bash: { 'git status*': 'allow' }, edit: { '*.env': 'deny' } }, null, 2) + '\n',
    'utf8',
  );

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: path.join(configDir, 'opencode.json'), target: 'opencode.json' },
      claude_settings: { source: path.join(configDir, 'claude-settings.json'), target: '.claude/settings.local.json' },
    },
  };

  const vessel = [{ name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') }];
  await musterVessels(vessel, { fleetCrew });
  const generatedPath = path.join(tempDir, 'crew', 'apps', 'core', 'config', 'opencode.json');
  const first = await readFile(generatedPath, 'utf8');

  await musterVessels(vessel, { fleetCrew });
  const second = await readFile(generatedPath, 'utf8');

  assert.equal(first, second);
});

test('muster composes single-vessel fleet with baseline config but no cross-vessel permissions', async () => {
  // When only one vessel exists (no siblings), composeVesselConfigs produces a
  // compiled baseline config with no topology section — external_directory and edit
  // denial entries should be absent because there are no siblings to compute from.
  const tempDir = await createTempDir('fleet-muster-compose-single-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const configDir = path.join(tempDir, 'crew', 'config');

  await mkdir(configDir, { recursive: true });
  await writeFile(
    path.join(configDir, 'agents.json'),
    JSON.stringify(
      {
        read: { '*.md': 'allow', '*.env': 'deny' },
        bash: { 'git status*': 'allow' },
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: path.join(configDir, 'opencode.json'), target: 'opencode.json' },
      claude_settings: { source: path.join(configDir, 'claude-settings.json'), target: '.claude/settings.local.json' },
    },
  };

  await musterVessels(
    [{ name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') }],
    { fleetCrew },
  );

  const coreOpenCodePath = path.join(tempDir, 'crew', 'apps', 'core', 'config', 'opencode.json');
  const coreClaudePath = path.join(tempDir, 'crew', 'apps', 'core', 'config', 'claude-settings.json');

  const coreOpenCode = JSON.parse(await readFile(coreOpenCodePath, 'utf8'));
  const coreClaude = JSON.parse(await readFile(coreClaudePath, 'utf8'));

  // Baseline config should be compiled correctly
  assert.deepEqual(coreOpenCode.permission.read, { '*.md': 'allow', '*.env': 'deny' });
  assert.ok(coreClaude.permissions.allow.includes('Bash(git status:*)'));

  // No cross-vessel topology — external_directory and topology edit entries should be empty
  // (single vessel has no siblings to produce topology permissions from)
  assert.deepEqual(coreOpenCode.permission.external_directory, {});
  assert.deepEqual(coreOpenCode.permission.edit, {});
  // Claude deny array may contain baseline rules (e.g. Read(../**.env) deny from agents.json),
  // but must NOT contain any topology deny entries (which use ../<vessel>/** relative paths).
  const topologyDenies = coreClaude.permissions.deny.filter((entry) => /\.\.\/.+\/\*\*/.test(entry));
  assert.deepEqual(topologyDenies, []);
});

test('muster composition preserves topology permissions for vessels absent from local fleet', async () => {
  // Simulate two machines sharing the same crew repo: machine A has vessels
  // core, dogwatch, and lanyard; machine B only has core and dogwatch. Running
  // muster on machine B must not strip topology entries for lanyard from the
  // generated per-vessel configs.
  const tempDir = await createTempDir('fleet-muster-preserve-topology-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const dogwatchRoot = await setupVesselRepo(tempDir, 'dogwatch');
  const lanyardRoot = await setupVesselRepo(tempDir, 'lanyard');
  const configDir = path.join(tempDir, 'crew', 'config');

  await mkdir(configDir, { recursive: true });
  await writeFile(
    path.join(configDir, 'agents.json'),
    JSON.stringify(
      {
        read: { '*': 'allow' },
        edit: { '*': 'allow' },
        bash: { '*': 'allow' },
        webfetch: 'allow',
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: path.join(configDir, 'opencode.json'), target: 'opencode.json' },
      claude_settings: {
        source: path.join(configDir, 'claude-settings.json'),
        target: '.claude/settings.local.json',
      },
    },
  };

  // First muster: all three vessels present
  await musterVessels(
    [
      { name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') },
      { name: 'dogwatch', target: dogwatchRoot, source: path.join(tempDir, '.fleet.yml') },
      { name: 'lanyard', target: lanyardRoot, source: path.join(tempDir, '.fleet.yml') },
    ],
    { fleetCrew },
  );

  const coreClaudePath = path.join(tempDir, 'crew', 'apps', 'core', 'config', 'claude-settings.json');
  const coreOpenCodePath = path.join(tempDir, 'crew', 'apps', 'core', 'config', 'opencode.json');

  const coreClaudeFirst = JSON.parse(await readFile(coreClaudePath, 'utf8'));
  assert.ok(
    coreClaudeFirst.permissions.deny.includes('Edit(../lanyard/**)'),
    'core should deny Edit(../lanyard/**) when lanyard is present',
  );
  assert.ok(
    coreClaudeFirst.permissions.deny.includes('Edit(../dogwatch/**)'),
    'core should deny Edit(../dogwatch/**) when dogwatch is present',
  );

  const coreOpenCodeFirst = JSON.parse(await readFile(coreOpenCodePath, 'utf8'));
  assert.equal(coreOpenCodeFirst.permission.edit['../lanyard/**'], 'deny');
  assert.equal(coreOpenCodeFirst.permission.edit['../dogwatch/**'], 'deny');

  // Second muster: simulate machine B where lanyard is missing
  const { warns } = await captureOutput(async () => {
    await musterVessels(
      [
        { name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') },
        { name: 'dogwatch', target: dogwatchRoot, source: path.join(tempDir, '.fleet.yml') },
      ],
      { fleetCrew },
    );
  });

  const coreClaudeSecond = JSON.parse(await readFile(coreClaudePath, 'utf8'));
  assert.ok(
    coreClaudeSecond.permissions.deny.includes('Edit(../lanyard/**)'),
    'core should still deny Edit(../lanyard/**) after lanyard is removed from local fleet',
  );
  assert.ok(
    coreClaudeSecond.permissions.deny.includes('Edit(../dogwatch/**)'),
    'core should still deny Edit(../dogwatch/**) when dogwatch is present',
  );

  const coreOpenCodeSecond = JSON.parse(await readFile(coreOpenCodePath, 'utf8'));
  assert.equal(
    coreOpenCodeSecond.permission.edit['../lanyard/**'],
    'deny',
    'core opencode should still deny ../lanyard/** after lanyard is removed from local fleet',
  );
  assert.equal(coreOpenCodeSecond.permission.edit['../dogwatch/**'], 'deny');

  assert.ok(
    warns.some((w) => w.includes('preserving topology for lanyard (not in local fleet manifest)')),
    'should warn about preserved topology permissions naming the missing vessel',
  );
});

test('muster composition applies new coupled groups by dropping stale denies', async () => {
  // Regression test for fleet-bug-sandbox-coupled.md:
  // After a coupled relationship is added between two vessels that are both
  // in the local fleet, the previously-generated `deny` entry must be removed
  // — not preserved by the existing-file merge.
  const tempDir = await createTempDir('fleet-muster-coupled-update-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const lanyardRoot = await setupVesselRepo(tempDir, 'lanyard');
  const configDir = path.join(tempDir, 'crew', 'config');

  await mkdir(configDir, { recursive: true });
  await writeFile(
    path.join(configDir, 'agents.json'),
    JSON.stringify({ read: { '*': 'allow' }, edit: { '*': 'allow' } }, null, 2) + '\n',
    'utf8',
  );

  const baseFleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: path.join(configDir, 'opencode.json'), target: 'opencode.json' },
      claude_settings: {
        source: path.join(configDir, 'claude-settings.json'),
        target: '.claude/settings.local.json',
      },
    },
  };

  const vessels = [
    { name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') },
    { name: 'lanyard', target: lanyardRoot, source: path.join(tempDir, '.fleet.yml') },
  ];

  // First muster: not coupled — core should deny writes to ../lanyard/**.
  await musterVessels(vessels, { fleetCrew: { ...baseFleetCrew, coupled: [] } });

  const coreOpenCodePath = path.join(tempDir, 'crew', 'apps', 'core', 'config', 'opencode.json');
  const coreClaudePath = path.join(tempDir, 'crew', 'apps', 'core', 'config', 'claude-settings.json');

  const firstOpenCode = JSON.parse(await readFile(coreOpenCodePath, 'utf8'));
  assert.equal(firstOpenCode.permission.edit['../lanyard/**'], 'deny');
  const firstClaude = JSON.parse(await readFile(coreClaudePath, 'utf8'));
  assert.ok(firstClaude.permissions.deny.includes('Edit(../lanyard/**)'));

  // Second muster: now coupled — the previously written deny must be removed
  // and replaced with allow entries.
  await musterVessels(vessels, { fleetCrew: { ...baseFleetCrew, coupled: [['core', 'lanyard']] } });

  const secondOpenCode = JSON.parse(await readFile(coreOpenCodePath, 'utf8'));
  assert.ok(
    !('../lanyard/**' in (secondOpenCode.permission.edit || {})),
    'stale ../lanyard/** edit deny should be dropped after coupling is added',
  );
  assert.ok(
    !(`${lanyardRoot}/**` in (secondOpenCode.permission.edit || {})),
    'stale absolute lanyard edit deny should be dropped after coupling is added',
  );

  const secondClaude = JSON.parse(await readFile(coreClaudePath, 'utf8'));
  assert.ok(
    !secondClaude.permissions.deny.includes('Edit(../lanyard/**)'),
    'stale Claude Edit deny should be dropped after coupling is added',
  );
  assert.ok(
    secondClaude.permissions.allow.includes('Edit(../lanyard/**)'),
    'Claude should now allow Edit(../lanyard/**) for coupled vessels',
  );
});

test('muster composition does not duplicate plugin entries across runs', async () => {
  // Regression test for fleet-bug-sandbox-coupled.md:
  // Top-level array entries (e.g. `plugin`) must be replaced on each run, not
  // unioned. A deep-merge of the previous file would accumulate duplicate
  // entries indefinitely because array elements that are themselves arrays
  // never deduplicate via Set identity.
  const tempDir = await createTempDir('fleet-muster-plugin-dedup-');
  const source = await setupCrewSources(tempDir);
  const coreRoot = await setupVesselRepo(tempDir, 'core');
  const configDir = path.join(tempDir, 'crew', 'config');

  await mkdir(configDir, { recursive: true });
  await writeFile(
    path.join(configDir, 'agents.json'),
    JSON.stringify(
      {
        read: { '*': 'allow' },
        edit: { '*': 'allow' },
        plugin: [
          ['./.opencode/plugins/leeward-smart-title/index.js', { enabled: true }],
        ],
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );

  const fleetCrew = {
    ...makeFleetCrew(source),
    cargo: {
      opencode: { source: path.join(configDir, 'opencode.json'), target: 'opencode.json' },
      claude_settings: {
        source: path.join(configDir, 'claude-settings.json'),
        target: '.claude/settings.local.json',
      },
    },
  };

  const vessels = [{ name: 'core', target: coreRoot, source: path.join(tempDir, '.fleet.yml') }];

  for (let i = 0; i < 3; i += 1) {
    await musterVessels(vessels, { fleetCrew });
  }

  const coreOpenCodePath = path.join(tempDir, 'crew', 'apps', 'core', 'config', 'opencode.json');
  const compiled = JSON.parse(await readFile(coreOpenCodePath, 'utf8'));
  assert.ok(Array.isArray(compiled.plugin), 'plugin should be an array');
  assert.equal(
    compiled.plugin.length,
    1,
    `plugin array should have exactly 1 entry after repeated muster runs, got ${compiled.plugin.length}`,
  );
});

// Block injection tests

/**
 * Fleet crew with one SECURITY block, rendering from the vessel template.
 */
function makeBlockFleetCrew(source, blocks) {
  return {
    assistants: ['claude'],
    agents: [],
    commands: [],
    skills: [],
    agents_md: source.agentsMd,
    claude_md: null,
    cargo: {},
    logbooks: [],
    blocks: blocks ?? [{ id: 'SECURITY', source: source.securityMd }],
  };
}

function renderPathFor(versionedPath) {
  return versionedPath.replace(/\.md$/, `.${os.hostname()}.md`);
}

/**
 * Assert a block is rendered exactly once, with the given body.
 *
 * Prefer this over `content.includes(body)`: a presence check passes whether
 * the block appears once or five times, which is how a duplicate-render bug
 * previously shipped with a green suite.
 */
function assertBlockRenderedOnce(content, id, body) {
  const starts = content.split(`<!-- ${id}:START -->`).length - 1;
  assert.equal(starts, 1, `${id} should render exactly once, found ${starts}`);
  const ends = content.split(`<!-- ${id}:END -->`).length - 1;
  assert.equal(ends, 1, `${id} should have exactly one END marker, found ${ends}`);
  if (body !== undefined) {
    const block = content.slice(
      content.indexOf(`<!-- ${id}:START -->`),
      content.indexOf(`<!-- ${id}:END -->`),
    );
    assert.ok(block.includes(body), `${id} should carry its configured body`);
  }
}

/** Assert a block does not appear in the render at all. */
function assertBlockAbsent(content, id) {
  assert.equal(
    content.includes(`<!-- ${id}:START -->`),
    false,
    `${id} should not appear in the render`,
  );
}

test('block rendering: directive is expanded into the host variant', async () => {
  const tempDir = await createTempDir('fleet-muster-blocks-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  const vesselAgentsMd = path.join(source.crewRoot, 'apps', 'api', 'AGENTS.md');
  await mkdir(path.dirname(vesselAgentsMd), { recursive: true });
  const authored = '# API vessel\n\nVessel-specific content.\n\n<!-- FLEET:BLOCK SECURITY -->\n';
  await writeFile(vesselAgentsMd, authored, 'utf8');

  const summary = await musterVessels(
    [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
    { fleetCrew: makeBlockFleetCrew(source) },
  );

  assert.equal(
    await readFile(vesselAgentsMd, 'utf8'),
    authored,
    'the author-owned file must not be written',
  );

  const rendered = await readFile(renderPathFor(vesselAgentsMd), 'utf8');
  assertBlockRenderedOnce(rendered, 'SECURITY', 'Security rules here.');
  assert.ok(rendered.includes('Vessel-specific content.'), 'prose is preserved');
  assert.equal(summary.blocks_injected, 1);
  assert.equal(summary.blocks_skipped, 0);

  await assertSymlinkTarget(path.join(vesselRoot, 'AGENTS.md'), renderPathFor(vesselAgentsMd));
});

test('block rendering: refreshed block content reaches the render, not the source', async () => {
  const tempDir = await createTempDir('fleet-muster-blocks-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  const vesselAgentsMd = path.join(source.crewRoot, 'apps', 'api', 'AGENTS.md');
  await mkdir(path.dirname(vesselAgentsMd), { recursive: true });
  await writeFile(vesselAgentsMd, '# API vessel\n\n<!-- FLEET:BLOCK SECURITY -->\n', 'utf8');

  const vessel = { name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') };
  await musterVessels([vessel], { fleetCrew: makeBlockFleetCrew(source) });

  await writeFile(source.securityMd, 'Updated security rules.\n', 'utf8');
  await musterVessels([vessel], { fleetCrew: makeBlockFleetCrew(source) });

  const rendered = await readFile(renderPathFor(vesselAgentsMd), 'utf8');
  assertBlockRenderedOnce(rendered, 'SECURITY', 'Updated security rules.');
  assert.ok(!rendered.includes('Security rules here.'), 'old body is gone from the render');

  const authored = await readFile(vesselAgentsMd, 'utf8');
  assert.ok(!authored.includes('Security rules'), 'the source keeps only the directive');
});

test('block rendering: a legacy expanded block is reported and passed through untouched', async () => {
  const tempDir = await createTempDir('fleet-muster-blocks-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  const vesselAgentsMd = path.join(source.crewRoot, 'apps', 'api', 'AGENTS.md');
  await mkdir(path.dirname(vesselAgentsMd), { recursive: true });
  const legacy = '# API vessel\n\n<!-- SECURITY:START -->\nStale security content.\n<!-- SECURITY:END -->\n';
  await writeFile(vesselAgentsMd, legacy, 'utf8');

  const { warns } = await captureOutput(() =>
    musterVessels(
      [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
      { fleetCrew: makeBlockFleetCrew(source) },
    ),
  );

  assert.equal(await readFile(vesselAgentsMd, 'utf8'), legacy, 'legacy pair is never rewritten');
  assert.ok(
    warns.some((w) => w.includes('still carries an expanded "SECURITY" block')),
    'should nudge towards the directive',
  );

  const rendered = await readFile(renderPathFor(vesselAgentsMd), 'utf8');
  assertBlockRenderedOnce(rendered, 'SECURITY', 'Stale security content.');
  assert.ok(
    !rendered.includes('Security rules here.'),
    'the legacy pair is the placement; the block is not appended alongside it',
  );
});

test('block rendering: a configured block with no directive is appended and reported', async () => {
  const tempDir = await createTempDir('fleet-muster-blocks-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  const vesselAgentsMd = path.join(source.crewRoot, 'apps', 'api', 'AGENTS.md');
  await mkdir(path.dirname(vesselAgentsMd), { recursive: true });
  await writeFile(vesselAgentsMd, '# API vessel\n\nNo directives here.\n', 'utf8');

  const { warns } = await captureOutput(() =>
    musterVessels(
      [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
      { fleetCrew: makeBlockFleetCrew(source) },
    ),
  );

  assert.ok(
    warns.some((w) => w.includes('has no directive') && w.includes('FLEET:BLOCK SECURITY')),
    'should name the directive to add',
  );
  const rendered = await readFile(renderPathFor(vesselAgentsMd), 'utf8');
  assertBlockRenderedOnce(rendered, 'SECURITY', 'Security rules here.');
});

test('block rendering: an unknown directive is left in place and reported', async () => {
  const tempDir = await createTempDir('fleet-muster-blocks-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  const vesselAgentsMd = path.join(source.crewRoot, 'apps', 'api', 'AGENTS.md');
  await mkdir(path.dirname(vesselAgentsMd), { recursive: true });
  await writeFile(
    vesselAgentsMd,
    '# API vessel\n\n<!-- FLEET:BLOCK TYPO -->\n<!-- FLEET:BLOCK SECURITY -->\n',
    'utf8',
  );

  const { warns } = await captureOutput(() =>
    musterVessels(
      [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
      { fleetCrew: makeBlockFleetCrew(source) },
    ),
  );

  assert.ok(warns.some((w) => w.includes('directive "TYPO"')), 'should name the unknown directive');
  const rendered = await readFile(renderPathFor(vesselAgentsMd), 'utf8');
  assert.ok(rendered.includes('<!-- FLEET:BLOCK TYPO -->'), 'unknown directive stays put');
  assertBlockRenderedOnce(rendered, 'SECURITY', 'Security rules here.');
  assertBlockAbsent(rendered, 'TYPO');
});

test('block rendering: no stub is created for a vessel with no AGENTS.md', async () => {
  const tempDir = await createTempDir('fleet-muster-blocks-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'newapp');

  const { warns } = await captureOutput(() =>
    musterVessels(
      [{ name: 'newapp', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
      { fleetCrew: makeBlockFleetCrew(source) },
    ),
  );

  const stubPath = path.join(source.crewRoot, 'apps', 'newapp', 'AGENTS.md');
  assert.equal(await pathExists(stubPath), false, 'muster must not create the file');
  assert.equal(await pathExists(renderPathFor(stubPath)), false, 'nothing to render from');
  assert.equal(await pathExists(path.join(vesselRoot, 'AGENTS.md')), false, 'no symlink');
  assert.ok(warns.some((w) => w.includes('is missing; nothing rendered')));
});

test('block rendering: --fit-out creates a directive-only stub', async () => {
  const tempDir = await createTempDir('fleet-muster-blocks-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'newapp');
  const stubPath = path.join(source.crewRoot, 'apps', 'newapp', 'AGENTS.md');

  await musterVessels(
    [{ name: 'newapp', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
    { fleetCrew: makeBlockFleetCrew(source), fitOut: true },
  );

  const content = await readFile(stubPath, 'utf8');
  assert.ok(content.includes('# Agent Instructions for `newapp`'));
  assert.ok(content.includes('<!-- FLEET:BLOCK SECURITY -->'), 'stub carries the directive');
  assert.ok(!content.includes('Security rules here.'), 'stub carries no expanded body');
});

test('block injection: missing block source emits warning and muster continues', async () => {
  const tempDir = await createTempDir('fleet-muster-blocks-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  const fleetCrew = {
    assistants: ['claude'],
    agents: [],
    commands: [],
    skills: [],
    agents_md: source.agentsMd,
    claude_md: null,
    cargo: {},
    logbooks: [],
    blocks: [{ id: 'SECURITY', source: path.join(source.crewRoot, 'does-not-exist.md') }],
  };

  const { warns } = await captureOutput(() =>
    musterVessels(
      [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
      { fleetCrew },
    ),
  );

  assert.ok(warns.some((w) => w.includes('source missing')), 'Warning should mention source missing');
  // Muster should still complete (vessel was checked out)
});

test('block rendering: expands %host% placeholder in block source path', async () => {
  const tempDir = await createTempDir('fleet-muster-blocks-host-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  // Create a host-specific block source
  const hostFile = path.join(source.crewRoot, 'config', `${os.hostname()}.md`);
  await writeFile(hostFile, 'Host-specific rules here.\n', 'utf8');

  const vesselAgentsMd = path.join(source.crewRoot, 'apps', 'api', 'AGENTS.md');
  await mkdir(path.dirname(vesselAgentsMd), { recursive: true });
  await writeFile(vesselAgentsMd, '# API vessel\n\n<!-- FLEET:BLOCK HOST -->\n', 'utf8');

  const fleetCrew = makeBlockFleetCrew(source, [
    { id: 'HOST', source: path.join(source.crewRoot, 'config', '%host%.md') },
  ]);

  await musterVessels(
    [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
    { fleetCrew },
  );

  const content = await readFile(renderPathFor(vesselAgentsMd), 'utf8');
  assertBlockRenderedOnce(content, 'HOST', 'Host-specific rules here.');
});

test('block rendering: common and host blocks render together into the host variant', async () => {
  const tempDir = await createTempDir('fleet-muster-host-blocks-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  // Create a host-specific block source
  const hostFile = path.join(source.crewRoot, 'config', `${os.hostname()}.md`);
  await writeFile(hostFile, 'Host-specific rules here.\n', 'utf8');

  const perVesselAgentsMd = path.join(source.crewRoot, 'apps', 'api', 'AGENTS.md');
  await mkdir(path.dirname(perVesselAgentsMd), { recursive: true });
  const authored = [
    '# API vessel',
    '',
    'Custom content.',
    '',
    '<!-- FLEET:BLOCK SECURITY -->',
    '<!-- FLEET:BLOCK HOST -->',
    '',
  ].join('\n');
  await writeFile(perVesselAgentsMd, authored, 'utf8');

  const fleetCrew = makeBlockFleetCrew(source, [
    { id: 'SECURITY', source: source.securityMd, isHostBlock: false },
    { id: 'HOST', source: hostFile, isHostBlock: true },
  ]);

  const vessel = {
    name: 'api',
    target: vesselRoot,
    source: path.join(tempDir, '.fleet.yml'),
    crew: { agents_md: perVesselAgentsMd },
  };

  await musterVessels([vessel], { fleetCrew });

  // The author-owned file keeps only the directives.
  assert.equal(await readFile(perVesselAgentsMd, 'utf8'), authored);

  const hostAgentsMd = renderPathFor(perVesselAgentsMd);
  const hostContent = await readFile(hostAgentsMd, 'utf8');
  assertBlockRenderedOnce(hostContent, 'SECURITY', 'Security rules here.');
  assertBlockRenderedOnce(hostContent, 'HOST', 'Host-specific rules here.');
  assert.ok(hostContent.includes('Custom content.'), 'render should preserve manual content');

  await assertSymlinkTarget(path.join(vesselRoot, 'AGENTS.md'), hostAgentsMd);
});

test('block injection: per-vessel agents_md without a fleet-level agents_md does not nest apps/<vessel>', async () => {
  const tempDir = await createTempDir('fleet-muster-no-root-agents-md-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  const hostFile = path.join(source.crewRoot, 'config', `${os.hostname()}.md`);
  await writeFile(hostFile, 'Host-specific rules here.\n', 'utf8');

  const perVesselAgentsMd = path.join(source.crewRoot, 'apps', 'api', 'AGENTS.md');
  await mkdir(path.dirname(perVesselAgentsMd), { recursive: true });
  await writeFile(
    perVesselAgentsMd,
    '# API vessel\n\nCustom content.\n\n<!-- FLEET:BLOCK SECURITY -->\n<!-- FLEET:BLOCK HOST -->\n',
    'utf8',
  );

  const fleetCrew = {
    assistants: ['claude'],
    // The crew root is derivable from the configured agents/ directory alone.
    agents: [source.agentsDir],
    commands: [],
    skills: [],
    agents_md: null,
    claude_md: null,
    cargo: {},
    logbooks: [],
    blocks: [
      { id: 'SECURITY', source: source.securityMd, isHostBlock: false },
      { id: 'HOST', source: hostFile, isHostBlock: true },
    ],
  };

  const vessel = {
    name: 'api',
    target: vesselRoot,
    source: path.join(tempDir, '.fleet.yml'),
    crew: { agents_md: perVesselAgentsMd },
  };

  await musterVessels([vessel], { fleetCrew });

  assert.equal(
    await pathExists(path.join(source.crewRoot, 'apps', 'api', 'apps')),
    false,
    'must not create a nested apps/api/apps tree',
  );

  const hostAgentsMd = renderPathFor(perVesselAgentsMd);
  const hostContent = await readFile(hostAgentsMd, 'utf8');
  assertBlockRenderedOnce(hostContent, 'SECURITY', 'Security rules here.');
  assertBlockRenderedOnce(hostContent, 'HOST', 'Host-specific rules here.');
  assert.ok(hostContent.includes('Custom content.'), 'render should preserve manual content');

  await assertSymlinkTarget(path.join(vesselRoot, 'AGENTS.md'), hostAgentsMd);
});

test('block rendering: render is produced even when a host block source is missing', async () => {
  const tempDir = await createTempDir('fleet-muster-missing-host-source-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  const perVesselAgentsMd = path.join(source.crewRoot, 'apps', 'api', 'AGENTS.md');
  await mkdir(path.dirname(perVesselAgentsMd), { recursive: true });
  await writeFile(perVesselAgentsMd, '# API vessel\n\n<!-- FLEET:BLOCK SECURITY -->\n', 'utf8');

  const fleetCrew = makeBlockFleetCrew(source, [
    { id: 'SECURITY', source: source.securityMd, isHostBlock: false },
    // Configured, but this host has no source for it.
    { id: 'HOST', source: path.join(source.crewRoot, 'config', 'other-host.md'), isHostBlock: true },
  ]);

  const vessel = {
    name: 'api',
    target: vesselRoot,
    source: path.join(tempDir, '.fleet.yml'),
    crew: { agents_md: perVesselAgentsMd },
  };

  const { warns } = await captureOutput(() => musterVessels([vessel], { fleetCrew }));

  const hostAgentsMd = renderPathFor(perVesselAgentsMd);
  const hostContent = await readFile(hostAgentsMd, 'utf8');
  assertBlockRenderedOnce(hostContent, 'SECURITY', 'Security rules here.');
  assertBlockAbsent(hostContent, 'HOST');
  assert.ok(warns.some((w) => w.includes('block "HOST" source missing')));

  await assertSymlinkTarget(path.join(vesselRoot, 'AGENTS.md'), hostAgentsMd);
});

test('block rendering: the host variant is produced when no host block is configured', async () => {
  const tempDir = await createTempDir('fleet-muster-host-cleanup-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  const perVesselAgentsMd = path.join(source.crewRoot, 'apps', 'api', 'AGENTS.md');
  await mkdir(path.dirname(perVesselAgentsMd), { recursive: true });
  await writeFile(perVesselAgentsMd, '# API vessel\n\n<!-- FLEET:BLOCK SECURITY -->\n', 'utf8');

  const hostAgentsMd = renderPathFor(perVesselAgentsMd);
  // A stale render from an earlier run is replaced, not left behind.
  await writeFile(hostAgentsMd, 'Stale host content.\n', 'utf8');

  const fleetCrew = makeBlockFleetCrew(source, [
    { id: 'SECURITY', source: source.securityMd, isHostBlock: false },
  ]);

  const vessel = {
    name: 'api',
    target: vesselRoot,
    source: path.join(tempDir, '.fleet.yml'),
    crew: { agents_md: perVesselAgentsMd },
  };

  await musterVessels([vessel], { fleetCrew });

  const hostContent = await readFile(hostAgentsMd, 'utf8');
  assert.ok(!hostContent.includes('Stale host content.'), 'stale render should be replaced');
  assertBlockRenderedOnce(hostContent, 'SECURITY', 'Security rules here.');

  // The render is always the symlink target, host block or not.
  await assertSymlinkTarget(path.join(vesselRoot, 'AGENTS.md'), hostAgentsMd);
});

test('block rendering: a partly migrated file keeps its legacy blocks and expands its directives', async () => {
  const tempDir = await createTempDir('fleet-muster-host-migration-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  const perVesselAgentsMd = path.join(source.crewRoot, 'apps', 'api', 'AGENTS.md');
  await mkdir(path.dirname(perVesselAgentsMd), { recursive: true });
  // SECURITY has been migrated to a directive; HOST is still an expanded pair
  // left over from the old inject-into-the-versioned-file behaviour.
  const partlyMigrated = [
    '# API vessel',
    '',
    '<!-- FLEET:BLOCK SECURITY -->',
    '',
    '<!-- HOST:START -->',
    'Old host rules.',
    '<!-- HOST:END -->',
    '',
  ].join('\n');
  await writeFile(perVesselAgentsMd, partlyMigrated, 'utf8');

  const hostFile = path.join(source.crewRoot, 'config', `${os.hostname()}.md`);
  await writeFile(hostFile, 'New host rules.\n', 'utf8');

  const fleetCrew = makeBlockFleetCrew(source, [
    { id: 'SECURITY', source: source.securityMd, isHostBlock: false },
    { id: 'HOST', source: hostFile, isHostBlock: true },
  ]);

  const vessel = {
    name: 'api',
    target: vesselRoot,
    source: path.join(tempDir, '.fleet.yml'),
    crew: { agents_md: perVesselAgentsMd },
  };

  const { warns } = await captureOutput(() => musterVessels([vessel], { fleetCrew }));

  assert.equal(
    await readFile(perVesselAgentsMd, 'utf8'),
    partlyMigrated,
    'the author-owned file is never rewritten, mid-migration included',
  );
  assert.ok(warns.some((w) => w.includes('still carries an expanded "HOST" block')));

  const hostContent = await readFile(renderPathFor(perVesselAgentsMd), 'utf8');
  assertBlockRenderedOnce(hostContent, 'SECURITY', 'Security rules here.');
  assertBlockRenderedOnce(hostContent, 'HOST', 'Old host rules.');
  assert.ok(
    !hostContent.includes('New host rules.'),
    'the legacy HOST pair is its placement; the fresh body waits for the directive',
  );
});

test('block injection: crew repo vessel uses apps/<vessel>/AGENTS.md like any other vessel', async () => {
  const tempDir = await createTempDir('fleet-muster-crew-repo-host-');
  const source = await setupCrewSourcesWithBlocks(tempDir);

  // The crew repo itself is also a vessel (target = crewRoot).
  const crewRoot = source.crewRoot;
  await mkdir(path.join(crewRoot, '.git', 'info'), { recursive: true });
  await writeFile(path.join(crewRoot, '.git', 'info', 'exclude'), '', 'utf8');

  // Its root AGENTS.md is not a crew source; the vessel's own file lives under
  // apps/, so remove the root file to leave the symlink target free.
  await unlink(source.rootAgentsMd);

  const hostFile = path.join(source.crewRoot, 'config', `${os.hostname()}.md`);
  await writeFile(hostFile, 'Host rules.\n', 'utf8');

  const perVesselAgentsMd = path.join(crewRoot, 'apps', 'agents', 'AGENTS.md');
  await mkdir(path.dirname(perVesselAgentsMd), { recursive: true });
  await writeFile(perVesselAgentsMd, '# crew vessel\n\nCustom content.\n', 'utf8');

  const fleetCrew = {
    assistants: ['claude'],
    agents: [],
    commands: [],
    skills: [],
    agents_md: source.agentsMd,
    claude_md: null,
    cargo: {},
    logbooks: [],
    blocks: [
      { id: 'SECURITY', source: source.securityMd, isHostBlock: false },
      { id: 'HOST', source: hostFile, isHostBlock: true },
    ],
  };

  // Vessel "agents" IS the crew repo itself.
  const vessel = {
    name: 'agents',
    target: crewRoot,
    source: path.join(tempDir, '.fleet.yml'),
  };

  await musterVessels([vessel], { fleetCrew });

  // No nesting: the vessel file stays at apps/agents/AGENTS.md.
  assert.equal(
    await pathExists(path.join(crewRoot, 'apps', 'agents', 'apps')),
    false,
    'must not create a nested apps/agents/apps tree',
  );

  const hostFilePath = renderPathFor(perVesselAgentsMd);
  const hostContent = await readFile(hostFilePath, 'utf8');
  assertBlockRenderedOnce(hostContent, 'HOST', 'Host rules.');
  assertBlockRenderedOnce(hostContent, 'SECURITY', 'Security rules here.');
  assert.ok(hostContent.includes('Custom content.'), 'host file should preserve manual content');

  await assertSymlinkTarget(path.join(crewRoot, 'AGENTS.md'), hostFilePath);
});

test('block injection: crew repo vessel symlinks root AGENTS.md to per-vessel host file', async () => {
  const tempDir = await createTempDir('fleet-muster-crew-repo-app-host-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const crewRoot = source.crewRoot;
  await mkdir(path.join(crewRoot, '.git', 'info'), { recursive: true });
  await writeFile(path.join(crewRoot, '.git', 'info', 'exclude'), '', 'utf8');

  // Per-vessel agents_md lives at apps/agents/AGENTS.md, distinct from root AGENTS.md.
  const perVesselAgentsMd = path.join(crewRoot, 'apps', 'agents', 'AGENTS.md');
  await mkdir(path.dirname(perVesselAgentsMd), { recursive: true });
  await writeFile(perVesselAgentsMd, '# agents vessel\n', 'utf8');

  // Remove the regular root AGENTS.md so the symlink can be created.
  await unlink(path.join(crewRoot, 'AGENTS.md'));

  const hostFile = path.join(source.crewRoot, 'config', `${os.hostname()}.md`);
  await writeFile(hostFile, 'Host rules.\n', 'utf8');

  const fleetCrew = {
    assistants: ['claude'],
    agents: [],
    commands: [],
    skills: [],
    agents_md: source.agentsMd,
    claude_md: null,
    cargo: {},
    logbooks: [],
    blocks: [
      { id: 'SECURITY', source: source.securityMd, isHostBlock: false },
      { id: 'HOST', source: hostFile, isHostBlock: true },
    ],
  };

  const vessel = {
    name: 'agents',
    target: crewRoot,
    source: path.join(tempDir, '.fleet.yml'),
    crew: { agents_md: perVesselAgentsMd },
  };

  await musterVessels([vessel], { fleetCrew });

  // Per-vessel host file is created at apps/agents/AGENTS.<hostname>.md.
  const perVesselHostFile = path.join(crewRoot, 'apps', 'agents', `AGENTS.${os.hostname()}.md`);
  assert.equal(await pathExists(perVesselHostFile), true, 'per-vessel host file should be created');

  // Root AGENTS.md should be a symlink pointing to the per-vessel host file.
  const rootAgentsMd = path.join(crewRoot, 'AGENTS.md');
  const rootStat = await lstat(rootAgentsMd);
  assert.equal(rootStat.isSymbolicLink(), true, 'root AGENTS.md should be a symlink');
  const linkValue = await readlink(rootAgentsMd);
  assert.equal(
    linkValue,
    path.relative(crewRoot, perVesselHostFile),
    'root AGENTS.md symlink should target the per-vessel host file',
  );
});

test('block injection: auto-discovers vessel-specific host block from apps/<v>/config/blocks/hosts/%host%.md', async () => {
  const tempDir = await createTempDir('fleet-muster-vessel-host-blocks-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  const perVesselAgentsMd = path.join(source.crewRoot, 'apps', 'api', 'AGENTS.md');
  await mkdir(path.dirname(perVesselAgentsMd), { recursive: true });
  await writeFile(perVesselAgentsMd, '# API vessel\n\n<!-- SECURITY:START -->\nSecurity rules here.\n<!-- SECURITY:END -->\n', 'utf8');

  // Create vessel-specific host block in apps/api/config/blocks/hosts/<hostname>.md
  const vesselHostBlockDir = path.join(source.crewRoot, 'apps', 'api', 'config', 'blocks', 'hosts');
  await mkdir(vesselHostBlockDir, { recursive: true });
  await writeFile(path.join(vesselHostBlockDir, `${os.hostname()}.md`), 'API-specific host rules.\n', 'utf8');

  const fleetCrew = {
    assistants: ['claude'],
    agents: [],
    commands: [],
    skills: [],
    agents_md: source.agentsMd,
    claude_md: null,
    cargo: {},
    logbooks: [],
    blocks: [
      { id: 'SECURITY', source: source.securityMd, isHostBlock: false },
    ],
  };

  const vessel = {
    name: 'api',
    target: vesselRoot,
    source: path.join(tempDir, '.fleet.yml'),
    crew: { agents_md: perVesselAgentsMd },
  };

  await musterVessels([vessel], { fleetCrew });

  const hostAgentsMd = perVesselAgentsMd.replace(/\.md$/, `.${os.hostname()}.md`);

  // AGENTS.md should have only the common SECURITY block
  const commonContent = await readFile(perVesselAgentsMd, 'utf8');
  assert.ok(commonContent.includes('Security rules here.'));
  assert.ok(!commonContent.includes('API-specific host rules.'));

  // AGENTS.<hostname>.md should have both SECURITY and HOST-API
  const hostContent = await readFile(hostAgentsMd, 'utf8');
  assert.ok(hostContent.includes('Security rules here.'));
  assert.ok(hostContent.includes('API-specific host rules.'));
  assert.ok(hostContent.includes('<!-- HOST-API:START -->'));

  // Vessel should be symlinked to the host file
  await assertSymlinkTarget(path.join(vesselRoot, 'AGENTS.md'), hostAgentsMd);
});

test('block injection: vessel-specific host block works without fleet-level blocks', async () => {
  const tempDir = await createTempDir('fleet-muster-vessel-host-only-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  const perVesselAgentsMd = path.join(source.crewRoot, 'apps', 'api', 'AGENTS.md');
  await mkdir(path.dirname(perVesselAgentsMd), { recursive: true });
  await writeFile(perVesselAgentsMd, '# API vessel\n', 'utf8');

  // Create vessel-specific host block
  const vesselHostBlockDir = path.join(source.crewRoot, 'apps', 'api', 'config', 'blocks', 'hosts');
  await mkdir(vesselHostBlockDir, { recursive: true });
  await writeFile(path.join(vesselHostBlockDir, `${os.hostname()}.md`), 'API host only.\n', 'utf8');

  const fleetCrew = {
    assistants: ['claude'],
    agents: [],
    commands: [],
    skills: [],
    agents_md: source.agentsMd,
    claude_md: null,
    cargo: {},
    logbooks: [],
    blocks: [], // no fleet-level blocks at all
  };

  const vessel = {
    name: 'api',
    target: vesselRoot,
    source: path.join(tempDir, '.fleet.yml'),
    crew: { agents_md: perVesselAgentsMd },
  };

  await musterVessels([vessel], { fleetCrew });

  const hostAgentsMd = perVesselAgentsMd.replace(/\.md$/, `.${os.hostname()}.md`);

  // AGENTS.md should remain unchanged (no common blocks to inject)
  const commonContent = await readFile(perVesselAgentsMd, 'utf8');
  assert.ok(commonContent.includes('# API vessel'));
  assert.ok(!commonContent.includes('API host only.'));

  // AGENTS.<hostname>.md should contain the host block
  const hostContent = await readFile(hostAgentsMd, 'utf8');
  assert.ok(hostContent.includes('# API vessel'));
  assert.ok(hostContent.includes('API host only.'));
  assert.ok(hostContent.includes('<!-- HOST-API:START -->'));

  // Vessel should be symlinked to the host file
  await assertSymlinkTarget(path.join(vesselRoot, 'AGENTS.md'), hostAgentsMd);
});

test('block injection: blocks omitted from crew config preserves existing behaviour', async () => {
  const tempDir = await createTempDir('fleet-muster-blocks-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  await setupVesselCrewFiles(source.crewRoot, 'api');
  const fleetCrew = makeFleetCrew(source);

  const summary = await musterVessels(
    [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
    { fleetCrew },
  );

  assert.equal(summary.blocks_injected, 0);
  assert.equal(summary.blocks_skipped, 0);
  // Existing symlinks should still be created
  assert.ok(await pathExists(path.join(vesselRoot, 'AGENTS.md')));
});

test('block rendering: dry-run logs the planned render without writing files', async () => {
  const tempDir = await createTempDir('fleet-muster-blocks-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  const vesselAgentsMd = path.join(source.crewRoot, 'apps', 'api', 'AGENTS.md');
  await mkdir(path.dirname(vesselAgentsMd), { recursive: true });
  await writeFile(vesselAgentsMd, '# API vessel\n\n<!-- FLEET:BLOCK SECURITY -->\n', 'utf8');

  const { logs } = await captureOutput(() =>
    musterVessels(
      [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
      { fleetCrew: makeBlockFleetCrew(source), dryRun: true },
    ),
  );

  assert.ok(
    logs.some((l) => l.includes('[dry-run]') && l.includes('render blocks') && l.includes('SECURITY')),
    'dry-run log should mention the planned render',
  );
  assert.equal(
    await pathExists(renderPathFor(vesselAgentsMd)),
    false,
    'no render should be written in dry-run mode',
  );
});

test('block rendering: dry-run surfaces migration warnings', async () => {
  const tempDir = await createTempDir('fleet-muster-blocks-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  const vesselAgentsMd = path.join(source.crewRoot, 'apps', 'api', 'AGENTS.md');
  await mkdir(path.dirname(vesselAgentsMd), { recursive: true });
  await writeFile(
    vesselAgentsMd,
    '# API vessel\n\n<!-- SECURITY:START -->\nStale.\n<!-- SECURITY:END -->\n',
    'utf8',
  );

  const { warns } = await captureOutput(() =>
    musterVessels(
      [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
      { fleetCrew: makeBlockFleetCrew(source), dryRun: true },
    ),
  );

  assert.ok(
    warns.some((w) => w.includes('still carries an expanded "SECURITY" block')),
    'previewing a run must show what needs migrating',
  );
  assert.equal(await pathExists(renderPathFor(vesselAgentsMd)), false, 'still writes nothing');
  assert.ok(
    (await readFile(vesselAgentsMd, 'utf8')).includes('Stale.'),
    'source untouched in dry-run',
  );
});

test('block rendering: idempotent on second run', async () => {
  const tempDir = await createTempDir('fleet-muster-blocks-');
  const source = await setupCrewSourcesWithBlocks(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  const vesselAgentsMd = path.join(source.crewRoot, 'apps', 'api', 'AGENTS.md');
  await mkdir(path.dirname(vesselAgentsMd), { recursive: true });
  const authored = '# API vessel\n\n<!-- FLEET:BLOCK SECURITY -->\n';
  await writeFile(vesselAgentsMd, authored, 'utf8');

  const vessel = [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }];

  await musterVessels(vessel, { fleetCrew: makeBlockFleetCrew(source) });
  const renderAfterFirst = await readFile(renderPathFor(vesselAgentsMd), 'utf8');

  const { logs } = await captureOutput(() =>
    musterVessels(vessel, { fleetCrew: makeBlockFleetCrew(source) }),
  );
  const renderAfterSecond = await readFile(renderPathFor(vesselAgentsMd), 'utf8');

  assert.equal(renderAfterFirst, renderAfterSecond, 'render should be identical after a second run');
  assert.equal(await readFile(vesselAgentsMd, 'utf8'), authored, 'source is never touched');
  assert.ok(logs.some((l) => l.includes('in sync')), 'second run should report the render in sync');
});

test('muster logs info hint when the crew repo root cannot be derived', async () => {
  const tempDir = await createTempDir('fleet-muster-hint-');
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  // No crew source paths at all: nothing to derive the crew root from.
  const fleetCrew = {
    assistants: ['claude', 'opencode'],
    agents: [],
    commands: [],
    skills: [],
    agents_md: null,
    claude_md: null,
    cargo: {},
    logbooks: [],
  };

  const manifestPath = path.join(tempDir, '.fleet.yml');
  const { logs } = await captureOutput(() =>
    musterVessels(
      [{ name: 'api', target: vesselRoot, source: manifestPath }],
      { fleetCrew, rootManifestPath: manifestPath },
    ),
  );

  const hint = logs.find((line) => line.includes('[info]') && line.includes('config composition'));
  assert.ok(hint, 'should emit info hint about config composition');
  assert.ok(
    hint.includes('crew repo root cannot be derived'),
    'hint should name the unresolvable crew root',
  );
});

test('muster does not log the composition hint when the crew root is derivable', async () => {
  const tempDir = await createTempDir('fleet-muster-hint-');
  const vesselRoot = await setupVesselRepo(tempDir, 'api');
  const source = await setupCrewSources(tempDir);

  const fleetCrew = {
    assistants: ['claude', 'opencode'],
    agents: [source.agentsDir],
    commands: [],
    skills: [],
    agents_md: null,
    claude_md: null,
    cargo: {},
    logbooks: [],
  };

  const manifestPath = path.join(tempDir, '.fleet.yml');
  const { logs } = await captureOutput(() =>
    musterVessels(
      [{ name: 'api', target: vesselRoot, source: manifestPath }],
      { fleetCrew, rootManifestPath: manifestPath },
    ),
  );

  const hint = logs.find((line) => line.includes('[info]') && line.includes('config composition'));
  assert.equal(hint, undefined, 'should not hint when the crew root resolves');
});

test('muster symlinks fleet skills into $HERMES_HOME/skills/ when hermes is configured', async () => {
  const tempDir = await createTempDir('fleet-muster-hermes-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  // Set up mock HERMES_HOME (a git repo so exclude works)
  const hermesHome = path.join(tempDir, 'hermes-home');
  await mkdir(path.join(hermesHome, '.git', 'info'), { recursive: true });
  await writeFile(path.join(hermesHome, '.git', 'info', 'exclude'), '', 'utf8');

  const originalHermesHome = process.env.HERMES_HOME;
  process.env.HERMES_HOME = hermesHome;

  try {
    const fleetCrew = {
      ...makeFleetCrew(source),
      assistants: ['claude', 'hermes'],
    };

    await musterVessels(
      [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
      { fleetCrew },
    );

    // Fleet skills should be symlinked into $HERMES_HOME/skills/
    await assertSymlinkTarget(
      path.join(hermesHome, 'skills', 'review'),
      path.join(source.skillsDir, 'review'),
    );

    // No .hermes/skills/* symlinks should be created inside the vessel
    assert.equal(await pathExists(path.join(vesselRoot, '.hermes', 'skills', 'review')), false);

    // Git exclude in $HERMES_HOME should contain the entries
    const exclude = await readFile(path.join(hermesHome, '.git', 'info', 'exclude'), 'utf8');
    const entries = exclude
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    assert.ok(entries.includes('skills/review'));
  } finally {
    if (originalHermesHome === undefined) {
      delete process.env.HERMES_HOME;
    } else {
      process.env.HERMES_HOME = originalHermesHome;
    }
  }
});

test('muster skips hermes when HERMES_HOME is unset', async () => {
  const tempDir = await createTempDir('fleet-muster-hermes-');
  const source = await setupCrewSources(tempDir);
  const vesselRoot = await setupVesselRepo(tempDir, 'api');

  const originalHermesHome = process.env.HERMES_HOME;
  delete process.env.HERMES_HOME;

  try {
    const fleetCrew = {
      ...makeFleetCrew(source),
      assistants: ['claude', 'hermes'],
    };

    await musterVessels(
      [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }],
      { fleetCrew },
    );

    // No .hermes/skills/* symlinks should be created inside the vessel
    assert.equal(await pathExists(path.join(vesselRoot, '.hermes', 'skills', 'review')), false);
  } finally {
    if (originalHermesHome === undefined) {
      delete process.env.HERMES_HOME;
    } else {
      process.env.HERMES_HOME = originalHermesHome;
    }
  }
});
