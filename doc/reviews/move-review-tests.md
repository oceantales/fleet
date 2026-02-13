# Tests Review: move

**Branch:** `move`
**Base:** `origin/main`
**Date:** 2026-02-13
**Reviewer:** review-tests agent
**Model:** gpt-5.2-codex

---

## Test Execution Summary

**Status:** ✓ Passing
**Duration:** 0.15 seconds (move-related tests only)
**Coverage:**
- Line coverage: not reported (no coverage tool configured)
- Branch coverage: not reported
- Files: partial coverage for new functionality

**Test count:**
- Move-related tests: 16 (9 transfer + 7 reanchor)
- Total passing: 16
- Total failing: 0

---

## Summary

**Total findings:** 6
- Critical: 1
- Important: 4 (coverage gaps)
- Minor: 1 (maintainability)

**Key concerns:**
1. **Tests pass non-existent function parameters** - Critical anti-pattern
2. **Missing edge cases in file move logic** - Several branches of the conditional file-move logic are untested
3. **Missing path escape validation test** - Security-relevant validation not covered
4. **Same-target no-op not tested** - Reanchoring to the same path should be handled
5. **Incomplete error assertions** - Some tests verify error throws but not specific messages

---

## Test Quality Issues

### Finding CRITICAL: Tests pass non-existent function parameters

**Location:** 
- `test/transfer.test.js:107-138` (lines 125-132)
- `test/reanchor.test.js:104-122` (line 116)

**Issue:** Tests pass `moveFiles: true` and `assumeYes: true` to functions that don't accept these parameters.

**Anti-pattern:** Testing implementation that doesn't exist

**Current test (transfer.test.js):**
```javascript
await transferVessel({
  sourceManifestPath,
  vesselName: 'app',
  targetManifestPath,
  newTarget: 'new-app',
  moveFiles: true,      // <-- NOT USED!
  assumeYes: true,     // <-- NOT USED!
});
```

**Function signature (transfer.js):**
```javascript
export async function transferVessel({
  sourceManifestPath,
  vesselName,
  targetManifestPath,
  newTarget = null,
}) {
```

**Function signature (reanchor.js):**
```javascript
export async function reanchorVessel({
  manifestPath,
  vesselName,
  newTarget,
  newName,
}) {
```

**Problems:**
1. `transferVessel()` only accepts 4 parameters - `moveFiles` and `assumeYes` are ignored
2. `reanchorVessel()` only accepts 4 parameters - `moveFiles` and `assumeYes` are ignored
3. The file move logic runs **unconditionally** - there's no way for users to transfer vessels WITHOUT moving files
4. Tests are testing parameters that have no effect on behavior

