# Documentation Review: move

**Branch:** `move`
**Base:** `origin/main`
**Date:** 2026-02-13
**Reviewer:** review-docs agent
**Model:** gpt-5.2-codex

---

## Summary

**Total findings:** 4
- Critical: 0
- Important: 2
- Minor: 2

**Key concerns:**
1. Missing CHANGELOG/migration guide for removed `rechristen` command
2. `acquire --target` behavior change not documented in README
3. CLI help text could be clearer about the `--name` flag behavior
4. JSDoc for `newName` parameter incomplete

---

## Existing Documentation Issues

### Finding 1: CLI help text is mostly correct

**Location:** `src/cli.js:185-196`

**Issue:** The CLI help text correctly shows `fleet vessel [vessel] reanchor <new-target> [--name <new-name>]` and describes it as "optionally rename with --name". This is good.

**Category:** Minor - Already correct, no action needed

---

## Missing Documentation

### Finding 2: No CHANGELOG or migration guide for rechristen removal

**Context:** The `rechristen` command has been removed and consolidated into `reanchor --name`. Users who previously used `rechristen` need to know how to migrate.

**Location:** `src/commands/rechristen.js` (deleted from main)

**Missing documentation:**
1. Deprecation notice for `rechristen` command (if it was deprecated before removal)
2. Migration path: `fleet vessel <vessel> rechristen <new-name>` → `fleet vessel <vessel> reanchor . --name <new-name>`

**Suggested location:** `CHANGELOG.md` or release notes

**Suggested content:**
```markdown
## Breaking Changes

- `fleet vessel <vessel> rechristen <new-name>` has been removed. Use `fleet vessel <vessel> reanchor . --name <new-name>` instead to rename a vessel without changing its target location.
```

**Category:** Important

---

### Finding 3: acquire target path behavior not documented

**Context:** The `acquire` command now handles relative target paths differently - when given a relative target with `--target`, it appends the vessel name to it. This behavior change is not documented in README.

**Location:** `src/commands/acquire.js:75-82`

**Missing documentation:**
1. New behavior: `fleet acquire <remote> --target apps/` results in target `apps/vessel-name`
2. This changes how targets are computed compared to the previous behavior

**Suggested location:** `README.md` under the `fleet acquire` command description

**Suggested content:**
```markdown
- `fleet acquire <remote|path> [description] [--name <name>] [--target <path>]` — acquires a vessel from a remote hub or existing vessel berth. When `--target` is provided with a relative path, the vessel name is automatically appended (e.g., `--target apps/` creates target `apps/vessel-name/`).
```

**Category:** Important

---

## Code Documentation Quality

### Finding 4: JSDoc missing newName parameter detail

**Location:** `src/commands/reanchor.js:11-17`

**Issue:** The JSDoc for `reanchorVessel` includes `@param {string} [options.newName]` but doesn't document what happens when it's provided vs. omitted.

**Code:**
```javascript
 * @param {string} [options.newName] - Optional new name for the vessel
```

**Impact:** Developers may not understand that providing `--name` triggers vessel renaming in the manifest.

**Suggested improvement:**
```javascript
 * @param {string} [options.newName] - Optional new name for the vessel. When provided, renames the vessel in the manifest and updates the target path accordingly.
```

**Category:** Minor

---

## Positive Observations

- README.md has been properly updated to reflect the new consolidated `reanchor --name` syntax
- The CLI usage string correctly shows the new `--name` flag format
- Error messages in `reanchor.js` have been updated with the correct usage format
- The `transfer` command documentation in README has been updated to clarify the new target path behavior ("The new target path is appended with the vessel name")
- Code is generally well-commented with JSDoc
- The consolidation of `rechristen` into `reanchor` reduces command complexity

---

## Recommendations

**Priority order:**
1. Add changelog/migration note for `rechristen` removal (Important)
2. Document the new `acquire --target` behavior change (Important)
3. Enhance JSDoc for `newName` parameter (Minor)

**Estimated effort:** Quick

---

## Notes

The documentation updates in this branch are generally well-handled. The main gaps are:
- No migration path documented for the removed `rechristen` command
- The new `acquire --target` behavior should be documented since it changes how targets are computed

The code changes themselves are clean and well-documented. The consolidation reduces user-facing complexity by combining two related operations (move and rename) into a single command.
