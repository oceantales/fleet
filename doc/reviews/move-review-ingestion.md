# Review Ingestion: move

**Branch:** `move`
**Date:** 2026-02-13
**Source reviews:** 6 (code, docs, architecture, tests, principles, security)

---

## Summary

| Category | Count |
|----------|-------|
| Implement now | 4 |
| Ask user | 5 |
| Follow-up | 6 |
| Skipped | 2 |

---

## Implement Now

These findings have clear, unambiguous fixes.

### 1. Add CHANGELOG migration for rechristen removal

**Source:** `doc/reviews/move-review-docs.md:40-59`

**Issue:** The `rechristen` command was removed (merged into `reanchor --name`). Users need migration path.

**Fix:** Add to CHANGELOG.md:
```markdown
## Breaking Changes
- `fleet vessel <vessel> rechristen <new-name>` has been removed. Use `fleet vessel <vessel> reanchor . --name <new-name>` instead.
```

---

### 2. Document acquire --target behavior in README

**Source:** `doc/reviews/move-review-docs.md:63-80`

**Issue:** acquire command now appends vessel name to relative target paths - not documented.

**Fix:** Add to README under `fleet acquire`:
```markdown
When `--target` is provided with a relative path, the vessel name is automatically appended (e.g., `--target apps/` creates target `apps/vessel-name/`).
```

---

### 3. Enhance JSDoc for newName parameter

**Source:** `doc/reviews/move-review-docs.md:86-103`

**Issue:** JSDoc doesn't explain what `--name` flag does.

**Fix:** Update `src/commands/reanchor.js`:
```javascript
* @param {string} [options.newName] - Optional new name for the vessel. When provided, renames the vessel in the manifest and updates the target path accordingly.
```

---

### 4. Add test for --name flag

**Source:** `doc/reviews/move-review.md:114-124`

**Issue:** No tests for the new `--name` flag functionality.

**Fix:** Add to `test/reanchor.test.js`:
- Test reanchor with `--name` (rename vessel)
- Test error: rename to existing name
- Test edge: `--name` same as current name

---

## Ask User (ANSWERED)

### 1. Default target behavior change ✓
**Decision:** Keep as is (just vessel name) - consistent with reanchor/transfer

### 2. acquire.js target path logic ✓
**Decision:** When acquiring a local path, use path as-is (not append vessel name)

### 3. Same-target reanchor behavior ✓
**Decision:** Warn (current behavior)

### 4. No ticket reference
**Decision:** PR description sufficient (no action needed)

### 5. Confirmation prompt ✓
**Decision:** No prompt (current behavior)

---

## Follow-up Tasks

Items deferred to separate tasks.

### 1. Split reanchorVessel (SRP violation)

**Source:** `doc/reviews/move-review-architecture.md:73-125`

**Issue:** Function handles both move and rename - violates Single Responsibility Principle.

**Reason:** Refactoring changes function interface - needs careful consideration.

---

### 2. Test file-move edge cases (reanchor)

**Source:** `doc/reviews/move-review-tests.md:105-139`

**Issue:** Untested: source doesn't exist/target exists/both exist scenarios.

**Reason:** Lower priority - core functionality covered.

---

### 3. Test file-move edge cases (transfer)

**Source:** `doc/reviews/move-review-tests.md:210-222`

**Issue:** Same edge cases untested in transfer.

**Reason:** Same as above.

---

### 4. Test path escape validation

**Source:** `doc/reviews/move-review-tests.md:143-172`, `227-262`

**Issue:** Security validation not tested for reanchor and transfer.

**Reason:** Security is implemented - tests are nice-to-have.

---

### 5. Test same-target no-op

**Source:** `doc/reviews/move-review-tests.md:175-204`

**Issue:** Reanchoring to same target not tested.

**Reason:** Needs clarification on expected behavior.

---

### 6. Document assumptions in code

**Source:** `doc/reviews/move-review-principles.md:40-127`

**Issue:** Target path assumptions not documented.

**Reason:** Low priority documentation improvement.

---

## Skipped

### 1. Tests pass non-existent parameters

**Source:** `doc/reviews/move-review-tests.md:45-103`

**Reason:** Test issue, not code. Functions always move files unconditionally - parameters don't exist in signatures.

---

### 2. Weak error assertions

**Source:** `doc/reviews/move-review-tests.md:268-292`

**Reason:** Minor test quality issue.

---

## Security Review Summary

**No security issues.** The security review confirms:
- Path traversal: ✅ Protected
- Absolute path rejection: ✅ Implemented  
- Command injection: ✅ Safe
- Atomic file writes: ✅ Implemented

---

## Next Steps

- [ ] Resolve open questions (5 items)
- [ ] Implement agreed items (4 items in "Implement Now")
- [ ] Create follow-up tickets for deferred items (6 items)
