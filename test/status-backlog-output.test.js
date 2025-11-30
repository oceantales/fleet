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

function mkEntry(overrides) {
  return {
    vessel: { name: 'api', source: '/fleet/.fleet.yml' },
    summary: { isClean: false, sync: { isInSync: true }, branch: 'main', staged: 1, unstaged: 0 },
    ...overrides,
  };
}

test('formatFleetStatusLines appends backlog counts to vessel lines', () => {
  const entries = [
    mkEntry({
      backlog: { counts: { toDo: 2, inProgress: 1, done: 3 }, lines: ['To Do: a', 'In Progress: b'] },
    }),
  ];

  const lines = formatFleetStatusLines({
    entries,
    showAll: true,
    showRebase: false,
    deep: false,
    styles,
    cwd: '/fleet',
    rootManifestPath: '/fleet/.fleet.yml',
    backlog: { showSections: false },
  });

  assert.match(lines[0], /, 2 To Do, 1 In Progress, 3 Done$/);
  assert.equal(lines.length, 1);
});

test('formatFleetStatusLines shows approximate backlog placeholder', () => {
  const entries = [
    mkEntry({
      backlog: { placeholder: 6 },
    }),
  ];

  const lines = formatFleetStatusLines({
    entries,
    showAll: true,
    showRebase: false,
    deep: false,
    styles,
    cwd: '/fleet',
    rootManifestPath: '/fleet/.fleet.yml',
    backlog: { showSections: false },
  });

  assert.match(lines[0], /\(~6 tasks\)$/);
});

test('formatFleetStatusLines renders backlog output when enabled', () => {
  const entries = [
    mkEntry({
      backlog: { counts: { toDo: 1, inProgress: 0 }, lines: ['To Do: task-1'] },
    }),
  ];

  const lines = formatFleetStatusLines({
    entries,
    showAll: true,
    showRebase: false,
    deep: false,
    styles,
    cwd: '/fleet',
    rootManifestPath: '/fleet/.fleet.yml',
    backlog: { showSections: true },
  });

  assert.equal(lines.length, 2);
  assert.match(lines[1], /To Do: task-1/);
});

test('formatFleetStatusLines shows backlog warnings when fetch fails', () => {
  const entries = [
    mkEntry({
      backlog: { error: 'mock failure' },
    }),
  ];

  const lines = formatFleetStatusLines({
    entries,
    showAll: true,
    showRebase: false,
    deep: false,
    styles,
    cwd: '/fleet',
    rootManifestPath: '/fleet/.fleet.yml',
    backlog: { showSections: true },
  });

  assert.equal(lines.length, 2);
  assert.match(lines[1], /backlog unavailable: mock failure/);
});
