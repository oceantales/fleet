import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeVesselPermissions,
  computeVesselPermissionsForVessel,
  deepMergePermissions,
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
  assert.deepEqual(permissions.opencode.edit, {
    '/fleet/apps/ci/**': 'deny',
    '../ci/**': 'deny',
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
