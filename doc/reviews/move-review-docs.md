# Documentation Review: move

**Branch:** `move`
**Base:** `origin/main`
**Date:** 2026-02-13
**Reviewer:** review-docs agent
**Model:** gpt-5.2-codex

---

## Summary

**Total findings:** 5
- Critical: 2 (incorrect docs that mislead users)
- Important: 2 (missing documentation)
- Minor: 1 (clarity improvement)

**Key concerns:**
1. README shows commands as `fleet reanchor` and `fleet transfer` but they only work as `fleet vessel <vessel> reanchor/transfer`
2. README mentions `--move` flag that doesn't exist in the code
3. `rechristen` command is completely undocumented in README

---

## Existing Documentation Issues

### Finding 1: Incorrect command syntax in README

**Location:** `README.md:77-78` and `README.md:90-91`

**Issue:** The README shows `fleet reanchor` and `fleet transfer` as standalone commands, but the implementation only supports them as subcommands of `fleet vessel`.

**Impact:** Users will run these commands as documented and receive errors.

**Evidence:**
```markdown
fleet reanchor app new-location              # Change vessel target path
fleet transfer app ../other/fleet.yml        # Transfer vessel to another fleet
```

**Suggested fix:**
```markdown
fleet vessel app reanchor new-location              # Change vessel target path
fleet vessel app transfer ../other/fleet.yml        # Transfer vessel to another fleet
```

**Category:** Critical

---

### Finding 2: Non-existent --move flag documented

**Location:** `README.md:90-91`

**Issue:** The README documents a `--move` flag that does not exist in the CLI implementation.

**Impact:** Users trying to use `--move` will get an error or ignore the flag, not understanding it doesn't work.

**Evidence:**
```markdown
- `fleet reanchor <vessel> <new-target> [--move] [-y|--yes]` — move a vessel's target location within the current fleet. Use `--move` to also move the actual files from the old target to the new target (prompts unless `-y`).
- `fleet transfer <vessel> <target-manifest> [new-target] [--move] [-y|--yes]` — transfer a vessel from the current fleet to another fleet manifest. Use `--move` to also move the actual files to the new target location (prompts unless `-y`).
```

**Suggested fix:** Remove the `--move` flag from documentation, or verify if it should be implemented. Current code always moves files when both source and target exist (see `reanchor.js:81-86` and `transfer.js:81-100`).

**Category:** Critical

---

## Missing Documentation

### Finding 3: rechristen command undocumented

**Location:** `README.md`

**Context:** The `rechristen` command was added in this branch but is not documented anywhere in README.md.

**Missing documentation:**
1. Quick start example showing usage
2. Detailed command description with flags

**Suggested location:** `README.md` - add between `abandon` and `checkout` sections (after line 88)

**Suggested content:**
```markdown
- `fleet vessel <vessel> rechristen <new-name>` — rename a vessel in the fleet manifest without changing its target location.
```

And in quick start section:
```markdown
fleet vessel app rechristen new-app-name   # Rename a vessel in manifest
```

**Category:** Important

---

### Finding 4: CLI help text incomplete for transfer

**Location:** `src/cli.js:196-201`

**Issue:** The CLI help text lists subcommands but doesn't show the optional `[new-target]` argument for transfer.

**Current text:**
```markdown
fleet vessel [vessel] transfer <target-manifest> [new-target]
```

**Suggested improvement:**
```markdown
fleet vessel [vessel] transfer <target-manifest> [new-target]
```

This is actually correct in the code - but the description below should clarify that `new-target` is optional:

**Suggested improvement for description:**
```markdown
Subcommands:
  flag         Set the vessel's remote URL
  backlog      Run backlog commands inside the vessel target
  reanchor     Move the vessel's target location within the fleet
  rechristen   Rename the vessel in the manifest
  transfer     Transfer the vessel to another fleet manifest (optional new-target)
```

**Category:** Minor

---

## Code Documentation Quality

### Finding 5: Well-documented new commands

**Location:** `src/commands/reanchor.js`, `src/commands/rechristen.js`, `src/commands/transfer.js`

**Positive:** All three new command files have excellent JSDoc comments:
- Function purpose clearly stated
- All parameters documented with types
- Return values documented
- Exceptions documented with @throws

**Example from reanchor.js:22-31:**
```javascript
/**
 * Reanchors a vessel to a new target location within a fleet manifest.
 *
 * @param {Object} options - Options for reanchoring a vessel
 * @param {string} options.manifestPath - Path to the fleet manifest
 * @param {string} options.vesselName - Name of the vessel to reanchor
 * @param {string} options.newTarget - New target path for the vessel
 * @returns {Promise<void>}
 * @throws {FleetConfigError} If vessel name is missing, target is missing, or path validation fails
 */
```

**Category:** N/A - Positive observation

---

## Positive Observations

- Code files have comprehensive JSDoc documentation (reanchor.js, rechristen.js, transfer.js)
- CLI help text (`printCommandUsage`) has been updated with all new subcommands
- Error messages are clear and actionable (e.g., "Provide at most one vessel argument before the reanchor keyword")
- New `src/lib/manifest.js` provides reusable helper functions with clear names
- Manifest serialization/deserialization is centralized through `./add.js`

---

## Recommendations

**Priority order:**
1. Fix critical incorrect command syntax in README (`fleet vessel` prefix required)
2. Remove or clarify non-existent `--move` flag in documentation
3. Add missing `rechristen` command documentation to README
4. Add a guide explaining when to use each command (reanchor vs rechristen vs transfer)

**Estimated effort:** Quick (primarily README fixes)

---

## Notes

- The new commands can only be used as subcommands of `fleet vessel`, not as standalone commands
- The file-moving logic in reanchor.js and transfer.js automatically handles file movement when both source and target exist - this behavior is not clearly communicated to users
- The `rechristen` command only renames the vessel in the manifest without moving files - this distinction should be documented
