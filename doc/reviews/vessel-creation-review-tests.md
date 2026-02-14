# Tests Review: vessel-creation

**Branch:** `vessel-creation`
**Base:** `origin/main`
**Date:** 2026-02-14
**Reviewer:** review-tests agent
**Model:** gpt-5.2-codex

---

## Test Execution Summary

**Status:** ✓ Passing
**Duration:** 1.5 seconds
**Coverage:** No coverage tool configured

**Test count:**
- Total: 153 tests
- Added: 0 tests
- Modified: 0 tests
- Passing: 153
- Failing: 0
- Pending: 0

---

## Summary

**Total findings:** 4
- Critical: 1
- Important: 2
- Minor: 1

**Key concerns:**
1. **No tests for `--launch` functionality** - New feature creating vessels with GitHub/GitLab remotes has zero test coverage
2. Missing error handling tests for `launchVessel` provider failures
3. No edge case tests for path resolution in launch flow
4. Test file organization could be improved with dedicated describe blocks

---

## Missing Tests

### Finding 1: No tests for `--launch` feature (Critical)

**Location:** `src/commands/acquire.js` (launchVessel function, lines 50-132)

**Functionality:** New feature that creates a new vessel with a local git repo, then optionally creates a remote repository on GitHub or GitLab using `glab` or `gh` CLI tools.

**Why this matters:** This is the primary new feature in the vessel-creation branch. Without tests, there's no confidence the feature works correctly or continues working as the codebase evolves.

**Missing test scenarios:**
1. **Happy path - GitHub launch**: `fleet acquire --launch my-vessel --provider github`
2. **Happy path - GitLab launch**: `fleet acquire --launch my-vessel --provider gitlab`
3. **Launch with custom target path**: `fleet acquire --launch my-vessel /path/to/target`
4. **Launch with private repo (default)**: Verify `isPrivate: true` defaults correctly
5. **Launch with public repo**: `fleet acquire --launch my-vessel --public`
6. **Launch with custom default branch**: `fleet acquire --launch my-vessel --defaultBranch develop`
7. **Launch errors when name is missing**: `fleet acquire --launch` without name
8. **Launch errors on unknown provider**: `fleet acquire --launch my-vessel --provider invalid`

**Suggested test file:** `test/acquire-launch.test.js`

**Suggested tests:**
```javascript
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { acquireVessel } from '../src/commands/acquire.js';

async function createTempDir(prefix = 'fleet-launch-') {
  return mkdtemp(path.join(os.tmpdir(), prefix));
}

test('launch creates local git repo with README', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, 'vessels: []\n', 'utf8');

  await acquireVessel({
    manifestPath,
    existingVessels: [],
    name: 'new-vessel',
    launch: { provider: null },
  });

  const after = await loadFleetConfig({ cwd: tempDir });
  const vessel = after.vessels.find((v) => v.name === 'new-vessel');
  assert.ok(vessel);
  assert.ok(vessel.target);
  
  const readmePath = path.join(vessel.target, 'README.md');
  const readme = await readFile(readmePath, 'utf8');
  assert.match(readme, /# new-vessel/);
});

test('launch errors without name', async () => {
  await assert.rejects(
    () => acquireVessel({
      manifestPath: '/tmp/test/.fleet.yml',
      existingVessels: [],
      launch: { provider: null },
    }),
    /Vessel name is required/
  );
});
```

**Category:** Critical

---

## Coverage Gaps

### Finding 2: No error path tests for provider CLI failures

**Location:** `src/commands/acquire.js:74-116`

**Test file:** `test/acquire.test.js` (no corresponding tests)

**Current coverage:** None

**Missing scenarios:**

#### Scenario A: GitHub CLI not installed
```javascript
test('launch --github errors when gh CLI missing', async () => {
  // Mock commandExists to return false
  await assert.rejects(
    () => acquireVessel({ ... }),
    /gh CLI is not installed/
  );
});
```

#### Scenario B: GitLab CLI not installed
```javascript
test('launch --gitlab errors when glab CLI missing', async () => {
  await assert.rejects(
    () => acquireVessel({ ... }),
    /glab CLI is not installed/
  );
});
```

#### Scenario C: Provider repo creation fails
```javascript
test('launch --github propagates glab errors', async () => {
  await assert.rejects(
    () => acquireVessel({ ... }),
    /Failed to create GitHub repo/
  );
});
```

**Why this matters:** Users will encounter these errors in production. Without tests, error messages may be unclear or the feature may fail silently.

**Learning:** High line coverage doesn't mean comprehensive testing. Test behavior and edge cases.

**Category:** Important

---

### Finding 3: Edge cases not tested in path resolution

**Location:** `src/commands/acquire.js:50-58`

**Test file:** `test/acquire.test.js` (no corresponding tests)

**Missing scenarios:**