**What actually happens:** Both functions always attempt to move files when the target path changes - the `moveFiles` and `assumeYes` parameters are silently ignored (they're not even destructured).

**Design implication:** This reveals a missing feature - users cannot transfer/reanchor vessels WITHOUT moving files. There's no `--move` flag in the CLI to control this behavior.

**Better approach:** Either:
- Remove the unused parameters from tests (since they're ignored), OR
- Add the `--move` flag to the CLI to allow users to choose whether to move files

**Learning:** Don't test parameters that don't exist in the function signature. Verify that test parameters actually affect behavior.

**Category:** Critical

### Finding 1: Untested file-move edge cases in reanchor

**Location:** `src/commands/reanchor.js:76-87`

**Current coverage:** Test 7 covers successful file move. Tests 1-6 cover manifest updates.

**Untested scenarios:**
1. Source directory doesn't exist, target doesn't exist → creates directory (line 76-78)
2. Source doesn't exist, target exists → "manually moved" (line 79-80)
3. Both source and target exist → error (line 81-82)

**Why this matters:** These are the fallback paths when files may have been manually moved. Missing coverage means edge case bugs won't be caught.

**Example test for scenario 2:**
```javascript
test('reanchor with --move handles manually moved files', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  const newPath = path.join(tempDir, 'new-app');
  await mkdir(newPath, { recursive: true });
  await writeFile(manifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
    target: old-app
`);

  await reanchorVessel({ manifestPath, vesselName: 'app', newTarget: 'new-app', moveFiles: true, assumeYes: true });

  const rawManifest = await readFile(manifestPath, 'utf8');
  assert.match(rawManifest, /target: new-app\/app/);
  // Should log "[reanchor] Files already at target..." but oldPath doesn't exist
});
```

**Category:** Important

---

### Finding 2: Missing path escape validation test

**Location:** `src/commands/reanchor.js:66-68`

**Current coverage:** Not tested

**Untested scenario:** Attempting to reanchor to a path outside the fleet directory should error.

**Example test:**
```javascript
test('reanchor throws when target escapes fleet directory', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  await writeFile(manifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
    target: app
`);

  await assert.rejects(
    () => reanchorVessel({ manifestPath, vesselName: 'app', newTarget: '../escape' }),
    /escape/i
  );
});
```

**Why this matters:** This is a security-relevant validation that prevents directory traversal. Without tests, regression could allow vessels to escape the fleet boundary.

**Category:** Important

---

### Finding 3: Untested same-target no-op case

**Location:** `src/commands/reanchor.js:83-87`

**Untested scenario:** Reanchoring a vessel to its current target path.

**Example test:**
```javascript
test('reanchor to same target is no-op', async () => {
  const tempDir = await createTempDir();
  const manifestPath = path.join(tempDir, '.fleet.yml');
  const oldPath = path.join(tempDir, 'app');
  await mkdir(oldPath, { recursive: true });
  await writeFile(manifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
    target: app
`);

  await reanchorVessel({ manifestPath, vesselName: 'app', newTarget: '' });

  // Should keep existing target (app/app or error)
  const rawManifest = await readFile(manifestPath, 'utf8');
  assert.match(rawManifest, /target: app/);
});
```

**Note:** The implementation currently calculates effectiveTarget as `path.join(newTarget, vesselName)`, so passing empty string would result in just the vessel name. This scenario needs clarification on expected behavior.

**Category:** Important

---

## Coverage Gaps

### Finding 4: Transfer command has same file-move edge case gaps

**Location:** `src/commands/transfer.js:86-100`

**Current coverage:** Test 5 covers successful file move. Test 7 covers null target warning.

**Untested scenarios:**
1. Source doesn't exist, target doesn't exist → creates directory (line 89-91)
2. Source doesn't exist, target exists → already moved (line 92-93)
3. Both exist → error (line 94-95)

**Similar pattern to reanchor** - same edge cases need coverage.

**Category:** Important

---

### Finding 5: Transfer path escape validation not tested

**Location:** `src/commands/transfer.js:82-83`

**Current coverage:** Not tested

**Untested scenario:** Transferring to a target path that escapes the target manifest directory.

**Example test:**
```javascript
test('transfer throws when target escapes target manifest directory', async () => {
  const tempDir = await createTempDir();
  const sourceManifestPath = path.join(tempDir, 'source', '.fleet.yml');
  const targetManifestPath = path.join(tempDir, 'target', '.fleet.yml');
  await mkdir(path.dirname(sourceManifestPath), { recursive: true });
  await mkdir(path.dirname(targetManifestPath), { recursive: true });
  await writeFile(sourceManifestPath, `vessels:
  - name: app
    remote: git@example.com:app.git
    target: app
`);
  await writeFile(targetManifestPath, `vessels: []`);

  await assert.rejects(
    () => transferVessel({
      sourceManifestPath,
      vesselName: 'app',
      targetManifestPath,
      newTarget: '../escape',
    }),
    /escape/i
  );
});
```

**Category:** Important

---

## Test Quality Issues

### Finding 6: Weak error message assertions

**Location:** `test/reanchor.test.js:44`, `test/transfer.test.js:65`

**Issue:** Tests use `/not found/i` regex but don't verify specific error messages.

**Current:**
```javascript
await assert.rejects(
  () => reanchorVessel({ manifestPath, vesselName: 'nonexistent', newTarget: './x' }),
  /not found/i
);
```

**Better approach:**
```javascript
await assert.rejects(
  () => reanchorVessel({ manifestPath, vesselName: 'nonexistent', newTarget: './x' }),
  /Vessel "nonexistent" not found/i
);
```

**Why this matters:** Loose regex can pass for wrong reasons. Specific assertions catch regressions in error messages.

**Category:** Minor

---

## Positive Test Practices

### Strength 1: Good test structure and naming

**Location:** Both test files

**What's done well:**
- Descriptive test names that read like specifications
- Proper Arrange-Act-Assert structure
- Good use of helper functions (`createTempDir`, `exists`)
- Tests are independent (each creates its own temp directory)

**Example:**
```javascript
test('reanchor with moveFiles and assumeYes moves files', async () => {
  const tempDir = await createTempDir();  // Arrange
  const manifestPath = path.join(tempDir, '.fleet.yml');
  // ... setup ...

  await reanchorVessel({ manifestPath, vesselName: 'app', newTarget: 'new-app', moveFiles: true, assumeYes: true });  // Act

  // Assert
  const rawManifest = await readFile(manifestPath, 'utf8');
  assert.match(rawManifest, /target: new-app\/app/);
  assert.equal(await exists(oldPath), false);
  assert.equal(await exists(newPath), true);
});
```

**Learning:** Good tests read like documentation. The test name alone should describe what behavior is being verified.

---

### Strength 2: Comprehensive error path coverage

**Location:** Both test files

Tests cover:
- Missing vessel name
- Missing newTarget
- Missing target manifest path
- Vessel not found
- Duplicate vessel in target

**What's done well:** Error paths are tested alongside happy paths, not added as an afterthought.

---

### Strength 3: Integration-level testing

**Location:** Both test files

**What's done well:** Tests verify actual file system operations and manifest serialization, not mocked behavior. This gives high confidence the system works end-to-end.

**Example:** Tests create real temp directories, write real files, verify with `loadFleetConfig`, check actual filesystem state.

---

## Coverage Analysis

### Overall Coverage
- **Line coverage:** Not measured (no coverage tool)
- **Functional coverage:** Good for happy paths, gaps in edge cases
- **Critical paths:** Manifest updates fully covered, file operations partially covered

### Critical Paths
| Path | Coverage |
|------|----------|
| Manifest target update | ✓ Covered |
| File move (successful) | ✓ Covered |
| Null target handling | ✓ Covered |
| Error: vessel not found | ✓ Covered |
| Error: missing parameters | ✓ Covered |
| Error: both paths exist | ✗ Not covered |
| Error: path escape | ✗ Not covered |
| Edge: source missing, target exists | ✗ Not covered |

### Uncovered Code
- `reanchor.js:76-87` - File move conditional branches (3 scenarios)
- `reanchor.js:66-68` - Path escape validation
- `transfer.js:86-100` - File move conditional branches (3 scenarios)
- `transfer.js:82-83` - Path escape validation

---

## Recommendations

### Critical (Must Fix)
1. **Remove unused parameters from tests** - Tests pass `moveFiles` and `assumeYes` which are not used by the functions. Either:
   - Remove these parameters from test calls (since they're ignored), OR
   - Add `--move` flag to CLI to make tests accurate

### Important (Should Fix)
1. Add tests for file-move edge cases (both source/target exist, source missing but target exists)
2. Add path escape validation tests for security
3. Add tests for same-target scenarios
4. Consider more specific error message assertions

### Minor (Nice to Have)
1. Consider parameterized tests for similar scenarios (e.g., multiple error validation cases)

### Not Needed
- Unit tests - integration tests provide good coverage
- E2E CLI tests - current level is appropriate
- Coverage for trivial code - none in this feature

**Overall assessment:** Tests provide good coverage for core functionality. Missing edge cases are important but not critical. The test quality is high - well-structured, readable, and behavior-focused.

**Estimated effort to address:** 1-2 hours to add 5-6 edge case tests

---

## Test Execution Log

```
> @oceantales/fleet@0.1.0 test
> node --test

ℹ tests 150
ℹ suites 2
ℹ pass 150
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1557.422723
```

---

## Notes

The previous review (before tests were added) identified the need for test coverage. Tests have since been added and are comprehensive for the main happy paths. The remaining gaps are edge cases in the file-move logic that would only trigger in unusual situations (manually moved files, conflicting directories).

**UPDATE (2026-02-13):** A critical issue was found: Tests pass `moveFiles: true` and `assumeYes: true` parameters that don't exist in the function signatures. These parameters are silently ignored - the file move always happens unconditionally. This reveals a missing CLI feature (--move flag) that users would need.

Key positive observations:
- Tests follow existing patterns (temp directories, real filesystem operations)
- Good separation between unit-of-work being tested
- Error paths are covered
- Test names are clear and descriptive

The tests provide good confidence that the core functionality works. The missing edge cases are lower priority but would improve robustness.
