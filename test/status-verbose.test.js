import test from 'node:test';
import assert from 'node:assert/strict';
import { formatFleetStatusLines } from '../src/commands/status.js';

const styles = {
  bold: (t) => t,
  green: (t) => t,
  yellow: (t) => t,
  red: (t) => t,
  cyan: (t) => t,
};

test('verbose status adds target and remote lines for detailed output', () => {
  const lines = formatFleetStatusLines({
    entries: [
      {
        vessel: {
          name: 'api',
          source: '/work/.fleet.yml',
          target: '/repos/api',
          remote: 'git@example.com:org/api.git',
        },
        summary: { isClean: true, branch: 'main' },
      },
    ],
    showAll: true,
    showRebase: false,
    verbose: true,
    deep: false,
    styles,
    cwd: '/work',
    rootManifestPath: '/work/.fleet.yml',
    backlog: null,
  });

  assert.deepEqual(lines, [
    'api on main: clean',
    '    target: /repos/api',
    '    remote: git@example.com:org/api.git',
  ]);
});

test('verbose status adds indented details in deep grouped output', () => {
  const lines = formatFleetStatusLines({
    entries: [
      {
        vessel: {
          name: 'lib-api',
          source: '/work/lib/.fleet.yml',
          target: '/repos/lib-api',
          remote: 'git@example.com:org/lib-api.git',
        },
        summary: { isClean: true, branch: 'main' },
      },
    ],
    showAll: true,
    showRebase: false,
    verbose: true,
    deep: true,
    styles,
    cwd: '/work',
    rootManifestPath: '/work/.fleet.yml',
    backlog: null,
  });

  assert.equal(lines[0], 'lib/.fleet.yml: clean (1/1)');
  assert.equal(lines[1], '  - lib-api on main: clean');
  assert.equal(lines[2], '        target: /repos/lib-api');
  assert.equal(lines[3], '        remote: git@example.com:org/lib-api.git');
});

test('verbose status prints details for missing vessels', () => {
  const lines = formatFleetStatusLines({
    entries: [
      {
        vessel: {
          name: 'missing-api',
          source: '/work/.fleet.yml',
          target: '/repos/missing-api',
          remote: 'git@example.com:org/missing-api.git',
        },
        status: 'missing',
      },
    ],
    showAll: true,
    showRebase: false,
    verbose: true,
    deep: false,
    styles,
    cwd: '/work',
    rootManifestPath: '/work/.fleet.yml',
    backlog: null,
  });

  assert.equal(lines[0], 'missing-api: missing (not cloned)');
  assert.equal(lines[1], '    target: /repos/missing-api');
  assert.equal(lines[2], '    remote: git@example.com:org/missing-api.git');
});
