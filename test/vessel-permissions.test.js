import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeVesselPermissions,
  computeVesselPermissionsForVessel,
  buildCoupledMap,
  deepMergePermissions,
  filterTopologyWithExplicitAllows,
} from '../src/lib/vessel-permissions.js';

test('computeVesselPermissions grants sibling read access and denies non-coupled edits', () => {
  const vessels = [
    { name: 'core', target: '/fleet/apps/core' },
    { name: 'dogwatch', target: '/fleet/apps/dogwatch' },
    { name: 'ci', target: '/fleet/apps/ci' },
  ];

  const permissions = computeVesselPermissions(vessels, [['core', 'dogwatch']]);

  assert.deepEqual(permissions.opencode.external_directory, {
    '/fleet/apps/ci/**': 'allow',
    '/fleet/apps/core/**': 'allow',
    '/fleet/apps/dogwatch/**': 'allow',
    '../ci/**': 'allow',
    '../core/**': 'allow',
    '../dogwatch/**': 'allow',
  });
  // Aggregated view: ci is denied from core+dogwatch, core+dogwatch are denied
  // from ci (which is not coupled with them). The aggregated union is lossy —
  // a vessel can appear in both allow and deny when different source vessels
  // disagree. Per-vessel configs (computeVesselPermissionsForVessel) are
  // authoritative; this aggregated function is used for the shared cargo file.
  assert.deepEqual(permissions.opencode.edit, {
    '/fleet/apps/ci/**': 'deny',
    '/fleet/apps/core/**': 'deny',
    '/fleet/apps/dogwatch/**': 'deny',
    '../ci/**': 'deny',
    '../core/**': 'deny',
    '../dogwatch/**': 'deny',
  });
});

test('computeVesselPermissions denies edit for all vessels when coupled is absent', () => {
  const vessels = [
    { name: 'core', target: '/fleet/apps/core' },
    { name: 'dogwatch', target: '/fleet/apps/dogwatch' },
  ];

  const permissions = computeVesselPermissions(vessels, []);
  assert.deepEqual(permissions.opencode.edit, {
    '/fleet/apps/core/**': 'deny',
    '/fleet/apps/dogwatch/**': 'deny',
    '../core/**': 'deny',
    '../dogwatch/**': 'deny',
  });
});

test('caller pre-filters outlier vessels before passing to computeVesselPermissions', () => {
  // The caller (injectVesselPermissions in muster.js) is responsible for
  // filtering out-of-tree vessels before calling computeVesselPermissions.
  // This test verifies that pre-filtering has the expected effect.
  const allVessels = [
    { name: 'core', target: '/fleet/apps/core' },
    { name: 'dogwatch', target: '/fleet/apps/dogwatch' },
    { name: 'passwords', target: '/home/t/passwords' }, // outlier — caller excludes this
  ];

  // Simulate what the caller does: filter to in-tree vessels only
  const inTreeVessels = allVessels.filter((v) => v.target.startsWith('/fleet'));

  const permissions = computeVesselPermissions(inTreeVessels, []);
  assert.deepEqual(permissions.opencode.external_directory, {
    '/fleet/apps/core/**': 'allow',
    '/fleet/apps/dogwatch/**': 'allow',
    '../core/**': 'allow',
    '../dogwatch/**': 'allow',
  });
  assert.deepEqual(permissions.opencode.edit, {
    '/fleet/apps/core/**': 'deny',
    '/fleet/apps/dogwatch/**': 'deny',
    '../core/**': 'deny',
    '../dogwatch/**': 'deny',
  });
});

test('computeVesselPermissions computes relative paths for non-standard layouts', () => {
  const vessels = [
    { name: 'architecture', target: '/fleet' },
    { name: 'core', target: '/fleet/apps/core' },
  ];

  const permissions = computeVesselPermissions(vessels, []);
  assert.equal(permissions.opencode.external_directory['../../**'], 'allow');
  assert.equal(permissions.opencode.external_directory['/fleet/**'], 'allow');
  assert.equal(permissions.opencode.external_directory['apps/core/**'], 'allow');
  assert.equal(permissions.opencode.external_directory['/fleet/apps/core/**'], 'allow');
});

test('computeVesselPermissions outputs Claude allow/deny entries', () => {
  const vessels = [
    { name: 'core', target: '/fleet/apps/core' },
    { name: 'dogwatch', target: '/fleet/apps/dogwatch' },
    { name: 'ci', target: '/fleet/apps/ci' },
  ];

  const permissions = computeVesselPermissions(vessels, [['core', 'dogwatch']]);
  assert.ok(permissions.claude.allow.includes('Read(../ci/**)'));
  assert.ok(permissions.claude.allow.includes('Edit(../core/**)'));
  assert.ok(permissions.claude.allow.includes('Write(../dogwatch/**)'));
  assert.ok(permissions.claude.deny.includes('Edit(../ci/**)'));
  assert.ok(permissions.claude.deny.includes('MultiEdit(../ci/**)'));
});

