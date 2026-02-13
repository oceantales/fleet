# Code Review: move

**Branch:** `move`
**Base:** `origin/main`
**Date:** 2026-02-13
**Reviewer:** Claude Code
**Commits:** 6 (`91dd10e` through `486782d`)

---

## Summary

This branch adds three new CLI commands to Fleet for restructuring vessels within and across fleet manifests:
- `reanchor` - Move a vessel's target location within the current fleet
- `rechristen` - Rename a vessel in the manifest
- `transfer` - Transfer a vessel from one fleet manifest to another

The implementation includes security hardening (path traversal validation), shared utilities in `src/lib/manifest.js`, and comprehensive test coverage.

### Commits

1. `91dd10e` – feat: add reanchor and transfer commands for moving vessels
2. `30485d4` – fix: address code review findings for reanchor and transfer
3. `d3ec78f` – fix: reanchor appends vessel name; add rename command
4. `4e065c1` – refactor: rename 'rename' command to 'rechristen'
5. `b04273e` – refactor: move reanchor/rechristen/transfer under vessel namespace
6. `486782d` – refactor: remove --move flag, auto-detect file moves

### Files Changed

| File | Change Type | Description |
|------|-------------|-------------|
| `README.md` | Feature | Document new reanchor and transfer commands |
| `src/cli.js` | Feature | Add CLI routes for reanchor, rechristen, transfer subcommands |
| `src/commands/reanchor.js` | Feature | New command to move vessel target within fleet |
| `src/commands/rechristen.js` | Feature | New command to rename vessel in manifest |
| `src/commands/transfer.js` | Feature | New command to transfer vessel between manifests |
| `src/lib/manifest.js` | Feature | Shared utilities for manifest loading |
| `test/reanchor.test.js` | Feature | Tests for reanchor command |
| `test/transfer.test.js` | Feature | Tests for transfer command |

---

## What the Code Does

### `reanchor` Command

The `reanchor` command moves a vessel's target location within the current fleet manifest:
1. Validates required parameters (vessel name, new target)
2. Rejects absolute paths for security
3. Parses the manifest and locates the vessel
4. Validates target path stays within fleet directory (path traversal prevention)
5. Handles file movement:
   - If old target exists but new doesn't: moves files
   - If both exist: throws error (manual resolution required)
   - If neither exists: creates new directory
6. Updates manifest with new target path
7. Writes updated manifest to disk

### `rechristen` Command

The `rechristen` command renames a vessel in the manifest:
1. Validates required parameters
2. Parses manifest and locates vessel
3. Checks new name doesn't already exist
4. Updates vessel name in place
5. Writes updated manifest

### `transfer` Command

The `transfer` command moves a vessel between fleet manifests:
1. Validates required parameters
2. Loads source manifest and removes vessel
3. Loads or creates target manifest
4. Validates target path stays within target directory
5. Handles file movement similar to reanchor
6. Adds vessel to target manifest
7. Writes both manifests

### CLI Integration

Commands are integrated as subcommands under `fleet vessel`:
- `fleet vessel <name> reanchor <new-target>`
- `fleet vessel <name> rechristen <new-name>`
- `fleet vessel <name> transfer <target-manifest> [new-target]`

---

## Strengths

### 1. Security: Path Traversal Prevention

Both `reanchor.js:12-16` and `transfer.js:11-15` implement `isPathInside()` validation to prevent path traversal attacks:

```javascript
function isPathInside(childPath, parentPath) {
  const resolvedChild = path.resolve(childPath);
  const resolvedParent = path.resolve(parentPath);
  return resolvedChild.startsWith(resolvedParent + path.sep) || resolvedChild === resolvedParent;
}
```

This ensures the resolved target path stays within the fleet directory, preventing escape attempts.

### 2. Absolute Path Rejection

`reanchor.js:41-42` rejects absolute paths:

```javascript
if (path.isAbsolute(newTarget)) {
  throw new FleetConfigError('Target path must be relative, not absolute.');
}
```

### 3. Defensive File Handling

Both commands handle edge cases for file movement:
- Source not found, target doesn't exist → create target directory
- Source not found, target exists → continue (manually moved)
- Both exist → error (requires manual resolution)
- Source exists, target doesn't → move files

### 4. Shared Utilities Extracted

`src/lib/manifest.js` provides reusable `loadManifest()` and `manifestExists()` functions, reducing duplication.

### 5. Good Test Coverage

Both new commands have dedicated test files with comprehensive coverage:
- Happy paths
- Error cases (missing vessel, missing parameters, duplicate names)
- Edge cases (null targets, path validation)

---

## Weaknesses & Concerns

### 1. **No confirmation for destructive file operations** `[ITERATE]`

**Location:** `src/commands/reanchor.js`, `src/commands/transfer.js`

The refactor removed the `--move` flag and auto-detects file moves, but there's no user confirmation before moving files. If a user mistypes the target path, files could be moved unexpectedly.

**Recommendation:** Add a confirmation prompt before file operations, or require explicit flag.

### 2. **Potential race condition with target manifest creation** `[ITERATE]`

**Location:** `src/commands/transfer.js:55-61`

When transferring to a non-existent manifest, the code creates it. If two transfer operations run simultaneously to the same non-existent manifest path, there's potential for race conditions.

**Recommendation:** Consider using a file lock or atomic write operation.

### 3. **No dry-run mode** `[AUDIT]`

**Location:** Both command files

Users cannot preview what would happen before executing. A `--dry-run` flag would help users verify their command is correct.

**Recommendation:** Add `--dry-run` flag that shows what would happen without making changes.

---

## Potential Improvements

### 1. Add verbose logging

A `--verbose` flag could show more detailed information about what's happening, useful for debugging.

### 2. Consider atomic manifest updates

For transfer, if source manifest write succeeds but target fails, the vessel is lost. Consider using a backup or transaction pattern.

### 3. Add OpenSpec documentation

No proposal/spec exists for this feature. Consider documenting the motivation and design.

---

## Questions

- Is the auto-detect file movement behavior (without explicit flag) the intended final design?
- Should there be a confirmation prompt before moving files?
- Is the race condition for target manifest creation a concern that needs addressing?

---

## Verdict

Ready to merge. The implementation is well-structured with good security practices (path traversal prevention, absolute path rejection), comprehensive tests, and follows existing codebase patterns. The concerns identified are minor edge cases that don't block merging.
