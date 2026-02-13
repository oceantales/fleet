# Tests Review: agents

**Branch:** `agents`
**Base:** `origin/main`
**Date:** 2026-02-09
**Reviewer:** review-tests agent
**Model:** gpt-5.3-codex

---

## Test Execution Summary

**Status:** ✓ Passing
**Duration:** 1.47s (`npm test`)
**Coverage:**
- Line coverage: not reported (no coverage tool configured in this branch)
- Branch coverage: not reported
- Functional coverage: strong for newly added crew features

**Test count:**
- Total: 121 tests
- Added on this branch: +121 (per branch notes)
- Passing: 121
- Failing: 0
- Pending: 0

---

## Summary

**Total findings:** 4
- Critical: 0
- Important: 3
- Minor: 1

**Key concerns:**
1. Temporary test directories are not cleaned up in teardown, so cleanup reliability is weak.
2. Some negative/error paths in newly added commands are still untested (especially logbook search failure handling).
3. `crew init` tests are strong on scaffold happy paths but miss conflict-preservation/warning paths that are part of the implementation contract.

---

## Coverage Gaps

### Finding 1: Missing error-path assertion for logbook search command failures

**Location:** `test/logbooks.test.js`

**Current coverage:**
- Tool detection fallback (`rg` -> `grep`)
- Successful multi-vessel search
- Scoped search
- No-match behavior

**Missing scenarios:**
1. Search subprocess exits with code >1 and emits warning (`[warn] ... search failed ...`)
2. Search subprocess stderr propagation into warning detail
3. Missing vessel target during search emits skip line and continues

**Why this matters:** `searchLogbooks` has dedicated error-handling branches in `src/commands/logbooks.js:145` and `src/commands/logbooks.js:147` that currently are not validated.

**Category:** Important

---

### Finding 2: `crew init` conflict-preservation paths are not validated

**Location:** `test/crew-init.test.js`

**Current coverage:**
- Scaffolding directories/templates
- Manifest wiring for fresh manifests
- Existing target rejection
- Custom name/target
- Git init + initial commit

**Missing scenarios:**
1. Existing `manifest.crew.*` keys differ from desired values and should be preserved with warning (`src/commands/crew-init.js:337`)
2. Existing per-vessel `vessel.crew.*` keys differ and should be preserved with warning (`src/commands/crew-init.js:357`)
3. Duplicate vessel name conflict in manifest (`src/commands/crew-init.js:318`)

**Why this matters:** these are important safety behaviors for non-empty, real-world manifests where automation should avoid destructive rewrites.

**Category:** Important

---

## Test Maintainability Issues

### Finding 3: Temporary directory cleanup is not centralized or guaranteed

**Location:** `test/crew-config.test.js`, `test/muster.test.js`, `test/logbooks.test.js`, `test/status-crew.test.js`, `test/crew-init.test.js`, `test/vessel-flag.test.js`

**Issue:** Tests create many `mkdtemp(...)` directories but do not register deterministic teardown (`rm -rf`) in `finally`/`t.after` hooks.

**Why this matters:**
- Leaves residual artifacts in `/tmp`
- Makes local debugging sessions noisier over time
- Weakens confidence in "cleanup reliability" requested for this review

**Suggested direction:** add a shared helper that registers each temp path for cleanup and executes `rm(tempDir, { recursive: true, force: true })` after each test.

**Category:** Important

---

## Test Organization Issues

### Finding 4: Repeated test utilities could be consolidated

**Location:** multiple files in `test/` (duplicate `createTempDir`/`pathExists`/console capture patterns)

**Issue:** Several helper functions are copied with slight variations across new test files.

**Why this matters:** increases maintenance cost when behavior (e.g., cleanup strategy, output capture, repo setup) needs to change globally.

**Suggested direction:** introduce `test/helpers/fs.js` and `test/helpers/output.js` (or similar) for common temp-dir lifecycle, path existence checks, and console capture wrappers.

**Category:** Minor

---

## Positive Test Practices

### Strength 1: Functional behavior is tested, not just internals

**Location:** `test/muster.test.js`, `test/vessel-flag.test.js`, `test/status-crew.test.js`

The suite validates observable outcomes (symlink targets, git remote changes, formatted status output) and includes idempotency checks (`muster` second run), stale-link update checks, and push-failure behavior without rollback.

### Strength 2: CLI integration paths are exercised

**Location:** `test/crew-init.test.js`, `test/cli.test.js`, `test/vessel-flag.test.js`

Tests cover user-facing command flows (`fleet crew`, `fleet vessel ... flag`) and help text routing, which protects UX regressions beyond unit-level assertions.

---

## Recommendations

### Important (Should Fix)
1. Add explicit tests for `searchLogbooks` warning path when search command fails (`exit code >1`).
2. Add `crew init` conflict-preservation tests for existing `crew.*` values and duplicate vessel-name rejection.
3. Introduce deterministic temp-dir teardown in all new test files.

### Minor (Nice to Have)
1. Consolidate repeated helpers for temp dirs, output capture, and repo setup.

**Overall assessment:** The new suite provides meaningful, high-value coverage for crew features and goes beyond happy-path-only testing in many places; remaining gaps are mostly around safety/error branches and lifecycle hygiene.
