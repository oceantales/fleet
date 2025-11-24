import test from 'node:test';
import assert from 'node:assert/strict';
import { scopeEntries, formatFleetStatusLines } from '../src/commands/status.js';
import { FleetConfigError } from '../src/lib/config.js';

const styles = { bold: (t) => t, green: (t) => t, yellow: (t) => t, red: (t) => t, cyan: (t) => t };
const cwd = '/work';

const mk = (name, source, clean = true) => ({
  vessel: { name, source, sourceName: name === 'lib-app' ? 'lib' : undefined },
  summary: clean
    ? { isClean: true, sync: { isInSync: true }, branch: 'main' }
    : { isClean: false, sync: { isInSync: false }, branch: 'main', staged: 1 },
});

const entries = [
  mk('root-app', '/work/.fleet.yml'),
  mk('lib-app', '/srv/lib/.fleet.yml', false),
  mk('lib-docs', '/srv/lib/.fleet.yml'),
  mk('tools-app', '/srv/lib/tools/.fleet.yml'),
];

test('scope by vessel name', () => {
  const scoped = scopeEntries(entries, { targetArg: 'lib-app', cwd });
  assert.equal(scoped.length, 1);
  assert.equal(scoped[0].vessel.name, 'lib-app');
});

test('scope by manifest name (sourceName)', () => {
  const scoped = scopeEntries(entries, { targetArg: 'lib', cwd });
  const names = scoped.map((e) => e.vessel.name).sort();
  assert.deepEqual(names, ['lib-app', 'lib-docs', 'tools-app']);
});

test('scope by path to manifest', () => {
  const scoped = scopeEntries(entries, { targetArg: '/srv/lib', cwd });
  const names = scoped.map((e) => e.vessel.name).sort();
  assert.deepEqual(names, ['lib-app', 'lib-docs', 'tools-app']);
});

test('scope errors when unknown', () => {
  assert.throws(
    () => scopeEntries(entries, { targetArg: 'missing', cwd }),
    FleetConfigError,
  );
});

test('format respects scoped entries', () => {
  const scoped = scopeEntries(entries, { targetArg: 'lib', cwd });
  const lines = formatFleetStatusLines({ entries: scoped, showAll: true, showRebase: false, deep: false, styles, cwd });
  assert(lines.some((l) => l.includes('lib-app')));
});
