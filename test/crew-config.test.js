import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadFleetConfig, FleetConfigError } from '../src/lib/config.js';
import {
  deriveCrewRootFromConfiguredPaths,
  parseAgentFileName,
  resolveCrewForVessel,
} from '../src/lib/crew.js';
import { cleanupTempPaths, createTempDir } from './helpers/test-helpers.js';

afterEach(cleanupTempPaths);

describe('crew config parsing', () => {
  it('parses all crew keys and applies assistant defaults', async () => {
    const tempDir = await createTempDir();
    await mkdir(path.join(tempDir, 'agents'), { recursive: true });
    await mkdir(path.join(tempDir, 'commands'), { recursive: true });
    await mkdir(path.join(tempDir, 'skills'), { recursive: true });
    await mkdir(path.join(tempDir, 'vessel-agents'), { recursive: true });
    await mkdir(path.join(tempDir, 'cargo', 'openspec'), { recursive: true });
    await mkdir(path.join(tempDir, 'cargo', 'backlog'), { recursive: true });
    await writeFile(path.join(tempDir, 'AGENTS.md'), '# agents\n', 'utf8');
    await writeFile(path.join(tempDir, 'CLAUDE.md'), '# claude\n', 'utf8');

    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  agents: agents',
        '  commands:',
        '    - commands',
        '  skills: skills',
        '  agents_md: AGENTS.md',
        '  claude_md: CLAUDE.md',
        '  writable_paths:',
        '    - apps/{vessel}/skills/**',
        '    - openspec/**',
        '  cargo:',
        '    openspec: cargo/openspec',
        '    backlog: cargo/backlog',
        '  logbooks:',
        '    - doc/research',
        '    - doc/reviews',
        '  coupled:',
        '    - [core, api]',
        'vessels:',
        '  - name: core',
        '    remote: git@example.com:core.git',
        '    target: repos/core',
        '    crew:',
        '      agents: vessel-agents',
        '      agents_md: AGENTS.md',
        '      logbooks:',
        '        - doc/worklogs',
        '      coupled:',
        '        - [core, api]',
        '  - name: api',
        '    remote: git@example.com:api.git',
        '    target: repos/api',
      ].join('\n'),
      'utf8',
    );

    const config = await loadFleetConfig({ cwd: tempDir });
    assert.deepEqual(config.crew.assistants, ['claude', 'opencode', 'codex', 'gemini', 'hermes']);
    assert.deepEqual(config.crew.agents, [path.join(tempDir, 'agents')]);
    assert.deepEqual(config.crew.commands, [path.join(tempDir, 'commands')]);
    assert.deepEqual(config.crew.skills, [path.join(tempDir, 'skills')]);
    assert.equal(config.crew.agents_md, path.join(tempDir, 'AGENTS.md'));
    assert.equal(config.crew.claude_md, path.join(tempDir, 'CLAUDE.md'));
    assert.deepEqual(config.crew.writable_paths, [
      'apps/{vessel}/skills/**',
      'openspec/**',
    ]);
    assert.deepEqual(config.crew.cargo, {
      openspec: { source: path.join(tempDir, 'cargo', 'openspec'), target: 'openspec' },
      backlog: { source: path.join(tempDir, 'cargo', 'backlog'), target: 'backlog' },
    });
    assert.deepEqual(config.crew.logbooks, ['doc/research', 'doc/reviews']);
    assert.deepEqual(config.crew.coupled, [['core', 'api']]);
    assert.deepEqual(config.vessels[0].crew, {
      agents: [path.join(tempDir, 'vessel-agents')],
      agents_md: path.join(tempDir, 'AGENTS.md'),
      logbooks: ['doc/worklogs'],
      coupled: [['core', 'api']],
    });
  });

  it('rejects coupled entries with invalid formats', async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  coupled:',
        '    - [core]',
        'vessels:',
        '  - name: core',
        '    remote: git@example.com:core.git',
        '    target: repos/core',
      ].join('\n'),
      'utf8',
    );

    await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
  });

  it('rejects coupled entries that pair a vessel with itself', async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  coupled:',
        '    - [core, core]',
        'vessels:',
        '  - name: core',
        '    remote: git@example.com:core.git',
        '    target: repos/core',
      ].join('\n'),
      'utf8',
    );

    await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
  });

  it('warns and skips coupled pairs that reference unknown vessels', async () => {
    const tempDir = await createTempDir();
    const warnings = [];
    const originalWarn = console.warn;
    console.warn = (message) => {
      warnings.push(String(message));
    };

    try {
      await writeFile(
        path.join(tempDir, '.fleet.yml'),
        [
          'crew:',
          '  coupled:',
          '    - [core, missing]',
          'vessels:',
          '  - name: core',
          '    remote: git@example.com:core.git',
          '    target: repos/core',
        ].join('\n'),
        'utf8',
      );

      const config = await loadFleetConfig({ cwd: tempDir });
      assert.deepEqual(config.crew.coupled, []);
      assert.ok(warnings.some((warning) => warning.includes('unknown vessel "missing"')));
    } finally {
      console.warn = originalWarn;
    }
  });

  it('defaults coupled to an empty array when omitted', async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  agents: crew/agents',
        'vessels:',
        '  - name: app',
        '    remote: git@example.com:app.git',
        '    target: repos/app',
      ].join('\n'),
      'utf8',
    );

    const config = await loadFleetConfig({ cwd: tempDir });
    assert.deepEqual(config.crew.coupled, []);
  });

  it('expands coupled groups of 3+ vessels into all pairs', async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  coupled:',
        '    - [core, api, web]',
        'vessels:',
        '  - name: core',
        '    remote: git@example.com:core.git',
        '    target: repos/core',
        '  - name: api',
        '    remote: git@example.com:api.git',
        '    target: repos/api',
        '  - name: web',
        '    remote: git@example.com:web.git',
        '    target: repos/web',
      ].join('\n'),
      'utf8',
    );

    const config = await loadFleetConfig({ cwd: tempDir });
    assert.deepEqual(config.crew.coupled, [
      ['core', 'api'],
      ['core', 'web'],
      ['api', 'web'],
    ]);
  });

  it('rejects coupled groups with duplicate vessel names', async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  coupled:',
        '    - [core, api, core]',
        'vessels:',
        '  - name: core',
        '    remote: git@example.com:core.git',
        '    target: repos/core',
        '  - name: api',
        '    remote: git@example.com:api.git',
        '    target: repos/api',
      ].join('\n'),
      'utf8',
    );

    await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
  });

  it('resolves relative, absolute, and tilde crew paths', async () => {
    const tempDir = await createTempDir();
    const absoluteAgents = path.join(tempDir, 'absolute-agents');
    await mkdir(absoluteAgents, { recursive: true });
    await mkdir(path.join(tempDir, 'skills'), { recursive: true });

    const expectedTilde = path.join(os.homedir(), 'fleet-crew-tilde-source');
    const originalWarn = console.warn;
    console.warn = () => {};
    try {
      await writeFile(
        path.join(tempDir, '.fleet.yml'),
        [
          'crew:',
          `  agents: ${absoluteAgents}`,
          '  commands: ~/fleet-crew-tilde-source',
          '  skills: skills',
          'vessels:',
          '  - name: app',
          '    remote: git@example.com:app.git',
          '    target: repos/app',
        ].join('\n'),
        'utf8',
      );

      const config = await loadFleetConfig({ cwd: tempDir });
      assert.deepEqual(config.crew.agents, [absoluteAgents]);
      assert.deepEqual(config.crew.commands, [expectedTilde]);
      assert.deepEqual(config.crew.skills, [path.join(tempDir, 'skills')]);
    } finally {
      console.warn = originalWarn;
    }
  });

  it('warns for missing crew paths without failing', async () => {
    const tempDir = await createTempDir();
    const warnings = [];
    const originalWarn = console.warn;
    console.warn = (message) => {
      warnings.push(String(message));
    };

    try {
      await writeFile(
        path.join(tempDir, '.fleet.yml'),
        [
          'crew:',
          '  agents: missing-agents',
          'vessels:',
          '  - name: app',
          '    remote: git@example.com:app.git',
          '    target: repos/app',
        ].join('\n'),
        'utf8',
      );

      const config = await loadFleetConfig({ cwd: tempDir });
      assert.equal(config.vessels.length, 1);
      assert.equal(warnings.length, 1);
      assert.match(warnings[0], /source path does not exist/);
    } finally {
      console.warn = originalWarn;
    }
  });

  it('rejects vessel assistants outside the fleet assistants subset', async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  assistants:',
        '    - claude',
        'vessels:',
        '  - name: app',
        '    remote: git@example.com:app.git',
        '    target: repos/app',
        '    crew:',
        '      assistants:',
        '        - codex',
      ].join('\n'),
      'utf8',
    );

    await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
  });

  it('rejects unsafe assistant identifiers', async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  assistants:',
        '    - claude',
        '    - ../codex',
        'vessels:',
        '  - name: app',
        '    remote: git@example.com:app.git',
        '    target: repos/app',
      ].join('\n'),
      'utf8',
    );

    await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
  });

  it('rejects unsafe cargo identifiers', async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  cargo:',
        '    ../secrets: cargo/secret',
        'vessels:',
        '  - name: app',
        '    remote: git@example.com:app.git',
        '    target: repos/app',
      ].join('\n'),
      'utf8',
    );

    await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
  });

  it('rejects writable paths that escape or use unsupported placeholders', async () => {
    for (const writablePath of ['../other/**', '/tmp/crew/**', 'apps/{other}/skills/**']) {
      const tempDir = await createTempDir();
      await writeFile(
        path.join(tempDir, '.fleet.yml'),
        [
          'crew:',
          `  writable_paths: ${writablePath}`,
          'vessels:',
          '  - name: app',
          '    remote: git@example.com:app.git',
        ].join('\n'),
        'utf8',
      );

      await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
    }
  });

  it('parses inline JSON crew values on vessel entries', async () => {
    const tempDir = await createTempDir();
    const originalWarn = console.warn;
    console.warn = () => {};
    try {
      await writeFile(
        path.join(tempDir, '.fleet.yml'),
        [
          'crew:',
          '  assistants:',
          '    - claude',
          '    - opencode',
          '  agents: agents/agents/',
          'vessels:',
          '  - name: app',
          '    remote: git@example.com:org/app.git',
          '    target: /home/user/apps/app',
          '    crew: {"agents":"agents/apps/app/agents/","commands":"agents/apps/app/commands/","skills":"agents/apps/app/skills/"}',
        ].join('\n'),
        'utf8',
      );

      const config = await loadFleetConfig({ cwd: tempDir });
      assert.equal(config.vessels.length, 1);
      const vessel = config.vessels[0];
      assert.ok(vessel.crew, 'vessel crew should be parsed as an object');
      assert.deepEqual(vessel.crew.agents, [path.join(tempDir, 'agents/apps/app/agents')]);
      assert.deepEqual(vessel.crew.commands, [path.join(tempDir, 'agents/apps/app/commands')]);
      assert.deepEqual(vessel.crew.skills, [path.join(tempDir, 'agents/apps/app/skills')]);
    } finally {
      console.warn = originalWarn;
    }
  });

  it('keeps backward compatibility when crew is absent', async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'vessels:',
        '  - name: app',
        '    remote: git@example.com:app.git',
        '    target: repos/app',
      ].join('\n'),
      'utf8',
    );

    const config = await loadFleetConfig({ cwd: tempDir });
    assert.equal(config.crew, null);
    assert.equal(config.vessels[0].crew, undefined);
  });

  it('loads includes with crew at different manifest levels', async () => {
    const tempDir = await createTempDir();
    const childDir = path.join(tempDir, 'child');
    await mkdir(path.join(tempDir, 'root-agents'), { recursive: true });
    await mkdir(path.join(childDir, 'child-commands'), { recursive: true });

    await writeFile(
      path.join(childDir, 'fleet.yml'),
      [
        'crew:',
        '  assistants:',
        '    - claude',
        '  commands: child-commands',
        'vessels:',
        '  - name: child-app',
        '    remote: git@example.com:child.git',
        '    target: repos/child',
        '    crew:',
        '      assistants:',
        '        - claude',
        '      logbooks:',
        '        - doc/worklogs',
      ].join('\n'),
      'utf8',
    );

    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  assistants:',
        '    - claude',
        '    - opencode',
        '  agents: root-agents',
        'includes:',
        '  - child/fleet.yml',
        'vessels:',
        '  - name: root-app',
        '    remote: git@example.com:root.git',
        '    target: repos/root',
      ].join('\n'),
      'utf8',
    );

    const config = await loadFleetConfig({ cwd: tempDir });
    assert.deepEqual(config.crew.assistants, ['claude', 'opencode']);
    assert.deepEqual(config.crew.agents, [path.join(tempDir, 'root-agents')]);
    const childVessel = config.vessels.find((vessel) => vessel.name === 'child-app');
    assert.deepEqual(childVessel.crew, {
      assistants: ['claude'],
      logbooks: ['doc/worklogs'],
    });
  });
});

