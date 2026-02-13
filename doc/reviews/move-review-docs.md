# Documentation Review: move

**Branch:** `move`
**Base:** `origin/main`
**Date:** 2026-02-13
**Reviewer:** review-docs agent
**Model:** gpt-5.3-codex

---

## Summary

**Total findings:** 5
- Critical: 1 (missing user-facing documentation)
- Important: 3 (missing reference docs, CLI help gaps)
- Minor: 1 (code documentation quality)

**Key concerns:**
1. `README.md` was not updated to document the new `reanchor` and `transfer` commands.
2. No OpenSpec change exists for these new commands, which is inconsistent with project practice.
3. Code lacks JSDoc for exported functions.

---

## Missing Documentation

### Finding 1: README does not document the new reanchor and transfer commands

**Context:** The branch adds two new CLI commands (`reanchor` and `transfer`) but does not update user-facing documentation.

**Location:** `src/cli.js:16-17`, `src/commands/reanchor.js`, `src/commands/transfer.js`

**Missing documentation:**
1. `fleet reanchor <vessel> <new-target> [--move]` — Move a vessel's target location within a fleet
2. `fleet transfer <vessel> <target-manifest> [new-target] [--move]` — Transfer a vessel to another fleet manifest

**Suggested location:** `README.md` command reference section

**Suggested content:**
```markdown
- `fleet reanchor <vessel> <new-target> [--move]` — Move a vessel's target location within the current fleet manifest. Use `--move` to also relocate the actual files.
- `fleet transfer <vessel> <target-manifest> [new-target] [--move]` — Transfer a vessel from the current fleet to another fleet manifest. Use `--move` to also relocate the actual files.
```

**Category:** Critical

---

### Finding 2: No OpenSpec change for reanchor/transfer commands

**Context:** Project practice (evident from other branches) is to document new features via OpenSpec proposals/specs/tasks under `openspec/changes/`.

**Location:** No existing OpenSpec for this branch

**Missing documentation:**
1. A proposal explaining the motivation for reanchor and transfer commands
2. A spec documenting command behavior, flags, and error cases
3. A tasks file tracking implementation completion

**Suggested location:** `openspec/changes/add-reanchor-transfer/` with:
- `proposal.md` — Rationale for the commands
- `specs/fleet/spec.md` — Detailed command specification
- `tasks.md` — Implementation checklist

**Suggested content (proposal.md excerpt):**
```markdown
## Motivation

Users need to restructure their fleet as projects evolve:
- Rename or relocate a vessel's target path (reanchor)
- Move a vessel between fleet manifests (transfer)

## Commands

### reanchor
Changes a vessel's target path within the same manifest.

### transfer
Removes a vessel from one manifest and adds it to another.
```

**Category:** Important

---

### Finding 3: No dedicated guide for fleet restructuring operations

**Context:** These commands perform structural changes to fleet manifests. Users may need guidance on when to use each command and best practices.

**Location:** `src/commands/reanchor.js`, `src/commands/transfer.js`

**Missing documentation:**
1. When to use `reanchor` vs `transfer`
2. Implications of `--move` flag (filesystem changes)
3. Safety considerations (backup, manifest format preservation)

**Suggested location:** `doc/guides/fleet-restructuring.md` (new file)

**Category:** Important

---

## CLI Help Text Issues

### Finding 4: Help text formatting inconsistency

**Location:** `src/cli.js:79-101`

**Issue:** The help text for `reanchor` and `transfer` lacks blank lines between sections, making it less readable than other command help texts in the file.

**Current text:**
```javascript
case 'reanchor': {
  console.log(`Usage:
  fleet reanchor <vessel> <new-target> [--move]
Description:
  Move a vessel's target location within the current fleet...
Options:
  --move          Move the actual files to the new target location
  -h, --help      Show this help message`);
```

**Suggested improvement:**
```javascript
case 'reanchor': {
  console.log(`Usage:
  fleet reanchor <vessel> <new-target> [--move]

Description:
  Move a vessel's target location within the current fleet. This updates the
  target path in the manifest. Use --move to also move the actual files from
  the old target to the new target location.

Options:
  --move          Move the actual files to the new target location
  -h, --help     Show this help message`);
```

**Category:** Minor

---

## Code Documentation Quality

### Finding 5: Exported functions lack JSDoc

**Location:** 
- `src/commands/reanchor.js:24` — `reanchorVessel()`
- `src/commands/transfer.js:28` — `transferVessel()`

**Issue:** Both functions are exported and used by cli.js but lack JSDoc describing parameters, return values, and side effects.

**Code:**
```javascript
export async function reanchorVessel({
  manifestPath,
  vesselName,
  newTarget,
  moveFiles = false,
}) {
```

**Suggested improvement:**
```javascript
/**
 * Moves a vessel's target location within a fleet manifest.
 *
 * @param {string} manifestPath - Path to the fleet manifest (.fleet.yml)
 * @param {string} vesselName - Name of the vessel to reanchor
 * @param {string} newTarget - New target path relative to manifest directory
 * @param {boolean} [moveFiles=false] - Whether to also move actual files on disk
 * @returns {Promise<void>}
 * @throws {FleetConfigError} If vessel not found or target already exists
 */
export async function reanchorVessel({...}) {
```

**Category:** Minor

---

## Positive Observations

- CLI command handling in `cli.js` follows existing patterns consistently
- Both commands include proper error handling with informative messages
- Error messages reference correct usage syntax
- The `--move` flag provides clear safety semantics (only moves files when specified)
- Input validation covers required parameters and provides helpful errors

---

## Recommendations

**Priority order:**
1. Update `README.md` to document `reanchor` and `transfer` commands
2. Create OpenSpec change (proposal/spec/tasks) to document the new feature set
3. Add JSDoc to exported command functions
4. Improve help text formatting for consistency
5. Consider creating a restructuring guide for advanced use cases

**Estimated effort:** Quick to Moderate

---

## Notes

- The implementation is functional and follows existing codebase patterns
- No existing documentation was found to be incorrect (no breaking changes to documented behavior)
- The branch adds 263 lines of code with good structure
