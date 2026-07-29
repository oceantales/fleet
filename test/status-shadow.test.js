import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatFleetStatusLines,
  reportStatus,
  selectStatusVessels,
} from '../src/commands/status.js';

const cwd = '/work';
const rootManifestPath = '/work/.fleet.yml';
const styles = {
  bold: (text) => text,
  dim: (text) => text,
  green: (text) => text,
  yellow: (text) => text,
  red: (text) => text,
  cyan: (text) => text,
};

const summary = {
  clean: { isClean: true, sync: { isInSync: true }, branch: 'main' },
  dirty: {
    isClean: false,
    sync: { isInSync: true },
    branch: 'main',
    staged: 1,
    unstaged: 0,
  },
};

const vessels = [
  { name: 'ordinary-clean', source: rootManifestPath, shadow: false, state: 'clean' },
  { name: 'ordinary-dirty', source: rootManifestPath, shadow: false, state: 'dirty' },
  { name: 'shadow-clean', source: rootManifestPath, shadow: true, state: 'clean' },
  { name: 'shadow-dirty', source: rootManifestPath, shadow: true, state: 'dirty' },
];

function renderStatus({ withShadow = false, showAll = false, deep = false } = {}) {
  const selected = selectStatusVessels(vessels, {
    cwd,
    rootManifestPath,
    withShadow,
  });
  const entries = selected.map((vessel) => ({
    vessel,
    summary: summary[vessel.state],
  }));
  return formatFleetStatusLines({
    entries,
    showAll,
    showRebase: false,
    deep,
    styles,
    cwd,
    rootManifestPath,
    backlog: null,
  });
}

test('default status and --all hide shadows independently from cleanliness', () => {
  const defaultLines = renderStatus();
  assert.equal(defaultLines.length, 1);
  assert.match(defaultLines[0], /^ordinary-dirty on main: dirty \(1 staged\)/);

  const allLines = renderStatus({ showAll: true });
  assert.equal(allLines.length, 2);
  assert(allLines.some((line) => line.startsWith('ordinary-clean ')));
  assert(allLines.some((line) => line.startsWith('ordinary-dirty ')));
  assert(allLines.every((line) => !line.includes('shadow-')));
});

test('--with-shadow composes with attention filtering and --all', () => {
  const attentionLines = renderStatus({ withShadow: true });
  assert.equal(attentionLines.length, 2);
  assert(attentionLines.some((line) => line.startsWith('ordinary-dirty ')));
  assert(attentionLines.some((line) => line.startsWith('shadow-dirty ')));
  assert(attentionLines.every((line) => !line.includes('-clean ')));

  const allLines = renderStatus({ withShadow: true, showAll: true });
  assert.equal(allLines.length, 4);
  assert.deepEqual(
    allLines.map((line) => line.split(' ')[0]).sort(),
    ['ordinary-clean', 'ordinary-dirty', 'shadow-clean', 'shadow-dirty'],
  );
});

test('deep grouped totals and children use only the selected status working set', () => {
  const groupedVessels = [
    {
      name: 'visible-clean',
      source: '/work/support/.fleet.yml',
      sourceName: 'support',
      shadow: false,
      state: 'clean',
    },
    {
      name: 'hidden-dirty',
      source: '/work/support/.fleet.yml',
      sourceName: 'support',
      shadow: true,
      state: 'dirty',
    },
  ];

  const renderGroup = ({ withShadow, deep = false }) => {
    const selected = selectStatusVessels(groupedVessels, {
      cwd,
      rootManifestPath,
      withShadow,
    });
    return formatFleetStatusLines({
      entries: selected.map((vessel) => ({ vessel, summary: summary[vessel.state] })),
      showAll: true,
      showRebase: false,
      deep,
      styles,
      cwd,
      rootManifestPath,
      backlog: null,
    });
  };

  assert.deepEqual(renderGroup({ withShadow: false }), ['support: clean (1/1)']);

  const withShadowLines = renderGroup({ withShadow: true, deep: true });
  assert.equal(withShadowLines[0], 'support: 1/2 clean, 1 vessel needs attention');
  assert(withShadowLines.some((line) => line.includes('visible-clean')));
  assert(withShadowLines.some((line) => line.includes('hidden-dirty')));
});

test('an explicitly named shadow is visible while fleet and manifest scopes still hide shadows', () => {
  const scopedVessels = [
    {
      name: 'visible',
      source: '/work/support/.fleet.yml',
      sourceName: 'support',
      shadow: false,
    },
    {
      name: 'support-index',
      source: '/work/support/.fleet.yml',
      sourceName: 'support',
      shadow: true,
    },
  ];
  const manifestGraph = new Map([
    [rootManifestPath, ['/work/support/.fleet.yml']],
    ['/work/support/.fleet.yml', []],
  ]);

  assert.deepEqual(
    selectStatusVessels(scopedVessels, {
      targetArg: 'support-index',
      cwd,
      manifestGraph,
    }).map((vessel) => vessel.name),
    ['support-index'],
  );
  assert.deepEqual(
    selectStatusVessels(scopedVessels, {
      targetArg: 'support',
      cwd,
      manifestGraph,
    }).map((vessel) => vessel.name),
    ['visible'],
  );
  assert.deepEqual(
    selectStatusVessels(scopedVessels, {
      targetArg: '/work/support',
      cwd,
      manifestGraph,
    }).map((vessel) => vessel.name),
    ['visible'],
  );
});

test('hidden shadows are removed before repository, backlog, and crew inspection', { concurrency: false }, async () => {
  let targetReads = 0;
  const hiddenShadow = {
    name: 'support-index',
    source: rootManifestPath,
    shadow: true,
    get target() {
      targetReads += 1;
      throw new Error('hidden shadow was inspected');
    },
  };
  const originalLog = console.log;
  const lines = [];
  console.log = (...args) => lines.push(args.join(' '));

  try {
    await reportStatus([hiddenShadow], {
      rootManifestPath,
      showCrew: true,
      backlog: { mode: 'disabled', showSections: false },
    });
  } finally {
    console.log = originalLog;
  }

  assert.equal(targetReads, 0);
  assert.deepEqual(lines, []);
});