describe('blocks config', () => {
  it('parses valid blocks array correctly', async () => {
    const tempDir = await createTempDir();
    await mkdir(path.join(tempDir, 'security'), { recursive: true });
    await writeFile(path.join(tempDir, 'security', 'AGENTS.md'), '# security\n', 'utf8');

    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  blocks:',
        '    - id: SECURITY',
        '      source: config/security.md',
        'vessels:',
        '  - name: app',
        '    remote: git@example.com:app.git',
        '    target: repos/app',
      ].join('\n'),
      'utf8',
    );

    const config = await loadFleetConfig({ cwd: tempDir });
    assert.ok(Array.isArray(config.crew.blocks));
    assert.equal(config.crew.blocks.length, 1);
    assert.equal(config.crew.blocks[0].id, 'SECURITY');
    assert.equal(config.crew.blocks[0].source, path.join(tempDir, 'config', 'security.md'));
  });

  it('expands %host% placeholder in block source paths', async () => {
    const tempDir = await createTempDir();
    const hostFile = path.join(tempDir, 'config', `${os.hostname()}.md`);
    await mkdir(path.dirname(hostFile), { recursive: true });
    await writeFile(hostFile, 'Host-specific rules.\n', 'utf8');

    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  blocks:',
        '    - id: HOST',
        `      source: config/%host%.md`,
        'vessels:',
        '  - name: app',
        '    remote: git@example.com:app.git',
        '    target: repos/app',
      ].join('\n'),
      'utf8',
    );

    const config = await loadFleetConfig({ cwd: tempDir });
    assert.equal(config.crew.blocks[0].source, hostFile);
  });

  it('expands {ensign} and canonical {host} placeholders in block source paths', async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'ensign: bh',
        'crew:',
        '  blocks:',
        '    - id: IDENTITY',
        '      source: config/blocks/{ensign}.md',
        '    - id: HOST',
        '      source: config/blocks/{host}.md',
        'vessels: []',
      ].join('\n'),
      'utf8',
    );

    const config = await loadFleetConfig({ cwd: tempDir });
    assert.equal(config.crew.blocks[0].source, path.join(tempDir, 'config', 'blocks', 'bh.md'));
    assert.equal(
      config.crew.blocks[1].source,
      path.join(tempDir, 'config', 'blocks', `${os.hostname()}.md`),
    );
  });

  it('leaves {ensign} unresolved when no ensign is declared', async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  blocks:',
        '    - id: IDENTITY',
        '      source: config/blocks/{ensign}.md',
        'vessels: []',
      ].join('\n'),
      'utf8',
    );

    const config = await loadFleetConfig({ cwd: tempDir });
    assert.equal(
      config.crew.blocks[0].source,
      path.join(tempDir, 'config', 'blocks', '{ensign}.md'),
    );
  });

  it('sets isHostBlock flag for blocks with %host% placeholder', async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  blocks:',
        '    - id: SECURITY',
        '      source: config/security.md',
        '    - id: HOST',
        '      source: config/%host%.md',
        'vessels:',
        '  - name: app',
        '    remote: git@example.com:app.git',
        '    target: repos/app',
      ].join('\n'),
      'utf8',
    );

    const config = await loadFleetConfig({ cwd: tempDir });
    assert.equal(config.crew.blocks[0].isHostBlock, false);
    assert.equal(config.crew.blocks[1].isHostBlock, true);
  });

  it('rejects invalid block id (lowercase)', async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  blocks:',
        '    - id: security',
        '      source: config/security.md',
        'vessels:',
        '  - name: app',
        '    remote: git@example.com:app.git',
        '    target: repos/app',
      ].join('\n'),
      'utf8',
    );

    await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
  });

  it('rejects invalid block id with special characters', async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  blocks:',
        '    - id: SEC-URITY',
        '      source: config/security.md',
        'vessels:',
        '  - name: app',
        '    remote: git@example.com:app.git',
        '    target: repos/app',
      ].join('\n'),
      'utf8',
    );

    await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
  });

  it('rejects block entry missing source', async () => {
    const tempDir = await createTempDir();
    await writeFile(
      path.join(tempDir, '.fleet.yml'),
      [
        'crew:',
        '  blocks:',
        '    - id: SECURITY',
        'vessels:',
        '  - name: app',
        '    remote: git@example.com:app.git',
        '    target: repos/app',
      ].join('\n'),
      'utf8',
    );

    await assert.rejects(async () => loadFleetConfig({ cwd: tempDir }), FleetConfigError);
  });

  it('vessel-level block overrides fleet-level block with same id', () => {
    const merged = resolveCrewForVessel(
      {
        assistants: ['claude'],
        agents: [],
        commands: [],
        skills: [],
        cargo: {},
        logbooks: [],
        blocks: [{ id: 'SECURITY', source: '/fleet/config/security.md' }],
      },
      {
        blocks: [{ id: 'SECURITY', source: '/vessel/config/security.md' }],
      },
    );

    assert.equal(merged.blocks.length, 1);
    assert.equal(merged.blocks[0].source, '/vessel/config/security.md');
  });

  it('fleet-level block without vessel override is inherited', () => {
    const merged = resolveCrewForVessel(
      {
        assistants: ['claude'],
        agents: [],
        commands: [],
        skills: [],
        cargo: {},
        logbooks: [],
        blocks: [{ id: 'SECURITY', source: '/fleet/config/security.md' }],
      },
      {},
    );

    assert.equal(merged.blocks.length, 1);
    assert.equal(merged.blocks[0].id, 'SECURITY');
    assert.equal(merged.blocks[0].source, '/fleet/config/security.md');
  });
});

