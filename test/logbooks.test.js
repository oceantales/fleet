import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { chmod, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { detectSearchTool, listLogbooks, searchLogbooks } from '../src/commands/logbooks.js';
import { loadFleetConfig } from '../src/lib/config.js';
import { resolveCrewForVessel } from '../src/lib/crew.js';
import { captureOutput, cleanupTempPaths, createTempDir } from './helpers/test-helpers.js';

afterEach(cleanupTempPaths);

test('resolves fleet and vessel logbooks together', () => {
  const merged = resolveCrewForVessel(
    { logbooks: ['doc/research', 'doc/reviews'] },
    { logbooks: ['doc/worklogs'] },
  );
  assert.deepEqual(merged.logbooks, ['doc/research', 'doc/reviews', 'doc/worklogs']);
});

test('list mode includes shadow vessels with existence indicators', async () => {
  const tempDir = await createTempDir('fleet-logbooks-');
  const vesselRoot = path.join(tempDir, 'api');
  await mkdir(path.join(vesselRoot, 'doc', 'research'), { recursive: true });

  const vessels = [
    {
      name: 'api',
      target: vesselRoot,
      source: path.join(tempDir, '.fleet.yml'),
      shadow: true,
    },
  ];

  const { logs } = await captureOutput(async () => {
    await listLogbooks(vessels, {
      fleetCrew: { logbooks: ['doc/research', 'doc/reviews'] },
    });
  });

  assert.equal(logs[0], 'api:');
  assert(logs.some((line) => line.includes('[exists] doc/research')));
  assert(logs.some((line) => line.includes('[missing] doc/reviews')));
});

test('search finds content across multiple vessels', async () => {
  const tempDir = await createTempDir('fleet-logbooks-');
  const apiRoot = path.join(tempDir, 'api');
  const webRoot = path.join(tempDir, 'web');
  await mkdir(path.join(apiRoot, 'doc', 'research'), { recursive: true });
  await mkdir(path.join(webRoot, 'doc', 'research'), { recursive: true });
  await writeFile(path.join(apiRoot, 'doc', 'research', 'auth.md'), 'OAuth2 token rotation\n', 'utf8');
  await writeFile(path.join(webRoot, 'doc', 'research', 'review.md'), 'OAuth2 integration review\n', 'utf8');

  const vessels = [
    { name: 'api', target: apiRoot, source: path.join(tempDir, '.fleet.yml') },
    { name: 'web', target: webRoot, source: path.join(tempDir, '.fleet.yml') },
  ];

  const { logs } = await captureOutput(async () => {
    await searchLogbooks(vessels, 'OAuth2', {
      fleetCrew: { logbooks: ['doc/research'] },
      searchTool: 'grep',
    });
  });

  assert(logs.some((line) => line.includes('api:doc/research/auth.md:1:OAuth2 token rotation')));
  assert(logs.some((line) => line.includes('web:doc/research/review.md:1:OAuth2 integration review')));
});

test('search respects vessel scope argument', async () => {
  const tempDir = await createTempDir('fleet-logbooks-');
  const apiRoot = path.join(tempDir, 'api');
  const webRoot = path.join(tempDir, 'web');
  await mkdir(path.join(apiRoot, 'doc', 'research'), { recursive: true });
  await mkdir(path.join(webRoot, 'doc', 'research'), { recursive: true });
  await writeFile(path.join(apiRoot, 'doc', 'research', 'api.md'), 'harbor query\n', 'utf8');
  await writeFile(path.join(webRoot, 'doc', 'research', 'web.md'), 'harbor query\n', 'utf8');

  const vessels = [
    { name: 'api', target: apiRoot, source: path.join(tempDir, '.fleet.yml') },
    { name: 'web', target: webRoot, source: path.join(tempDir, '.fleet.yml') },
  ];

  const { logs } = await captureOutput(async () => {
    await searchLogbooks(vessels, 'harbor query', {
      fleetCrew: { logbooks: ['doc/research'] },
      searchTool: 'grep',
      scope: 'api',
    });
  });

  assert(logs.some((line) => line.startsWith('api:')));
  assert(!logs.some((line) => line.startsWith('web:')));
});

test('search with no matches exits cleanly with message', async () => {
  const tempDir = await createTempDir('fleet-logbooks-');
  const apiRoot = path.join(tempDir, 'api');
  await mkdir(path.join(apiRoot, 'doc', 'research'), { recursive: true });
  await writeFile(path.join(apiRoot, 'doc', 'research', 'api.md'), 'no keyword here\n', 'utf8');

  const vessels = [{ name: 'api', target: apiRoot, source: path.join(tempDir, '.fleet.yml') }];

  const { logs } = await captureOutput(async () => {
    await searchLogbooks(vessels, 'does-not-exist', {
      fleetCrew: { logbooks: ['doc/research'] },
      searchTool: 'grep',
    });
  });

  assert.deepEqual(logs, ['No logbook matches found.']);
});

test('search warns when the search tool fails and includes stderr output', async () => {
  const tempDir = await createTempDir('fleet-logbooks-');
  const vesselRoot = path.join(tempDir, 'api');
  await mkdir(path.join(vesselRoot, 'doc', 'research'), { recursive: true });

  const toolPath = path.join(tempDir, 'failing-search');
  await writeFile(
    toolPath,
    ['#!/bin/sh', 'printf boom >&2', 'exit 2', ''].join('\n'),
    'utf8',
  );
  await chmod(toolPath, 0o755);

  const vessels = [{ name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }];

  const { warns } = await captureOutput(async () => {
    await searchLogbooks(vessels, 'anything', {
      fleetCrew: { logbooks: ['doc/research'] },
      searchTool: toolPath,
    });
  });

  assert.ok(warns.some((line) => line.includes('boom')));
  assert.ok(warns.some((line) => line.includes('search failed')));
});

test('search skips missing vessel targets with a notice', async () => {
  const tempDir = await createTempDir('fleet-logbooks-');
  const vesselRoot = path.join(tempDir, 'ghost');
  const vessels = [{ name: 'ghost', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') }];

  const { logs } = await captureOutput(async () => {
    await searchLogbooks(vessels, 'anything', {
      fleetCrew: { logbooks: ['doc/research'] },
      searchTool: 'grep',
    });
  });

  assert.ok(logs.some((line) => line.includes('[skip] ghost: not checked out')));
});

test('list mode uses included manifest crew context per vessel', async () => {
  const tempDir = await createTempDir('fleet-logbooks-');
  const childDir = path.join(tempDir, 'child');
  await mkdir(childDir, { recursive: true });

  await writeFile(
    path.join(childDir, 'fleet.yml'),
    [
      'crew:',
      '  logbooks:',
      '    - doc/child',
      'vessels:',
      '  - name: child-app',
      '    remote: git@example.com:child.git',
      '    target: repos/child',
    ].join('\n'),
    'utf8',
  );

  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    [
      'crew:',
      '  logbooks:',
      '    - doc/root',
      'includes:',
      '  - child/fleet.yml',
      'vessels:',
      '  - name: root-app',
      '    remote: git@example.com:root.git',
      '    target: repos/root',
    ].join('\n'),
    'utf8',
  );

  const fleet = await loadFleetConfig({ cwd: tempDir });
  const childVessel = fleet.vessels.find((vessel) => vessel.name === 'child-app');
  assert.ok(childVessel);

  const { logs } = await captureOutput(async () => {
    await listLogbooks([childVessel], {
      fleetCrew: fleet.crew,
      manifestGraph: fleet.manifestGraph,
      rootManifestPath: fleet.manifestPath,
    });
  });

  assert.equal(logs[0], 'child-app:');
  assert(logs.some((line) => line.includes('[missing] doc/child')));
  assert(!logs.some((line) => line.includes('doc/root')));
});

test('detectSearchTool falls back to grep when rg is unavailable', async () => {
  const originalPath = process.env.PATH;
  process.env.PATH = '';
  try {
    const tool = await detectSearchTool();
    assert.equal(tool, 'grep');
  } finally {
    process.env.PATH = originalPath;
  }
});