test('computeVesselPermissionsForVessel emits relative and absolute OpenCode topology', () => {
  const vessels = [
    { name: 'core', target: '/fleet/apps/core' },
    { name: 'dogwatch', target: '/fleet/apps/dogwatch' },
  ];

  const permissions = computeVesselPermissionsForVessel(vessels[0], vessels, []);
  assert.deepEqual(permissions.opencode.external_directory, {
    '/fleet/apps/dogwatch/**': 'allow',
    '../dogwatch/**': 'allow',
  });
  assert.deepEqual(permissions.opencode.edit, {
    '/fleet/apps/dogwatch/**': 'deny',
    '../dogwatch/**': 'deny',
  });
});

test('computeVesselPermissions is idempotent for identical inputs', () => {
  const vessels = [
    { name: 'core', target: '/fleet/apps/core' },
    { name: 'dogwatch', target: '/fleet/apps/dogwatch' },
  ];

  const first = computeVesselPermissions(vessels, [['core', 'dogwatch']]);
  const second = computeVesselPermissions(vessels, [['core', 'dogwatch']]);
  assert.deepEqual(first, second);
});

test('deepMergePermissions overwrites scalar with object when types differ', () => {
  const existing = { foo: 'bar' };
  const computed = { foo: { nested: true } };
  const merged = deepMergePermissions(existing, computed);
  assert.deepEqual(merged.foo, { nested: true });
});

test('buildCoupledMap returns per-vessel adjacency sets', () => {
  const vessels = [
    { name: 'core', target: '/fleet/apps/core' },
    { name: 'agents', target: '/fleet/apps/agents' },
    { name: 'lanyard', target: '/fleet/apps/lanyard' },
    { name: 'dogwatch', target: '/fleet/apps/dogwatch' },
  ];

  const coupled = [
    ['core', 'agents'],
    ['core', 'lanyard'],
    ['core', 'dogwatch'],
  ];

  const map = buildCoupledMap(vessels, coupled);
  assert.ok(map.get('core').has('agents'));
  assert.ok(map.get('core').has('lanyard'));
  assert.ok(map.get('core').has('dogwatch'));
  assert.ok(map.get('agents').has('core'));
  // agents should NOT be coupled with lanyard or dogwatch
  assert.ok(!map.get('agents').has('lanyard'));
  assert.ok(!map.get('agents').has('dogwatch'));
  assert.ok(!map.get('lanyard').has('agents'));
  assert.ok(!map.get('dogwatch').has('agents'));
});

test('coupled groups do not leak access across groups', () => {
  // Regression test: previously all coupled names were flattened into a single
  // Set, so membership in ANY group granted write access from ALL vessels.
  const vessels = [
    { name: 'hawser-server', target: '/fleet/apps/hawser-server' },
    { name: 'agents', target: '/fleet/apps/agents' },
    { name: 'core', target: '/fleet/apps/core' },
    { name: 'lanyard', target: '/fleet/apps/lanyard' },
    { name: 'dogwatch', target: '/fleet/apps/dogwatch' },
  ];

  // Group 1: hawser-server + agents + core  (produces pairs: hawser-server/agents, hawser-server/core, agents/core)
  // Group 2: core + lanyard               (produces pairs: core/lanyard)
  // Group 3: core + dogwatch             (produces pairs: core/dogwatch)
  const coupled = [
    ['hawser-server', 'agents'],
    ['hawser-server', 'core'],
    ['agents', 'core'],
    ['core', 'lanyard'],
    ['core', 'dogwatch'],
  ];

  // lanyard's perspective: should have write to core only, NOT to agents
  const lanyardPerms = computeVesselPermissionsForVessel(
    vessels[3], // lanyard
    vessels,
    coupled,
  );
  assert.ok(
    lanyardPerms.claude.allow.includes('Edit(../core/**)'),
    'lanyard should have write access to core (same group)',
  );
  assert.ok(
    lanyardPerms.claude.deny.includes('Edit(../agents/**)'),
    'lanyard must NOT have write access to agents (different group)',
  );
  assert.ok(
    lanyardPerms.claude.deny.includes('Edit(../hawser-server/**)'),
    'lanyard must NOT have write access to hawser-server (different group)',
  );

  // agents' perspective: should have write to hawser-server and core, NOT to lanyard/dogwatch
  const agentsPerms = computeVesselPermissionsForVessel(
    vessels[1], // agents
    vessels,
    coupled,
  );
  assert.ok(
    agentsPerms.claude.allow.includes('Edit(../hawser-server/**)'),
    'agents should have write access to hawser-server (same group)',
  );
  assert.ok(
    agentsPerms.claude.allow.includes('Edit(../core/**)'),
    'agents should have write access to core (same group)',
  );
  assert.ok(
    agentsPerms.claude.deny.includes('Edit(../lanyard/**)'),
    'agents must NOT have write access to lanyard (different group)',
  );
  assert.ok(
    agentsPerms.claude.deny.includes('Edit(../dogwatch/**)'),
    'agents must NOT have write access to dogwatch (different group)',
  );
});

