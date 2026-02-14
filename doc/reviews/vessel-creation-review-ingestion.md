# Review Ingestion: vessel-creation

**Branch:** `vessel-creation`
**Date:** 2026-02-14
**Source Reviews:** 6 (main, docs, architecture, tests, principles, security)

---

## Summary

| Category | Count |
|----------|-------|
| Implement Now | 16 |
| Ask User | 2 |
| Follow-up Tasks | 4 |

---

## Implement Now

### Finding: Command injection in `commandExists` (SECURITY) `[DELEGATE]`
**Source:** security-review:5-40
**Location:** `src/commands/acquire.js:22-28`
**Decision:** Implement - clear security fix
**Fix:** Sanitize command input, reject non-alphanumeric characters (except . and -)

### Finding: Command injection in `launchVessel` (glab) (SECURITY) `[DELEGATE]`
**Source:** security-review:44-72
**Location:** `src/commands/acquire.js:85-91`
**Decision:** Implement - clear security fix
**Fix:** Validate vesselName against allowlist, use array form for execSync

### Finding: Command injection in `launchVessel` (gh) (SECURITY) `[DELEGATE]`
**Source:** security-review:75-103
**Location:** `src/commands/acquire.js:98-104`
**Decision:** Implement - clear security fix
**Fix:** Validate vesselName against allowlist, use array form for execSync

### Finding: Path traversal in target path (SECURITY) `[DELEGATE]`
**Source:** security-review:106-135
**Location:** `src/commands/acquire.js:49-56`
**Decision:** Implement - security best practice
**Fix:** Add path traversal validation function

### Finding: Missing input validation on provider (SECURITY) `[DELEGATE]`
**Source:** security-review:138-160
**Location:** `src/cli.js:484-493`
**Decision:** Implement - clear improvement
**Fix:** Validate FLEET_DEFAULT_PROVIDER against allowed values

### Finding: Missing `--name` support in launch mode `[DELEGATE]`
**Source:** main-review:77-84
**Location:** `src/commands/acquire.js:47`, `src/cli.js:194`
**Decision:** Implement - straightforward fix
**Fix:** Use `providedName || name` instead of just `name` in launch mode

### Finding: Missing validation for invalid provider values in CLI `[DELEGATE]`
**Source:** main-review:107-114
**Location:** `src/cli.js:520`
**Decision:** Implement - clear improvement
**Fix:** Add validation after setting effectiveProvider

### Finding: --launch flag not documented in README `[DELEGATE]`
**Source:** docs-review:27-48
**Location:** `README.md`
**Decision:** Implement - required documentation
**Fix:** Add --launch, --provider, --private/--public to acquire command documentation

### Finding: Environment variables not documented `[DELEGATE]`
**Source:** docs-review:50-75
**Location:** `README.md`
**Decision:** Implement - required documentation
**Fix:** Add FLEET_DEFAULT_PROVIDER, FLEET_DEFAULT_VISIBILITY, FLEET_DEFAULT_BRANCH to README

### Finding: Missing inline documentation for new functions `[DELEGATE]`
**Source:** docs-review:77-141
**Location:** `src/commands/acquire.js:20-28`, `src/commands/acquire.js:47-133`
**Decision:** Implement - code quality
**Fix:** Add JSDoc comments to commandExists and launchVessel functions

### Finding: CLI help text could be clearer `[DELEGATE]`
**Source:** docs-review:144-170
**Location:** `src/cli.js:85-87`
**Decision:** Implement - minor improvement
**Fix:** Format help text with flags on separate lines

### Finding: No tests for --launch feature `[DELEGATE]`
**Source:** tests-review:44-111
**Location:** New file `test/acquire-launch.test.js`
**Decision:** Implement - critical coverage gap
**Fix:** Add tests for all launch scenarios (GitHub, GitLab, local, error paths)

### Finding: No error path tests for provider CLI failures `[DELEGATE]`
**Source:** tests-review:117-163
**Location:** `test/acquire.test.js` or new file
**Decision:** Implement - important test coverage
**Fix:** Add tests for missing glab/gh CLI, API failures