#### Scenario A: Absolute vs relative target paths
```javascript
test('launch handles absolute target path', async () => {
  await acquireVessel({
    manifestPath,
    existingVessels: [],
    name: 'vessel',
    launch: { target: '/absolute/path' },
  });
  // Verify target is absolute
});

test('launch handles relative target path', async () => {
  await acquireVessel({
    manifestPath,
    existingVessels: [],
    name: 'vessel',
    launch: { target: 'relative/path' },
  });
  // Verify target is resolved relative to manifest dir
});
```

#### Scenario B: Target directory already exists
```javascript
test('launch skips creation when target exists', async () => {
  // Create target directory beforehand
  await acquireVessel({ ... });
  // Verify no error, existing dir preserved
});
```

**Why this matters:** Path handling bugs can cause data loss or unexpected behavior.

**Category:** Important

---

## Test Quality Issues

### Finding 4: acquire.test.js lacks structured describe blocks

**Location:** `test/acquire.test.js`

**Issue:** Tests are flat, making it harder to understand test organization and find related tests.

**Anti-pattern:** Flat test structure
- No describe() blocks grouping related functionality
- All tests at top level

**Current test:**
```javascript
test('acquire adds by remote URL', { concurrency: false }, async () => {
  // ...
});

test('acquire honors explicit --name for vessel entries', { concurrency: false }, async () => {
  // ...
});

// 7 more flat tests
```

**Better approach:**
```javascript
describe('acquireVessel', () => {
  describe('with remote URL', () => {
    test('adds by remote URL', { concurrency: false }, async () => {
      // ...
    });
  });

  describe('with --name', () => {
    test('honors explicit name for vessel entries', { concurrency: false }, async () => {
      // ...
    });
  });

  describe('with local repo', () => {
    test('captures existing local repo', { concurrency: false }, async () => {
      // ...
    });
  });

  describe('with --fleet', () => {
    test('adds sub-fleet include', { concurrency: false }, async () => {
      // ...
    });
    // ...
  });
});
```

**Why this better:**
- Easier to navigate and find related tests
- Clearer test organization
- Better failure messages (shows which group failed)

**Category:** Minor

---

## Positive Test Practices

### Strength 1: Good use of temp directories

**Location:** `test/acquire.test.js:10-12`

**What's done well:** Tests create isolated temp directories, ensuring test independence.

**Example:**
```javascript
async function createTempDir(prefix = 'fleet-acquire-') {
  return mkdtemp(path.join(os.tmpdir(), prefix));
}
```

**Why this is good:**
- Tests don't interfere with each other
- No shared mutable state
- Cleanup happens automatically when temp dir is unmounted

**Learning:** Isolated test setup prevents flaky tests and race conditions.

---

### Strength 2: Appropriate use of concurrency control

**Location:** All tests in `test/acquire.test.js`

**What's done well:** Tests disable concurrency where needed (`{ concurrency: false }`).

**Example:**
```javascript
test('acquire adds by remote URL', { concurrency: false }, async () => {
```

**Why this is good:**
- Prevents race conditions when tests manipulate filesystem
- Ensures reliable test execution

**Learning:** Know when to disable test parallelism for filesystem operations.

---

### Strength 3: Good error path testing for sub-fleet operations

**Location:** `test/acquire.test.js:101-137`

**What's done well:** Tests verify error handling for duplicate includes and missing manifests.

**Example:**
```javascript
test('acquire --fleet rejects duplicate include', { concurrency: false }, async () => {
  // Setup with existing include
  await assert.rejects(
    () => acquireVessel({ ... }),
    /already included/i,
  );
});

test('acquire --fleet errors when manifest missing', { concurrency: false }, async () => {
  await assert.rejects(
    () => acquireVessel({ ... }),
    /Sub-fleet manifest not found/i,
  );
});
```

**Why this is good:**
- Tests verify error cases, not just happy paths
- Error messages are validated
- Helps catch regressions in error handling

**Learning:** Error paths need tests too—users encounter errors more often than happy paths.

---

## Recommendations

### Critical (Must Fix)
1. **Add tests for `--launch` feature** - This is the primary new feature in the branch with zero test coverage

### Important (Should Fix)
2. **Add error path tests for provider CLI failures** - Test missing `gh`/`glab` CLI and API failures
3. **Add edge case tests for path resolution** - Test absolute/relative paths, existing directories

### Minor (Nice to Have)
4. **Organize acquire tests with describe blocks** - Improves navigability and failure messages

### Not Needed
- Testing trivial code in acquire.js (e.g., `pathIsDirectory`, `commandExists` helper functions are already simple)
- Testing node:test built-in behavior

**Overall assessment:** Tests are comprehensive for existing functionality but completely missing for the new `--launch` feature.

**Estimated effort to address:** 2-3 hours to add comprehensive launch tests

---

## Notes

- All 153 tests pass with no flakiness
- The acquire.test.js file is well-written for existing functionality
- The main gap is complete absence of tests for the launchVessel feature
- Consider adding integration tests that mock the CLI tools (gh/glab) to test the full flow without requiring external API calls
