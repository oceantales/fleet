import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { formatFleetStatusLines } from '../src/commands/status.js';

const styles = {
  bold: (t) => t,
  green: (t) => t,
  yellow: (t) => t,
  red: (t) => t,
  cyan: (t) => t,
};

const cwd = '/work';

function mkEntry({ name, source, summary, status, error }) {
  return { vessel: { name, source }, summary, status, error };
}

test('aggregated fleets hide clean groups unless --all', () => {
  const entries = [
    mkEntry({
      name: 'api',
      source: '/work/.fleet.yml',
      summary: { isClean: true, sync: { isInSync: true }, branch: 'main' },
    }),
    mkEntry({
      name: 'web',
      source: '/work/.fleet.yml',
      summary: { isClean: false, sync: { isInSync: true }, branch: 'main', staged: 1, unstaged: 0 },
    }),
    mkEntry({
      name: 'shared',
      source: '/work/platform/.fleet.yml',
      summary: { isClean: true, sync: { isInSync: true }, branch: 'main' },
    }),
  ];

  const lines = formatFleetStatusLines({
    entries,
    showAll: false,
    showRebase: false,
    deep: false,
    styles,
    cwd,
    rootManifestPath: '/work/.fleet.yml',
  });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /web on main/);

  const allLines = formatFleetStatusLines({
    entries,
    showAll: true,
    showRebase: false,
    deep: false,
    styles,
    cwd,
    rootManifestPath: '/work/.fleet.yml',
  });
  assert.equal(allLines.length, 3);
});

test('deep mode expands vessels and respects --all', () => {
  const entries = [
    mkEntry({
      name: 'api',
      source: '/work/.fleet.yml',
      summary: { isClean: true, sync: { isInSync: true }, branch: 'main' },
    }),
    mkEntry({
      name: 'web',
      source: '/work/.fleet.yml',
      summary: { isClean: false, sync: { isInSync: false }, branch: 'main', staged: 0, unstaged: 1 },
    }),
  ];

  const lines = formatFleetStatusLines({
    entries,
    showAll: false,
    showRebase: false,
    deep: true,
    styles,
    cwd,
    rootManifestPath: '/work/.fleet.yml',
  });
  assert(lines.some((l) => l.includes('web')));
  assert(!lines.some((l) => l.includes('api')));

  const allLines = formatFleetStatusLines({
    entries,
    showAll: true,
    showRebase: false,
    deep: true,
    styles,
    cwd,
    rootManifestPath: '/work/.fleet.yml',
  });
  assert(allLines.some((l) => l.includes('api')));
});

test('deep mode keeps sub-fleet summary compact when entries are expanded', () => {
  const entries = [
    mkEntry({
      name: 'lib-api',
      source: '/work/lib/.fleet.yml',
      summary: { isClean: false, sync: { isInSync: false }, branch: 'main', staged: 1 },
    }),
    mkEntry({
      name: 'lib-docs',
      source: '/work/lib/.fleet.yml',
      summary: { isClean: true, sync: { isInSync: true }, branch: 'main' },
    }),
  ];

  const lines = formatFleetStatusLines({
    entries,
    showAll: false,
    showRebase: false,
    deep: true,
    styles,
    cwd,
    rootManifestPath: '/work/.fleet.yml',
  });

  assert.equal(lines.length, 2);
  assert.equal(lines[0], 'lib/.fleet.yml: 1/2 clean, 1 vessel needs attention');
  assert.match(lines[1], /^  - lib-api on main: dirty/);
});

test('missing sub-fleet shows attention with counts', () => {
  const entries = [
    mkEntry({ name: 'api', source: '/work/.fleet.yml', status: 'missing' }),
    mkEntry({ name: 'ui', source: '/work/.fleet.yml', summary: { isClean: true, sync: { isInSync: true }, branch: 'main' } }),
  ];
  const lines = formatFleetStatusLines({
    entries,
    showAll: false,
    showRebase: false,
    deep: false,
    styles,
    cwd,
    rootManifestPath: '/work/.fleet.yml',
  });
  assert(lines.some((l) => l.includes('missing')));
});

test('entries with error fallback to error status without crashing', () => {
  const entries = [
    mkEntry({ name: 'api', source: '/work/.fleet.yml', error: 'not a git repository' }),
  ];

  const lines = formatFleetStatusLines({
    entries,
    showAll: true,
    showRebase: false,
    deep: false,
    styles,
    cwd,
    rootManifestPath: '/work/.fleet.yml',
  });

  assert.equal(lines[0], 'api: failed to read status - not a git repository');
});

test('root fleet stays detailed while subfolder fleets aggregate', () => {
  const entries = [
    mkEntry({ name: 'root-app', source: '/work/.fleet.yml', summary: { isClean: false, sync: { isInSync: true }, branch: 'main', unstaged: 1, staged: 0 } }),
    mkEntry({ name: 'sub-app', source: '/work/sub/.fleet.yml', summary: { isClean: false, sync: { isInSync: false }, branch: 'main', staged: 1, unstaged: 0 } }),
  ];

  const lines = formatFleetStatusLines({
    entries,
    showAll: false,
    showRebase: false,
    deep: false,
    styles,
    cwd,
    rootManifestPath: '/work/.fleet.yml',
  });

  // Expect root fleet detailed (per-vessel) and aggregated line for sub fleet
  assert(lines.some((l) => l.includes('root-app')));
  assert(lines.some((l) => l.includes('sub/.fleet.yml')));
});

test('absolute sub-fleet still aggregates', () => {
  const entries = [
    mkEntry({ name: 'root-app', source: '/work/.fleet.yml', summary: { isClean: false, sync: { isInSync: true }, branch: 'main', staged: 1 } }),
    mkEntry({ name: 'lib-app', source: '/srv/lib/.fleet.yml', summary: { isClean: false, sync: { isInSync: false }, branch: 'main', staged: 1 } }),
  ];

  const lines = formatFleetStatusLines({
    entries,
    showAll: false,
    showRebase: false,
    deep: false,
    styles,
    cwd,
    rootManifestPath: '/work/.fleet.yml',
  });

  assert(lines.some((l) => l.includes('lib/.fleet.yml')));
  // root fleet detailed output should still include root-app
  assert(lines.some((l) => l.includes('root-app')));
});
