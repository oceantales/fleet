import test from 'node:test';
import assert from 'node:assert/strict';
import { scopeEntries, scopeVessels, formatFleetStatusLines } from '../src/commands/status.js';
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
const vessels = entries.map((e) => e.vessel);
const manifestGraph = new Map([
  ['/work/.fleet.yml', ['/srv/lib/.fleet.yml']],
  ['/srv/lib/.fleet.yml', ['/srv/lib/tools/.fleet.yml']],
  ['/srv/lib/tools/.fleet.yml', []],
]);

test('scope by vessel name', () => {
  const scoped = scopeVessels(vessels, { targetArg: 'lib-app', cwd });
  assert.equal(scoped.length, 1);
  assert.equal(scoped[0].name, 'lib-app');
});

test('scope by manifest name (sourceName)', () => {
  const scoped = scopeVessels(vessels, { targetArg: 'lib', cwd });
  const names = scoped.map((e) => e.name).sort();
  assert.deepEqual(names, ['lib-app', 'lib-docs', 'tools-app']);
});

test('shared fleet scoping retains shadow vessels for non-status consumers', () => {
  const scoped = scopeVessels(
    [
      ...vessels,
      { name: 'shadow-support', source: '/srv/lib/.fleet.yml', sourceName: 'lib', shadow: true },
    ],
    { targetArg: 'lib', cwd },
  );

  assert(scoped.some((vessel) => vessel.name === 'shadow-support'));
});

test('scope by path to manifest', () => {
  const scoped = scopeVessels(vessels, { targetArg: '/srv/lib', cwd, manifestGraph });
  const names = scoped.map((e) => e.name).sort();
  assert.deepEqual(names, ['lib-app', 'lib-docs', 'tools-app']);
});

test('scope by root manifest includes descendants even when paths differ', () => {
  const scoped = scopeVessels(vessels, { targetArg: '/work', cwd, manifestGraph });
  const names = scoped.map((e) => e.name).sort();
  assert.deepEqual(names, ['lib-app', 'lib-docs', 'root-app', 'tools-app']);
});

test('scope by directory under root manifest', () => {
  const scoped = scopeVessels(vessels, { targetArg: '/work/apps', cwd, manifestGraph });
  const names = scoped.map((e) => e.name).sort();
  assert.deepEqual(names, ['lib-app', 'lib-docs', 'root-app', 'tools-app']);
});

test('scope errors when unknown', () => {
  assert.throws(
    () => scopeVessels(vessels, { targetArg: 'missing', cwd }),
    FleetConfigError,
  );
});

test('format respects scoped entries', () => {
  const scoped = scopeEntries(entries, { targetArg: 'lib', cwd });
  const lines = formatFleetStatusLines({ entries: scoped, showAll: true, showRebase: false, deep: false, styles, cwd });
  assert(lines.some((l) => l.includes('lib-app')));
});

test('scopeEntries keeps duplicate names isolated by source manifest', () => {
  const duplicateEntries = [
    {
      vessel: { name: 'agents', source: '/work/.fleet.yml' },
      summary: { isClean: true, sync: { isInSync: true }, branch: 'main' },
    },
    {
      vessel: { name: 'agents', source: '/srv/platform/.fleet.yml', sourceName: 'platform' },
      summary: { isClean: true, sync: { isInSync: true }, branch: 'main' },
    },
  ];
  const duplicateGraph = new Map([
    ['/work/.fleet.yml', ['/srv/platform/.fleet.yml']],
    ['/srv/platform/.fleet.yml', []],
  ]);

  const scoped = scopeEntries(duplicateEntries, {
    targetArg: '/srv/platform',
    cwd,
    manifestGraph: duplicateGraph,
  });

  assert.equal(scoped.length, 1);
  assert.equal(scoped[0].vessel.source, '/srv/platform/.fleet.yml');
});
