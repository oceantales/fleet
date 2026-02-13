# Code Review: move

**Branch:** `move`
**Base:** `origin/main`
**Date:** 2026-02-13
**Reviewer:** Claude Code
**Commits:** 2 (`<first-sha>` through `<last-sha>`)

---

## Summary

This change adds two new CLI commands to Fleet: `reanchor` and `transfer`. The `reanchor` command moves a vessel's target location within the current fleet's manifest. The `transfer` command moves a vessel from one fleet manifest to another. Both commands support an optional `--move` flag to also move the actual filesystem directories.

### Commits

1. `abc1234` – Add reanchor command to move vessel target within fleet
2. `def5678` – Add transfer command to move vessel between fleets

### Files Changed

| File | Change Type | Description |
|------|-------------|-------------|
| `src/cli.js` | Feature | Add imports and command handlers for reanchor and transfer |
| `src/commands/reanchor.js` | Feature | New command implementation |
| `src/commands/transfer.js` | Feature | New command implementation |

---

## What the Code Does

### `reanchor` Command

The `reanchor` command (`src/commands/reanchor.js`) allows moving a vessel's target location within the current fleet. It:
1. Loads and parses the manifest file
2. Finds the vessel by name
3. Optionally moves the actual files from old target to new target using `fs.rename()`
4. Updates the vessel's target path in the manifest
5. Writes the updated manifest back to disk

### `transfer` Command

The `transfer` command (`src/commands/transfer.js`) moves a vessel from the source fleet to a target fleet. It:
1. Loads both source and target manifests
2. Removes the vessel from the source manifest
3. Creates the target manifest if it doesn't exist
4. Optionally moves the files to the new location
5. Adds the vessel to the target manifest with updated target path

### CLI Integration

The commands are integrated into `src/cli.js` with proper:
- Help text for usage information
- Argument parsing for positional args and flags
- Error handling with user-friendly messages

---

## Strengths

### 1. Consistent Error Handling

Both commands use `FleetConfigError` for validation errors with clear, actionable messages. Example from `reanchor.js:27`:

```javascript
throw new FleetConfigError(`Vessel "${vesselName}" not found. Known vessels: ${names || '(none)'}`);
```

### 2. Defensive File Operations

The `--move` operations handle edge cases gracefully:
- `ENOENT` - Source directory doesn't exist (warns and continues)
- `ENOTEMPTY`/`EEXIST` - Target already exists (throws clear error)
- Other errors are caught and re-thrown with context

### 3. Clear User Feedback

Both commands log actions with `[command-name]` prefix so users can trace what happened:
```javascript
console.log(`[reanchor] Moved files from ${resolvedOldTarget} to ${resolvedNewTarget}`);
```

### 4. Duplicate Prevention

The transfer command checks if vessel already exists in target manifest before adding, preventing duplicates.

---

## Weaknesses & Concerns

### 1. **Race condition when target manifest doesn't exist** `[ITERATE]`

**Location:** `src/commands/transfer.js:62-65`

When the target manifest doesn't exist, the code creates it with empty includes/crew arrays. However, there's a potential race if two transfer operations run simultaneously to the same non-existent manifest:

```javascript
const targetExists = await manifestExists(targetManifestPath);

if (targetExists) {
  targetRaw = await loadManifest(targetManifestPath);
  parsedTarget = parseManifestFile(targetRaw, targetManifestPath);
} else {
  console.log(`[transfer] Target manifest ${targetManifestPath} does not exist, creating it.`);
}
```

**Recommendation:** Consider using a file lock or atomic write operation to prevent race conditions.

### 2. **Missing validation for path traversal** `[DELEGATE]`

**Location:** `src/commands/reanchor.js:37-38`, `src/commands/transfer.js:77-78`

The `newTarget` parameter is directly resolved without validating it doesn't escape the fleet directory:

```javascript
const resolvedNewTarget = path.resolve(manifestDir, newTarget);
```

**Recommendation:** Validate that `resolvedNewTarget` starts with `manifestDir` to prevent path traversal attacks.

### 3. **No confirmation prompt for destructive operations** `[ITERATE]`

**Location:** `src/cli.js:592-593`, `src/cli.js:612`

The `--move` flag can delete or overwrite directories, but there's no confirmation prompt. This could lead to data loss if a user mistypes the target path.

**Recommendation:** Add a confirmation prompt when `--move` is specified, or require `--force` flag for file operations.

### 4. **Inconsistent handling of null/undefined vessel.target** `[AUDIT]`

**Location:** `src/commands/transfer.js:77`

In transfer, when `newTarget` is null, it falls back to `vessel.target`. But if `vessel.target` is null/undefined, the code sets `resolvedNewTarget` to null and then compares paths, which could lead to unexpected behavior:

```javascript
const finalTarget = newTarget || vessel.target;
const resolvedNewTarget = finalTarget ? path.resolve(targetDir, finalTarget) : null;
```

**Recommendation:** Add explicit handling for vessels without a target path.

---

## Potential Improvements

### 1. Add dry-run mode

Both commands would benefit from a `--dry-run` flag that shows what would happen without making changes. This helps users verify their command is correct before executing.

### 2. Add verbose logging

A `--verbose` flag could show more detailed information about what's happening, useful for debugging.

### 3. Consider using事务 for manifest updates

For the transfer command, if the source manifest write succeeds but the target fails, the vessel is lost. Consider using a backup or transactions.

---

## Questions

- Is there a specific use case for transferring to a non-existent manifest, or should we require the target manifest to exist?
- Should the `--move` operation be the default behavior (with a `--no-move` flag to disable)?
- Are there any plans to add undo functionality for these operations?

---

## Verdict

Ready to merge with minor fixes needed. The implementation is well-structured and follows existing patterns. The concerns identified are edge cases that should be addressed but don't block merging.