test('deepMergePermissions merges objects and union-deduplicates arrays', () => {
  const existing = {
    permissions: {
      allow: ['Read(./**)'],
      deny: ['Write(./**)'],
    },
    permission: {
      external_directory: {
        '~/.config/opencode/skills/**': 'allow',
      },
    },
  };
  const computed = {
    permissions: {
      allow: ['Read(./**)', 'Read(../core/**)'],
    },
    permission: {
      external_directory: {
        '../core/**': 'allow',
      },
    },
  };

  const merged = deepMergePermissions(existing, computed);
  assert.deepEqual(merged.permissions.allow, ['Read(./**)', 'Read(../core/**)']);
  assert.deepEqual(merged.permission.external_directory, {
    '~/.config/opencode/skills/**': 'allow',
    '../core/**': 'allow',
  });
});

// filterTopologyWithExplicitAllows tests

test('filterTopologyWithExplicitAllows suppresses topology edit deny when per-app allows same pattern', () => {
  const topology = {
    opencode: {
      external_directory: { '../agents/**': 'allow', '/fleet/apps/agents/**': 'allow' },
      edit: { '../agents/**': 'deny', '/fleet/apps/agents/**': 'deny', '../ci/**': 'deny', '/fleet/apps/ci/**': 'deny' },
    },
    claude: {
      allow: ['Read(../agents/**)', 'Read(../ci/**)'],
      deny: ['Edit(../agents/**)', 'Write(../agents/**)', 'MultiEdit(../agents/**)', 'Edit(../ci/**)', 'Write(../ci/**)', 'MultiEdit(../ci/**)'],
    },
  };

  const mergedAgents = {
    edit: { '../agents/**': 'allow' },
  };

  const filtered = filterTopologyWithExplicitAllows(topology, mergedAgents, '/fleet/apps/lanyard');

  // The ../agents/** deny should be removed (both relative and absolute)
  assert.equal(filtered.opencode.edit['../agents/**'], undefined);
  assert.equal(filtered.opencode.edit['/fleet/apps/agents/**'], undefined);

  // The ../ci/** deny should remain (not overridden by per-app allow)
  assert.equal(filtered.opencode.edit['../ci/**'], 'deny');
  assert.equal(filtered.opencode.edit['/fleet/apps/ci/**'], 'deny');

  // external_directory entries should be untouched
  assert.equal(filtered.opencode.external_directory['../agents/**'], 'allow');
  assert.equal(filtered.opencode.external_directory['/fleet/apps/agents/**'], 'allow');

  // Claude deny entries for agents should be removed
  assert.ok(!filtered.claude.deny.includes('Edit(../agents/**)'));
  assert.ok(!filtered.claude.deny.includes('Write(../agents/**)'));
  assert.ok(!filtered.claude.deny.includes('MultiEdit(../agents/**)'));

  // Claude deny entries for ci should remain
  assert.ok(filtered.claude.deny.includes('Edit(../ci/**)'));
  assert.ok(filtered.claude.deny.includes('Write(../ci/**)'));

  // Claude allow entries should be untouched
  assert.ok(filtered.claude.allow.includes('Read(../agents/**)'));
});

test('filterTopologyWithExplicitAllows returns topology unchanged when no explicit allows exist', () => {
  const topology = {
    opencode: {
      external_directory: { '../agents/**': 'allow' },
      edit: { '../agents/**': 'deny' },
    },
    claude: {
      allow: ['Read(../agents/**)'],
      deny: ['Edit(../agents/**)', 'Write(../agents/**)', 'MultiEdit(../agents/**)'],
    },
  };

  // No edit allows — only denies
  const mergedAgents = { edit: { '*.env': 'deny' } };
  const filtered = filterTopologyWithExplicitAllows(topology, mergedAgents, '/fleet/apps/lanyard');
  assert.equal(filtered, topology, 'should return the same object reference when nothing to filter');
});

test('filterTopologyWithExplicitAllows does not mutate the original topology', () => {
  const topology = {
    opencode: {
      external_directory: { '../agents/**': 'allow' },
      edit: { '../agents/**': 'deny', '/fleet/apps/agents/**': 'deny' },
    },
    claude: {
      allow: ['Read(../agents/**)'],
      deny: ['Edit(../agents/**)', 'Write(../agents/**)'],
    },
  };

  const mergedAgents = { edit: { '../agents/**': 'allow' } };
  filterTopologyWithExplicitAllows(topology, mergedAgents, '/fleet/apps/lanyard');

  // Original topology must be untouched
  assert.equal(topology.opencode.edit['../agents/**'], 'deny');
  assert.equal(topology.opencode.edit['/fleet/apps/agents/**'], 'deny');
  assert.ok(topology.claude.deny.includes('Edit(../agents/**)'));
});
