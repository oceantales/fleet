# Documentation Review: vessel-creation

**Branch:** `vessel-creation`
**Base:** `origin/main`
**Date:** 2026-02-14
**Reviewer:** review-docs agent
**Model:** gpt-5.2-codex

---

## Summary

**Total findings:** 4
- Critical: 0
- Important: 3
- Minor: 1

**Key concerns:**
1. README.md is missing documentation for the new `--launch` feature
2. New environment variables (FLEET_DEFAULT_PROVIDER, FLEET_DEFAULT_VISIBILITY, FLEET_DEFAULT_BRANCH) are not documented anywhere
3. Code lacks inline documentation for new functions

---

## Missing Documentation

### Finding 1: --launch flag not documented in README

**Context:** The vessel-creation branch adds a `--launch` flag to `fleet acquire` that creates new vessels (local git repositories, optionally with remote). This is a significant new feature but not documented.

**Location:** `README.md` - Commands section

**Missing documentation:**
1. New `fleet acquire --launch` command syntax
2. `--provider` flag (gitlab|github)
3. `--private`/`--public` flags for visibility
4. Difference between local-only and remote creation

**Suggested location:** `README.md:88` - Add to the acquire command description

**Suggested content:**
```markdown
- `fleet acquire --launch <name> [target] [--provider gitlab|github] [--private|--public]` — creates a new vessel. When `--provider` is specified, creates a remote repository on GitLab (via `glab`) or GitHub (via `gh`); otherwise creates a local git repository. Use `--private` (default) or `--public` to set visibility. The target path is relative to the manifest directory.
```

**Category:** Important

---

### Finding 2: Environment variables not documented

**Context:** The new `--launch` feature supports environment variable defaults that are not documented anywhere.

**Location:** No existing documentation

**Missing documentation:**
1. `FLEET_DEFAULT_PROVIDER` - default provider (gitlab|github)
2. `FLEET_DEFAULT_VISIBILITY` - default visibility (private|public)
3. `FLEET_DEFAULT_BRANCH` - default git branch

**Suggested location:** `README.md` - After command descriptions, or in a new "Environment Variables" section

**Suggested content:**
```markdown
### Environment Variables

- `FLEET_DEFAULT_PROVIDER` — default provider for `fleet acquire --launch` (gitlab or github)
- `FLEET_DEFAULT_VISIBILITY` — default visibility for new repositories (private or public)
- `FLEET_DEFAULT_BRANCH` — default branch for new repositories (default: main)
- `FLEET_STATUS_BACKLOG` — enable backlog summaries in status output
- `FLEET_BACKLOG_CACHE_TTL` — cache lifetime for backlog counts in hours
```

**Category:** Important

---

## Code Documentation Quality

### Finding 3: Missing inline documentation for new functions

**Location:** `src/commands/acquire.js:20-28`, `src/commands/acquire.js:47-133`

**Issue:** Two new functions (`commandExists` and `launchVessel`) lack any inline documentation explaining their purpose.

**Code:**

```javascript
function commandExists(command) {
  try {
    execSync(`command -v ${command}`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function launchVessel({ name, target, provider, isPrivate, defaultBranch, manifestPath, existingVessels }) {
  // ... implementation
}
```

**Impact:** Developers won't understand the purpose of these functions without reading through the implementation. This is especially important for `launchVessel` which handles multiple provider scenarios.

**Suggested improvement:**

```javascript
/**
 * Check if a command is available on the system PATH.
 * @param {string} command - The command name to check
 * @returns {boolean} True if command exists and is executable
 */
function commandExists(command) {
  try {
    execSync(`command -v ${command}`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Create a new vessel by initializing a local git repository and optionally
 * creating a remote repository on GitLab or GitHub.
 * @param {Object} options - Launch options
 * @param {string} options.name - Name of the vessel/repository
 * @param {string} [options.target] - Target directory path (relative to manifest)
 * @param {string} [options.provider] - Git provider: 'gitlab' or 'github'
 * @param {boolean} [options.isPrivate] - Whether repository should be private
 * @param {string} options.defaultBranch - Default branch name
 * @param {string} options.manifestPath - Path to fleet manifest
 * @param {Array} existingVessels - Current vessels in manifest
 * @returns {Promise<{name: string, target: string, remote: string|null}>}
 */
async function launchVessel({ name, target, provider, isPrivate, defaultBranch, manifestPath, existingVessels }) {
  // ... implementation
}
```

**Category:** Important

---

## Readability Issues

### Finding 4: CLI help text could be clearer

**Location:** `src/cli.js:85-87`

**Issue:** The usage line for acquire with --launch shows all flags inline which makes it hard to read:

```
fleet acquire --launch <name> [target] [--provider gitlab|github] [--private|--public]
```

**Current text:**
```markdown
fleet acquire --launch <name> [target] [--provider gitlab|github] [--private|--public]
```

**Suggested improvement:**
```markdown
fleet acquire --launch <name> [target]
                  [--provider gitlab|github]
                  [--private|--public]
```

**Why this is better:** Better readability with flags on separate lines, matching common CLI help conventions.

**Category:** Minor

---

## Positive Observations

- CLI help text in cli.js (lines 85-108) has been properly updated with the new --launch, --provider, --private, and --public flags
- The `--launch` feature is documented in the OpenSpec proposal at `openspec/changes/add-acquire-launch/proposal.md` and specs at `openspec/changes/add-acquire-launch/specs/fleet/spec.md`
- Error messages are clear and helpful (e.g., "glab CLI is not installed. Install it from https://gitlab.com/gitlab-org/cli")

---

## Recommendations

**Priority order:**
1. Add missing `--launch` command documentation to README.md
2. Document environment variables in README.md
3. Add inline JSDoc comments to new functions in acquire.js
4. Consider improving CLI help text readability

**Estimated effort:** Quick

---

## Notes

- The OpenSpec documentation is comprehensive and well-structured for this feature
- The code implementation is clean and follows existing patterns
- Only user-facing documentation (README.md) is missing; internal spec docs are complete
- Consider adding a quick example in README showing: `fleet acquire --launch my-project --provider github --private`
