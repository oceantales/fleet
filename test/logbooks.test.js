import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { detectSearchTool, listLogbooks, searchLogbooks } from '../src/commands/logbooks.js';
import { resolveCrewForVessel } from '../src/lib/crew.js';

async function makeTempDir() {
  return mkdtemp(path.join(os.tmpdir(), 'fleet-logbooks-'));
}

async function captureOutput(run) {
  const logs = [];
  const warns = [];
  const originalLog = console.log;
  const originalWarn = console.warn;
  console.log = (...args) => {
    logs.push(args.join(' '));
  };
  console.warn = (...args) => {
    warns.push(args.join(' '));
  };

  try {
    await run();
  } finally {
    console.log = originalLog;
    console.warn = originalWarn;
  }

  return { logs, warns };
}

test('resolves fleet and vessel logbooks together', () => {
  const merged = resolveCrewForVessel(
    { logbooks: ['doc/research', 'doc/reviews'] },
    { logbooks: ['doc/worklogs'] },
  );
  assert.deepEqual(merged.logbooks, ['doc/research', 'doc/reviews', 'doc/worklogs']);
});

test('list mode shows logbooks with existence indicators', async () => {
  const tempDir = await makeTempDir();
  const vesselRoot = path.join(tempDir, 'api');
  await mkdir(path.join(vesselRoot, 'doc', 'research'), { recursive: true });

  const vessels = [
    { name: 'api', target: vesselRoot, source: path.join(tempDir, '.fleet.yml') },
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
  const tempDir = await makeTempDir();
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
  const tempDir = await makeTempDir();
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
  const tempDir = await makeTempDir();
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