describe('vessel placeholder in crew instruction paths', () => {
  const templateManifest = [
    'crew:',
    '  agents: agents/agents',
    '  agents_md: agents/apps/{vessel}/AGENTS.md',
    '  claude_md: agents/apps/{vessel}/CLAUDE.md',
    'vessels:',
    '  - name: core',
    '    remote: git@example.com:org/core.git',
    '  - name: dogwatch',
    '    remote: git@example.com:org/dogwatch.git',
    '',
  ].join('\n');

  async function loadWithCrew(crewLines) {
    const tempDir = await createTempDir();
    await mkdir(path.join(tempDir, 'agents', 'agents'), { recursive: true });
    await writeFile(path.join(tempDir, '.fleet.yml'), crewLines, 'utf8');
    return { tempDir, config: await loadFleetConfig({ cwd: tempDir }) };
  }

  it('expands {vessel} per vessel from one fleet-level declaration', async () => {
    const { tempDir, config } = await loadWithCrew(templateManifest);

    const core = resolveCrewForVessel(config.crew, undefined, [], 'core');
    const dogwatch = resolveCrewForVessel(config.crew, undefined, [], 'dogwatch');

    assert.equal(core.agents_md, path.join(tempDir, 'agents', 'apps', 'core', 'AGENTS.md'));
    assert.equal(core.claude_md, path.join(tempDir, 'agents', 'apps', 'core', 'CLAUDE.md'));
    assert.equal(dogwatch.agents_md, path.join(tempDir, 'agents', 'apps', 'dogwatch', 'AGENTS.md'));
  });

  it('lets a vessel-level value override the template', async () => {
    const { tempDir, config } = await loadWithCrew(templateManifest);

    const merged = resolveCrewForVessel(
      config.crew,
      { agents_md: path.join(tempDir, 'docs', 'legacy-agents.md') },
      [],
      'core',
    );

    assert.equal(merged.agents_md, path.join(tempDir, 'docs', 'legacy-agents.md'));
  });

  it('ignores a fleet-level value that carries no placeholder', async () => {
    const { config } = await loadWithCrew(
      [
        'crew:',
        '  agents: agents/agents',
        '  agents_md: agents/AGENTS.md',
        'vessels:',
        '  - name: core',
        '    remote: git@example.com:org/core.git',
        '',
      ].join('\n'),
    );

    const merged = resolveCrewForVessel(config.crew, undefined, [], 'core');
    assert.equal(merged.agents_md, null);
  });

  it('rejects {vessel} outside a complete path segment', async () => {
    await assert.rejects(
      () =>
        loadWithCrew(
          [
            'crew:',
            '  agents: agents/agents',
            '  agents_md: agents/apps/AGENTS-{vessel}.md',
            'vessels:',
            '  - name: core',
            '    remote: git@example.com:org/core.git',
            '',
          ].join('\n'),
        ),
      (error) =>
        error instanceof FleetConfigError
        && /complete path segment/.test(error.message),
    );
  });

  it('rejects {vessel} in a vessel-level value', async () => {
    await assert.rejects(
      () =>
        loadWithCrew(
          [
            'crew:',
            '  agents: agents/agents',
            'vessels:',
            '  - name: core',
            '    remote: git@example.com:org/core.git',
            '    crew:',
            '      agents_md: agents/apps/{vessel}/AGENTS.md',
            '',
          ].join('\n'),
        ),
      (error) =>
        error instanceof FleetConfigError
        && /must not use \{vessel\}/.test(error.message),
    );
  });
});

