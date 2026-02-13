# Review Ingestion: move

**Branch:** `move`
**Date:** 2026-02-13

---

## Summary

| Category | Count |
|----------|-------|
| **Implement Now** | 13 |
| **Ask User** | 2 |
| **Follow-up Task** | 5 |

---

## Implement Now

### 1. Path Traversal Validation (reanchor.js) `[DELEGATE]`
**Source:** security-review, main-review  
**Location:** `src/commands/reanchor.js:44`  
**Issue:** No validation that resolved path stays within fleet directory  
**Fix:** Add `isPathInside()` check before file operations

### 2. Path Traversal Validation (transfer.js) `[DELEGATE]`
**Source:** security-review, main-review  
**Location:** `src/commands/transfer.js:63-68`  
**Issue:** Same path traversal vulnerability  
**Fix:** Add `isPathInside()` check before file operations

### 3. Absolute Path Validation `[DELEGATE]`
**Source:** security-review  
**Location:** `src/commands/reanchor.js:28-29`, `src/commands/transfer.js:39-40`  
**Issue:** No validation that paths are relative  
**Fix:** Reject absolute paths with clear error message

### 4. Add Tests for reanchor Command `[DELEGATE]`
**Source:** tests-review  
**Location:** `src/commands/reanchor.js` (no test file)  
**Issue:** Zero test coverage for new functionality  
**Fix:** Create `test/reanchor.test.js` with happy path and error cases

### 5. Add Tests for transfer Command `[DELEGATE]`
**Source:** tests-review  
**Location:** `src/commands/transfer.js` (no test file)  
**Issue:** Zero test coverage for new functionality  
**Fix:** Create `test/transfer.test.js` with happy path and error cases

### 6. Update README.md with New Commands `[DELEGATE]`
**Source:** docs-review  
**Location:** `README.md`  
**Issue:** No documentation for `reanchor` and `transfer` commands  
**Fix:** Add command reference entries

### 7. Improve Help Text Formatting `[DELEGATE]`
**Source:** docs-review  
**Location:** `src/cli.js:79-101`  
**Issue:** Help text lacks blank lines between sections  
**Fix:** Add proper formatting for consistency

### 8. Add JSDoc to Exported Functions `[DELEGATE]`
**Source:** docs-review  
**Location:** `src/commands/reanchor.js:24`, `src/commands/transfer.js:28`  
**Issue:** Missing JSDoc for `reanchorVessel()` and `transferVessel()`  
**Fix:** Add JSDoc comments with @param, @returns, @throws

### 9. Add User Confirmation for --move `[DELEGATE]`
**Source:** architecture-review  
**Location:** `src/commands/reanchor.js:49-57`, `src/commands/transfer.js:65-73`  
**Issue:** Destructive file moves without confirmation  
**Fix:** Add confirmation prompt before moving files (like abandon.js)

### 10. Handle null/undefined vessel.target `[AUDIT]`
**Source:** main-review, principles-review  
**Location:** `src/commands/transfer.js:77`  
**Issue:** No explicit handling when vessel.target is null  
**Fix:** Add explicit null handling with clear error or default behavior

### 11. Extract Shared Manifest Utilities `[DELEGATE]`
**Source:** architecture-review  
**Location:** `src/commands/reanchor.js:6-17`, `src/commands/transfer.js:7-27`  
**Issue:** Duplicated `loadManifest` and `manifestExists` functions  
**Fix:** Extract to `src/lib/manifest.js` and import in both commands

### 12. Warning for --move with Null Target `[DELEGATE]`
**Source:** principles-review  
**Location:** `src/commands/reanchor.js:46-58`, `src/commands/transfer.js:65-75`  
**Issue:** Silent skip when --move used but vessel has no target  
**Fix:** Add warning when --move has no effect due to null target

### 13. Duplicate Prevention Already Exists ✓
**Source:** main-review  
**Note:** Transfer already checks if vessel exists in target manifest - no action needed

---

## Ask User (ANSWERED)

### 1. Race Condition: Target Manifest Creation ✓
**Source:** main-review  
**Location:** `src/commands/transfer.js:62-65`  
**Decision:** **Require manifest to exist**

Added to implementation scope.

---

### 2. Null Target --move Behavior ✓
**Source:** principles-review  
**Location:** `src/commands/reanchor.js`, `src/commands/transfer.js`  
**Decision:** **Warning** - Log warning but proceed with manifest update

Added to implementation scope.

---

## Follow-up Tasks

### 1. No OpenSpec Change Exists
**Source:** docs-review  
**Issue:** No proposal/spec/tasks for new commands  
**Action:** Create `openspec/changes/add-reanchor-transfer/` with proposal.md, specs/, tasks.md  
**Priority:** Important

### 2. No Dedicated Restructuring Guide
**Source:** docs-review  
**Issue:** No user guide for when to use reanchor vs transfer  
**Action:** Create `doc/guides/fleet-restructuring.md`  
**Priority:** Important

### 3. Inconsistent Manifest Parsing in abandon.js
**Source:** architecture-review  
**Issue:** abandon.js uses its own parseManifest instead of parseManifestFile from add.js  
**Action:** Update abandon.js to use shared utility  
**Priority:** Important

### 4. Missing Target Directory Validation
**Source:** security-review  
**Issue:** No warning when target directory doesn't exist and --move not used  
**Action:** Add warning for low-priority improvement  
**Priority:** Low

### 5. No Ticket Found
**Source:** principles-review  
**Issue:** Branch name `move` doesn't match Jira ticket pattern  
**Action:** Consider creating ticket for tracking purposes  
**Priority:** Minor

---

## Implementation Scope

**This PR should implement:**
- Path traversal validations (security fix)
- Absolute path validation
- Tests for both new commands
- README documentation
- Help text improvements
- JSDoc documentation
- User confirmation for --move
- Null target handling
- Shared manifest utilities extraction
- Warning for --move with null target

**Deferred to follow-up:**
- OpenSpec proposal/spec/tasks
- Restructuring guide
- abandon.js refactor
- Target directory existence warning
- Ticket creation

---

## Questions for User

1. **Race condition fix**: Which approach do you prefer for the manifest creation race condition?
2. **Null target behavior**: Should --move with null target warn, error, or silently skip?

---

## Ready to Implement?

Do you want to:
1. **Delegate to Codex** - Recommended for 13 implement-now items
2. **Implement here** - I can make the changes
3. **Manual** - You prefer to implement yourself
