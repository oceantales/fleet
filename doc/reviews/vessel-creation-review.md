# Code Review: vessel-creation

**Branch:** `vessel-creation`
**Base:** `origin/main`
**Date:** 2026-02-14
**Reviewer:** Claude Code
**Commits:** 1 (`1684a49` through `1684a49`)

---

## Summary

This branch adds a new `--launch` flag to the `fleet acquire` command that enables users to create new vessels (repositories) directly from Fleet. The feature supports creating local-only git repositories, as well as remote repositories on GitLab (via `glab` CLI) and GitHub (via `gh` CLI). It also adds environment variable support for defaults and respects privacy settings.

### Commits

1. `1684a49` – feat: add --launch flag to fleet acquire for creating new vessels

### Files Changed

| File | Change Type | Description |
|------|-------------|-------------|
| `openspec/changes/add-acquire-launch/proposal.md` | Feature | OpenSpec proposal for the feature |
| `openspec/changes/add-acquire-launch/specs/fleet/spec.md` | Feature | OpenSpec requirements specification |
| `openspec/changes/add-acquire-launch/tasks.md` | Feature | OpenSpec task checklist |
| `src/cli.js` | Feature | CLI argument parsing for --launch, --provider, --private/--public |
| `src/commands/acquire.js` | Feature | Core implementation of launchVessel function |

---

## What the Code Does

The implementation adds a new "launch mode" to the `fleet acquire` command that creates new repositories:

1. **CLI Changes (`src/cli.js`):**
   - Parses new flags: `--launch`, `--provider`/`-p`, `--private`, `--public`
   - Reads environment variables: `FLEET_DEFAULT_PROVIDER`, `FLEET_DEFAULT_VISIBILITY`, `FLEET_DEFAULT_BRANCH`
   - Validates provider values (gitlab/github)
   - Passes launch configuration to `acquireVessel`

2. **Core Logic (`src/commands/acquire.js`):**
   - Added `commandExists` helper to check for `glab`/`gh` CLI availability
   - New `launchVessel` function that:
     - Creates directory if it doesn't exist
     - Initializes git repo with configurable default branch
     - Creates README.md with initial commit
     - Calls `glab repo create` or `gh repo create` for remote repos
     - Adds origin remote if remote was created
     - Appends vessel to manifest via `appendVesselToManifest`

---

## Strengths

### 1. Well-Designed CLI Experience

The implementation follows existing CLI patterns in the codebase. The argument parsing handles both `--provider gitlab` and `--provider=gitlab` syntax, and properly validates required arguments. Environment variables provide sensible defaults while CLI flags take precedence.

### 2. Comprehensive Error Handling

The code checks for CLI availability (`glab`/`gh`) and provides clear error messages with installation instructions. Git operations use the existing `runGit` helper consistently.

### 3. OpenSpec Integration

The feature includes proper OpenSpec documentation with proposal, requirements spec, and task checklist, demonstrating good practice for tracking feature work.

### 4. Good UX Defaults

- Private repositories by default
- `main` as default branch
- README.md with initial commit for immediate usability

---

## Weaknesses & Concerns

### 1. **Missing `--name` support in launch mode** `[DELEGATE]`

**Location:** `src/commands/acquire.js:47`

In launch mode, the name is taken from the first positional argument (`remoteArg`), but there's no way to override it with `--name`. The CLI passes `launchName` when in launch mode, but the `--name` flag is still parsed separately and could be used instead.

**Recommendation:** Allow `--name` to override the launch name: change line 194 to use `providedName || name` instead of just `name`.

### 2. **No validation for target path conflicts** `[ITERATE]`

**Location:** `src/commands/acquire.js:53-56`

If the target directory already exists (and is not a git repo), the code attempts to run `git init` which will fail. There's no clear error message for this case.

**Recommendation:** Add explicit check for existing non-git directories and provide a clear error message.

### 3. **Security: Command injection risk in execSync** `[AUDIT]`

**Location:** `src/commands/acquire.js:71-74` and `src/commands/acquire.js:83-86`

The vessel name is passed directly to shell commands without sanitization:
```javascript
execSync(`glab repo create ${vesselName} --${visibility} ...`);
execSync(`gh repo create ${vesselName} --${visibility} ...`);
```

If `vesselName` contains shell metacharacters, this could lead to command injection.

**Recommendation:** Use array form for execSync or validate/sanitize vesselName to only allow alphanumeric, dash, and underscore characters.

### 4. **Missing validation for invalid provider values in CLI** `[DELEGATE]`

**Location:** `src/cli.js:520`

The `effectiveProvider` is passed to `launchVessel` without validation. Invalid provider values are caught later but could be caught earlier with a clearer error message.

**Recommendation:** Add validation after setting `effectiveProvider` to check for valid values.

---

## Potential Improvements

### 1. Support `--description` flag in launch mode

Currently `--description` is parsed but not passed through to the launch flow. Consider passing it to be used in the README.md template or remote repo description.

### 2. Add `--clone` option for remote repos

The implementation doesn't clone the remote after creation. Consider adding a `--muster` equivalent or auto-clone option.

### 3. Validate GitLab/GitHub authentication

The code assumes authentication is configured. Consider adding a pre-check and helpful error message if not authenticated.

### 4. Add unit tests for launchVessel

The new functionality lacks test coverage. Consider adding tests for the various scenarios in the spec.

---

## Questions

- Should the feature support other providers beyond GitLab and GitHub (e.g., Bitbucket)?
- Is there a specific naming convention or validation required for vessel names?
- Should local-only repos also support adding a remote later via a separate command?

---

## Verdict

The implementation is functional and follows the spec. The main concerns are the potential command injection vulnerability and lack of input validation. With those addressed, the feature will be ready to merge.
