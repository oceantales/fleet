# Tests Review: move

**Branch:** `move`
**Base:** `origin/main`
**Date:** 2026-02-13
**Reviewer:** review-tests agent
**Model:** gpt-5.2-codex

---

## Test Execution Summary

**Status:** ✓ Passing
**Duration:** 1.52 seconds

**Test count:**
- Total: 134 tests
- Added: +0 tests
- Modified: 0 tests
- Passing: 134
- Failing: 0
- Pending: 0

---

## Summary

**Total findings:** 1
- Critical: 1 (no tests for new commands)
- Important: 0
- Minor: 0

**Key concerns:**
1. **No tests for new `reanchor` command** - completely untested new functionality
2. **No tests for new `transfer` command** - completely untested new functionality
3. No CLI-level tests for the new commands

---

## Missing Tests

### Finding 1: No tests for new `reanchor` command

**Location:** `src/commands/reanchor.js` (no corresponding test file)

**Functionality:** The new `reanchor` command moves a vessel's target location within a fleet manifest. It can optionally move the actual files from the old target to the new target.

**Why this matters:** This is new production code with zero test coverage. Any bugs in this code will only be discovered in production.

**Missing test scenarios:**
1. Happy path: reanchor a vessel's target path in manifest (without moving files)
2. Happy path: reanchor with --move flag to move actual files
3. Edge case: reanchor to same target (should be no-op or error)
4. Error path: vessel not found in manifest
5. Error path: missing required parameters
6. Error path: target directory already exists (when --move is used)
7. Error path: source target directory not found (when --move is used)

**Suggested test file:** `test/reanchor.test.js`

**Suggested tests:**
```javascript
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { reanchorVessel } from '../src/commands/reanchor.js';
import { loadFleetConfig } from '../src/lib/config.js';

test('reanchor updates vessel target in manifest', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-reanchor-'));
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(
    manifestPath,
    'vessels:\n  - name: api\n    remote: git@example.com:api.git\n    target: ./old-path\n',
    'utf8',
  );

  await reanchorVessel({
    manifestPath,
    vesselName: 'api',
    newTarget: './new-path',
    moveFiles: false,
  });

  const config = await loadFleetConfig({ cwd: tempDir });
  const vessel = config.vessels.find(v => v.name === 'api');
  assert.equal(vessel.target, './new-path');
});

test('reanchor with --move moves files', async () => {
  // Test file movement
});

test('reanchor errors on missing vessel', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-reanchor-'));
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n');

  await assert.rejects(
    () => reanchorVessel({ manifestPath, vesselName: 'none', newTarget: './x' }),
    /not found/i
  );
});
```

**Category:** Critical

---

### Finding 2: No tests for new `transfer` command

**Location:** `src/commands/transfer.js` (no corresponding test file)

**Functionality:** The new `transfer` command transfers a vessel from the current fleet to another fleet manifest. It removes the vessel from the source manifest and adds it to the target manifest.

**Why this matters:** This is new production code with zero test coverage. Complex multi-manifest operations are prone to edge cases and bugs.

**Missing test scenarios:**
1. Happy path: transfer vessel to existing target manifest
2. Happy path: transfer with new target override
3. Happy path: transfer with --move flag to move files
4. Edge case: transfer to non-existent target manifest (creates new manifest)
5. Error path: vessel not found in source manifest
6. Error path: vessel already exists in target manifest
7. Error path: missing required parameters
8. Error path: target directory already exists (when --move is used)

**Suggested test file:** `test/transfer.test.js`

**Suggested tests:**
```javascript
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { transferVessel } from '../src/commands/transfer.js';
import { loadFleetConfig } from '../src/lib/config.js';

test('transfer removes vessel from source and adds to target', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-transfer-'));
  const sourceManifest = path.join(tempDir, '.fleet.yml');
  const targetManifest = path.join(tempDir, 'other', '.fleet.yml');
  await mkdir(path.join(tempDir, 'other'), { recursive: true });
  await writeFile(sourceManifest, 'vessels:\n  - name: api\n    remote: git@example.com:api.git\n    target: ./api\n');
  await writeFile(targetManifest, 'vessels: []\n');

  await transferVessel({
    sourceManifestPath: sourceManifest,
    vesselName: 'api',
    targetManifestPath: targetManifest,
    newTarget: null,
    moveFiles: false,
  });

  const sourceConfig = await loadFleetConfig({ cwd: tempDir });
  assert.equal(sourceConfig.vessels.length, 0);

  const targetConfig = await loadFleetConfig({ cwd: path.join(tempDir, 'other') });
  assert.equal(targetConfig.vessels.length, 1);
  assert.equal(targetConfig.vessels[0].name, 'api');
});

test('transfer errors when vessel exists in target', async () => {
  // Test duplicate vessel handling
});
```

**Category:** Critical

---

## Recommendations

### Critical (Must Fix)
1. **Add tests for `reanchor` command** - New functionality needs test coverage before merging. Create `test/reanchor.test.js` following the patterns in `test/abandon.test.js` and `test/add.test.js`.

2. **Add tests for `transfer` command** - New functionality needs test coverage before merging. Create `test/transfer.test.js` following similar patterns.

### Important (Should Fix)
- None identified

### Minor (Nice to Have)
- Consider adding CLI-level tests in `test/cli.test.js` for the new `reanchor` and `transfer` commands (similar to existing help text tests)

### Not Needed
- The existing tests are well-structured and follow good patterns - no changes needed there

**Overall assessment:** Tests are missing for new functionality - must add tests before merging

**Estimated effort to address:** 1-2 hours to write comprehensive tests for both commands

---

## Notes

The existing test suite is well-structured:
- Uses Node.js built-in test runner
- Creates temp directories for isolation
- Tests error paths alongside happy paths
- Follows consistent patterns across test files

The new commands should follow the same testing patterns. Both `reanchor` and `transfer` have similar complexity to existing commands like `abandon` and `add`, so the test coverage should be comparable.