describe('crew root derivation', () => {
  it('derives the crew root from a templated agents_md', () => {
    assert.equal(
      deriveCrewRootFromConfiguredPaths({ agents_md: '/work/agents/apps/{vessel}/AGENTS.md' }),
      '/work/agents',
    );
  });

  it('derives the crew root from directory conventions when agents_md is unset', () => {
    assert.equal(
      deriveCrewRootFromConfiguredPaths({ agents: ['/work/agents/agents'], agents_md: null }),
      '/work/agents',
    );
  });

  it('never derives the crew root from a per-vessel agents_md', () => {
    assert.equal(
      deriveCrewRootFromConfiguredPaths({ agents_md: '/work/agents/apps/core/AGENTS.md' }),
      null,
    );
  });
});

describe('crew resolution utilities', () => {
  it('parses assistant-suffixed and universal agent file names', () => {
    assert.deepEqual(parseAgentFileName('reviewer.opencode.md', ['claude', 'opencode']), {
      baseName: 'reviewer',
      assistant: 'opencode',
      unknownAssistant: null,
    });
    assert.deepEqual(parseAgentFileName('coder.md', ['claude', 'opencode']), {
      baseName: 'coder',
      assistant: null,
      unknownAssistant: null,
    });
    assert.deepEqual(parseAgentFileName('reviewer.unknown.md', ['claude', 'opencode']), {
      baseName: 'reviewer',
      assistant: null,
      unknownAssistant: 'unknown',
    });
  });

  it('merges fleet and vessel crew with vessel precedence', () => {
    const merged = resolveCrewForVessel(
      {
        assistants: ['claude', 'opencode'],
        agents: ['/fleet/agents/common', '/fleet/agents/shared'],
        commands: ['/fleet/commands'],
        skills: ['/fleet/skills/review', '/fleet/skills/qa'],
        cargo: { openspec: { source: '/fleet/openspec', target: 'openspec' }, backlog: { source: '/fleet/backlog', target: 'backlog' } },
        writable_paths: ['apps/{vessel}/skills/**', 'openspec/**'],
        logbooks: ['doc/research', 'doc/reviews'],
        coupled: [['core', 'dogwatch']],
        agents_md: '/fleet/apps/{vessel}/AGENTS.md',
      },
      {
        agents: ['/vessel/agents/override'],
        commands: ['/vessel/commands'],
        skills: ['/vessel/skills/review', '/vessel/skills/dev'],
        cargo: { openspec: { source: '/vessel/openspec', target: 'openspec' } },
        writable_paths: ['apps/{vessel}/docs/**'],
        logbooks: ['doc/reviews', 'doc/worklogs'],
        coupled: [['hawser-server', 'ci']],
        claude_md: '/vessel/CLAUDE.md',
      },
      ['claude'],
      'core',
    );

    assert.deepEqual(merged.assistants, ['claude']);
    assert.deepEqual(merged.agents, [
      '/vessel/agents/override',
      '/fleet/agents/common',
      '/fleet/agents/shared',
    ]);
    assert.deepEqual(merged.commands, ['/vessel/commands', '/fleet/commands']);
    assert.deepEqual(merged.skills, ['/vessel/skills/review', '/vessel/skills/dev', '/fleet/skills/review', '/fleet/skills/qa']);
    assert.deepEqual(merged.cargo, {
      openspec: { source: '/vessel/openspec', target: 'openspec' },
      backlog: { source: '/fleet/backlog', target: 'backlog' },
    });
    assert.deepEqual(merged.writable_paths, [
      'apps/{vessel}/docs/**',
      'apps/{vessel}/skills/**',
      'openspec/**',
    ]);
    assert.deepEqual(merged.logbooks, ['doc/research', 'doc/reviews', 'doc/worklogs']);
    assert.equal(merged.agents_md, '/fleet/apps/core/AGENTS.md');
    assert.equal(merged.claude_md, '/vessel/CLAUDE.md');
    assert.deepEqual(merged.coupled, [
      ['core', 'dogwatch'],
      ['ci', 'hawser-server'],
    ]);
  });

  it('merges and deduplicates coupled pairs from fleet and vessel crew', () => {
    const merged = resolveCrewForVessel(
      {
        assistants: ['claude'],
        coupled: [
          ['core', 'dogwatch'],
          ['core', 'lanyard'],
        ],
      },
      {
        coupled: [
          ['dogwatch', 'core'],
          ['ci', 'hawser-server'],
        ],
      },
    );

    assert.deepEqual(merged.coupled, [
      ['core', 'dogwatch'],
      ['core', 'lanyard'],
      ['ci', 'hawser-server'],
    ]);
  });
});