### Finding: Edge cases not tested in path resolution `[DELEGATE]`
**Source:** tests-review:166-209
**Location:** `test/acquire.test.js`
**Decision:** Implement - important test coverage
**Fix:** Add tests for absolute/relative paths, existing directories

### Finding: acquire.test.js lacks structured describe blocks `[DELEGATE]`
**Source:** tests-review:212-273
**Location:** `test/acquire.test.js`
**Decision:** Implement - minor improvement
**Fix:** Organize tests with describe() blocks

### Finding: No validation for FLEET_DEFAULT_VISIBILITY values `[DELEGATE]`
**Source:** principles-review:178-217
**Location:** `src/cli.js:512-515`
**Decision:** Implement - minor improvement
**Fix:** Add warning for invalid env var values

---

## Ask User

### Finding: No validation for target path conflicts `[ITERATE]`
**Source:** main-review:85-92
**Location:** `src/commands/acquire.js:53-56`
**Question:** How should the code handle existing non-git directories?

**Options:**
1. **Error out clearly** - Check if directory exists and is not a git repo, show clear error message
2. **Skip git init** - Detect existing directory and skip initialization, use as-is

**Rationale:** Both approaches are valid. Option 1 is safer and more explicit; Option 2 is more flexible.

---

### Finding: Spec deviation - local: prefix not used `[ITERATE]`
**Source:** principles-review:48-89
**Location:** `src/commands/acquire.js:106-109`

**Question:** The spec requires `local:` prefix for local-only repos, but implementation uses absolute path. Which approach?

**Options:**
1. **Update spec** - Remove `local:` prefix requirement (implementation is simpler)
2. **Update implementation** - Add `local:` prefix handling in appendVesselToManifest

**Rationale:** This is a design decision. Option 1 simplifies the codebase; Option 2 maintains spec compliance.

---

## Follow-up Tasks

### Finding: Direct execSync violates git abstraction pattern `[ORCHESTRATE]`
**Source:** architecture-review:32-132
**Location:** `src/commands/acquire.js:65-95`
**Decision:** Out of scope for this PR
**Action:** Create follow-up task to extract subprocess execution into reusable module (`src/lib/cli.js`)
**Rationale:** Requires creating new abstraction layer following `runGit` pattern - significant refactoring

---

### Finding: launchVessel violates Single Responsibility Principle `[ORCHESTRATE]`
**Source:** architecture-review:137-237
**Location:** `src/commands/acquire.js:47-138`
**Decision:** Out of scope for this PR
**Action:** Create follow-up task to extract provider logic into Strategy pattern (GitLabProvider/GitHubProvider classes)
**Rationale:** Function handles 6 responsibilities - needs architectural refactoring

---

### Finding: Business logic in CLI layer `[ORCHESTRATE]**
**Source:** architecture-review:243-334
**Location:** `src/cli.js:401-514`
**Decision:** Out of scope for this PR
**Action:** Create follow-up task to move environment variable resolution from cli.js to acquire.js
**Rationale:** Requires refactoring CLI/command layer separation

---

### Finding: No authentication check for glab/gh `[ITERATE]`
**Source:** principles-review:94-175
**Location:** `src/commands/acquire.js:59-94`
**Question:** Should we add authentication status check before attempting repo creation?

**Options:**
1. **Add auth check** - Run `glab auth status` / `gh auth status` before creating repo
2. **Keep current behavior** - Let CLI tool handle auth errors (current approach)

**Note:** This overlaps with security finding but is about UX - unclear error messages vs. helpful guidance

---

## Deferred (Already Handled Elsewhere)

### Finding: Command injection risk in execSync (main review) `[AUDIT]`
**Source:** main-review:93-106
**Status:** Superseded by security-review findings (3 CRITICAL items above)
**Action:** Covered by security implementation items

---

## Implementation Notes

1. **Security fixes are priority** - All CRITICAL security findings must be addressed before deployment
2. **Tests required** - The --launch feature has zero test coverage; tests must be added
3. **Documentation needed** - README missing --launch and environment variable documentation
4. **Architectural debt** - 3 follow-up tasks identified for post-PR cleanup

---

## GitLab Integration

No GitLab MR preference recorded - skipping MR comment generation.
