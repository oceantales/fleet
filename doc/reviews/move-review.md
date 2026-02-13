# Code Review: move

**Branch:** `move`
**Base:** `origin/main`
**Date:** 2026-02-13
**Reviewer:** Claude Code
**Commits:** 7

---

## Summary

This branch adds three CLI commands to Fleet for restructuring vessels within and across fleet manifests:
- `reanchor` - Move a vessel's target location within the current fleet (now with `--name` flag for renaming)
- `transfer` - Transfer a vessel from one fleet manifest to another
- (rechristen was removed in final commit - merged into reanchor with --name)

The implementation includes security hardening (path traversal validation), shared utilities, and comprehensive test coverage.

### Commits

1. `91dd10e` – feat: add reanchor and transfer commands for moving vessels
2. `30485d4` – fix: address code review findings for reanchor and transfer
3. `d3ec78f` – fix: reanchor appends vessel name; add rename command
4. `4e065c1` – refactor: rename 'rename' command to 'rechristen'
5. `b04273e` – refactor: move reanchor/rechristen/transfer under vessel namespace
6. `486782d` – refactor: remove --move flag, auto-detect file moves
7. `55f6a39` – refactor: remove rechristen, add --name to reanchor, update acquire/transfer for consistent paths

### Files Changed

| File | Change Type | Description |
|------|-------------|-------------|
| `README.md` | Feature | Document new reanchor and transfer commands |
| `src/cli.js` | Feature | Add CLI routes for reanchor, transfer subcommands |
| `src/commands/reanchor.js` | Feature | Move vessel target, now with optional --name rename |
| `src/commands/rechristen.js` | Removed | Deleted - functionality merged into reanchor |
| `src/commands/transfer.js` | Feature | Transfer vessel between manifests |
| `src/commands/acquire.js` | Feature | Use target with vessel name appended |
| `src/commands/add.js` | Feature | Default target is now just candidateName |
| `src/lib/manifest.js` | Feature | Shared utilities for manifest loading |
| `test/reanchor.test.js` | Feature | Tests for reanchor command |
| `test/transfer.test.js` | Feature | Tests for transfer command |

---

## What the Code Does (Latest Changes)

### Removed: rechristen command

The `rechristen` command was removed in commit `55f6a39`. Its functionality was merged into `reanchor` with a `--name` flag.

### Updated: reanchor command with --name

The `reanchor` command now accepts an optional `--name` flag:
```
fleet vessel <vessel> reanchor <new-target> [--name <new-name>]
```

When `--name` is provided:
1. Validates the new name doesn't already exist in the manifest (`reanchor.js:47-50`)
2. Updates both the vessel name and target path
3. Outputs messages for both rename and reanchor operations

### Updated: acquire behavior

When acquiring an existing repository with a relative target path, the vessel name is now appended to the target:
```javascript
// acquire.js:78-83
if (target && !path.isAbsolute(target)) {
  effectiveTarget = path.join(target, candidateName);
} else {
  effectiveTarget = candidateName;
}
```

### Updated: add default target

The default target for new vessels changed from `<manifestDir>/<name>` to just `<name>` (relative to manifest directory).

### Updated: transfer behavior

Transfer now consistently appends the vessel name to the target path:
```javascript
// transfer.js:64-65
const effectiveName = vessel.name;
const finalTarget = newTarget ? path.join(newTarget, effectiveName) : vessel.target;
```

---

## Strengths

### 1. Consolidated Command Structure

Having both rename and move in one command (`reanchor --name`) reduces CLI surface area and improves UX. Users can do both operations in one command.

### 2. Consistent Path Handling

The changes ensure consistent behavior across `acquire`, `add`, `reanchor`, and `transfer` - all now append vessel name to target paths when appropriate.

### 3. Path Traversal Prevention Maintained

The security validation from earlier commits remains in place.

### 4. Clear Error Messages

Error messages updated to show new usage: `fleet vessel [vessel] reanchor <new-target> [--name <new-name>]`

---

## Weaknesses & Concerns

### 1. **Test coverage gap for --name flag** `[ITERATE]`

**Location:** `test/reanchor.test.js`

The tests were written for the previous implementation. There's no explicit test for the new `--name` flag functionality that combines reanchor and rename.

**Recommendation:** Add tests for:
- `reanchor` with `--name` flag
- Error case: rename to existing vessel name
- Edge case: `--name` with same name (should work, just moves)

### 2. **Default target behavior change** `[ITERATE]`

**Location:** `src/commands/add.js:373`

The default target changed from `<manifestDir>/<name>` to just `<name>`. This is a behavioral change that could affect existing workflows.

**Recommendation:** Verify this change is intentional. If a user adds a vessel without specifying target, it will now be relative to the manifest directory, not a subdirectory.

### 3. **acquire with existing repo target logic** `[ITERATE]`

**Location:** `src/commands/acquire.js:78-83`

The logic for determining effectiveTarget when acquiring an existing repo has changed. When target is provided and relative, it appends the candidateName. This seems correct but could use additional test coverage.

---

## Questions

- Is the behavioral change in `add.js` default target (from `manifestDir/name` to just `name`) intentional and tested?
- Should there be a confirmation prompt before moving/renaming files?
- Is the race condition for target manifest creation in transfer.js a concern?
- Should `--name` work when the new name is the same as the old name (no-op rename)?
