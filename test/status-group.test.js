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

  const lines = formatFleetStatusLines({ entries, showAll: false, showRebase: false, deep: false, styles, cwd });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /\.fleet\.yml: /);
  assert.match(lines[0], /attention: api|web/);

  const allLines = formatFleetStatusLines({ entries, showAll: true, showRebase: false, deep: false, styles, cwd });
  assert.equal(allLines.length, 2);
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

  const lines = formatFleetStatusLines({ entries, showAll: false, showRebase: false, deep: true, styles, cwd });
  assert(lines.length >= 2);
  assert(lines.some((l) => l.startsWith('  - ') && l.includes('web')));
  assert(!lines.some((l) => l.includes('api')));

  const allLines = formatFleetStatusLines({ entries, showAll: true, showRebase: false, deep: true, styles, cwd });
  assert(allLines.some((l) => l.includes('api')));
});

test('missing sub-fleet shows attention with counts', () => {
  const entries = [
    mkEntry({ name: 'api', source: '/work/.fleet.yml', status: 'missing' }),
    mkEntry({ name: 'ui', source: '/work/.fleet.yml', summary: { isClean: true, sync: { isInSync: true }, branch: 'main' } }),
  ];
  const lines = formatFleetStatusLines({ entries, showAll: false, showRebase: false, deep: false, styles, cwd });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /attention/);
});
