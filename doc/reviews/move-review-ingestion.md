# Review Ingestion: move

**Branch:** `move`
**Date:** 2026-02-13
**Source reviews:** 6 (code, docs, architecture, tests, principles, security)

---

## Summary

| Category | Count |
|----------|-------|
| Implement now | 10 |
| Ask user | 4 |
| Follow-up | 0 |

---

## Implement Now

These findings have clear fixes and can be implemented without clarification.

### 1. Incorrect command syntax in README `[DELEGATE]`

**Source:** `doc/reviews/move-review-docs.md` Finding 1

**Issue:** README shows `fleet reanchor` and `fleet transfer` but they only work as `fleet vessel <vessel> reanchor/transfer`.

**Fix:** Update README.md lines 77-78 and 90-91 to show correct command syntax:
```markdown
fleet vessel app reanchor new-location              # Change vessel target path
fleet vessel app transfer ../other/fleet.yml        # Transfer vessel to another fleet
```

---

### 2. Non-existent --move flag documented `[DELEGATE]`

**Source:** `doc/reviews/move-review-docs.md` Finding 2

**Issue:** README documents `--move` flag that doesn't exist in code.

**Fix:** Remove `--move` from README documentation. The code always auto-detects file moves.

---

### 3. rechristen command undocumented `[DELEGATE]`

**Source:** `doc/reviews/move-review-docs.md` Finding 3

**Issue:** The `rechristen` command is not documented in README.

**Fix:** Add documentation for `rechristen` command in README:
```markdown
- `fleet vessel <vessel> rechristen <new-name>` — rename a vessel in the fleet manifest
```

---

### 4. Inconsistent manifest loading in abandon.js `[DELEGATE]`

**Source:** `doc/reviews/move-review-architecture.md` Finding 1

**Issue:** abandon.js has local `loadManifest` while new commands use centralized `lib/manifest.js`.

**Fix:** Update `src/commands/abandon.js` to import `loadManifest` from `../lib/manifest.js` instead of local implementation.

---

### 5. Duplicated helper functions `[DELEGATE]`

**Source:** `doc/reviews/move-review-architecture.md` Finding 2

**Issue:** `isPathInside` and `pathExists` duplicated in reanchor.js and transfer.js.

**Fix:** Extract to shared utilities in `src/lib/manifest.js`:
```javascript
export async function pathExists(filePath) { ... }
export function isPathInside(childPath, parentPath) { ... }
```

Then update imports in both commands.

---

### 6. Missing edge case tests for reanchor `[DELEGATE]`

**Source:** `doc/reviews/move-review-tests.md` Finding 1

**Issue:** Untested file-move edge cases:
- Source doesn't exist, target doesn't exist → creates directory
- Source doesn't exist, target exists → "manually moved"
- Both exist → error

**Fix:** Add tests for these scenarios in `test/reanchor.test.js`.

---

### 7. Missing path escape validation test `[DELEGATE]`

**Source:** `doc/reviews/move-review-tests.md` Finding 2

**Issue:** Security-relevant path traversal validation not tested.

**Fix:** Add test verifying reanchor throws when target escapes fleet directory.

---

### 8. Transfer command edge case gaps `[DELEGATE]`

**Source:** `doc/reviews/move-review-tests.md` Finding 4

**Issue:** Same file-move edge cases untested in transfer.js.

**Fix:** Add equivalent tests in `test/transfer.test.js`.

---

### 9. Transfer path escape validation not tested `[DELEGATE]`

**Source:** `doc/reviews/move-review-tests.md` Finding 5

**Issue:** Security validation for transfer target path not tested.

**Fix:** Add test verifying transfer throws when target escapes target manifest directory.

---

### 10. Weak error message assertions `[DELEGATE]`

**Source:** `doc/reviews/move-review-tests.md` Finding 6

**Issue:** Tests use loose `/not found/i` regex instead of specific error messages.

**Fix:** Update assertions to use specific error message patterns.

---

## Ask User (ANSWERED)

These findings have been resolved based on user input.

### Finding A: No confirmation for destructive file operations ✓
**Decision:** Keep auto-detect behavior - no confirmation prompt needed

### Finding B: Potential race condition with target manifest creation ✓
**Decision:** Use atomic write (temp file + rename)

### Finding C: Untested same-target no-op case ✓
**Decision:** Warn - log warning when reanchoring to same target

### Finding D: Null target warning
**Status:** Already handled - code warns when vessel has no target path to move

---

## Follow-up Tasks

None identified. All findings are actionable within this review scope.

---

## Security Review Summary

**No security issues found.** The security review (`doc/reviews/move-review-security.md`) confirms:

- Path traversal protection: ✅ Implemented
- Absolute path rejection: ✅ Implemented
- Command injection: ✅ No vulnerability
- Hardcoded secrets: ✅ None found

---

## Implementation Scope

**Estimated "Implement now" items:** 10

**Estimated effort:** 
- Documentation fixes: ~15 minutes (3 items)
- Architecture refactor: ~30 minutes (2 items) 
- Test additions: ~1-2 hours (5 items)

---

## Next Steps

Do you want to:
1. **Delegate to Codex** - Implement all "Implement now" items
2. **Implement here** - I'll process them directly
3. **Manual** - You prefer to implement yourself
4. **Answer questions first** - Clarify the "Ask User" items before proceeding
