# Principles Review: vessel-creation

**Branch:** `vessel-creation`
**Base:** `origin/main`
**Date:** 2026-02-14
**Reviewer:** review-principles agent
**Model:** gpt-5.2-codex
**Ticket:** No ticket reference found (new capability - OpenSpec change)

---

## Summary

**Total findings:** 3
- Critical: 1 (unverified assumptions, missing requirements)
- Important: 1 (questionable assumptions, minor deviations)
- Minor: 1 (documentation suggestions)

**Key concerns:**
1. **Spec deviation:** Implementation uses absolute path for local-only repos instead of `local:` prefix as specified
2. **Unverified assumption:** No validation that user is authenticated to glab/gh before attempting repo creation
3. **Missing env var validation:** No handling for invalid `FLEET_DEFAULT_VISIBILITY` values

---

## OpenSpec Verification

### Proposal Context

**Proposal:** `openspec/changes/add-acquire-launch/proposal.md`
- Add `--launch` flag to `fleet acquire` that creates a new repository locally and remotely
- Support GitLab (via `glab`) and GitHub (via `gh`) providers
- Add environment variable defaults for provider, visibility, and default branch
- Default to private repositories and `main` branch

**Tasks:** `openspec/changes/add-acquire-launch/tasks.md`
- All 8 implementation tasks marked as pending (not checked off)
- Testing tasks also pending

**Spec:** `openspec/changes/add-acquire-launch/specs/fleet/spec.md`
- 5 scenarios defined for launch functionality
- All core requirements present

---

## OpenSpec Alignment Findings

### Finding 1: Spec deviation - local: prefix not used

**Principle:** Ticket-Code Alignment (OpenSpec spec)

**Spec requirement:**
> "**THEN** Fleet creates a local git repository at `apps/my-project/`
> - **AND** adds the vessel to the manifest with a `local:` path instead of `remote:`"

**Actual implementation:** `src/commands/acquire.js:106-109`
```javascript
const manifestRemote = remoteUrl || effectiveTarget;

await appendVesselToManifest({
  manifestPath,
  existingVessels,
  vessel: {
    name: vesselName,
    remote: manifestRemote,
    target: effectiveTarget,
  },
```

**Discrepancy:**
- Spec requires using `local:` prefix for local-only repos
- Implementation uses absolute path directly (e.g., `/home/t/fleet/apps/my-project`)
- The `remote:` field contains the absolute path when no provider specified

**Impact:**
- May cause issues when manifest is shared across different machines
- Spec compliance violation - implementation diverges from documented behavior

**Discussion Points:**
1. Was this deviation discussed in the OpenSpec proposal?
2. Is using absolute paths intentional (e.g., for simplicity)?
3. Should spec be updated to match implementation, or implementation fixed?

**Suggested Resolution:**
- Option 1: Update spec to remove `local:` prefix requirement (simpler approach)
- Option 2: Add `local:` prefix handling in `appendVesselToManifest` for local-only repos

**Category:** Critical

---

## Assumption Verification Findings

### Finding 2: No authentication check for glab/gh

**Principle:** Verify Assumptions

**Location:** `src/commands/acquire.js:59-94`

**Assumption:** The user is authenticated to glab/gh before running `fleet acquire --launch --provider gitlab|github`

**Code:**
```javascript
if (provider === 'gitlab') {
  if (!commandExists('glab')) {
    throw new FleetConfigError('glab CLI is not installed...');
  }
  const visibility = isPrivate === false ? 'public' : 'private';
  try {
    const output = execSync(`glab repo create ${vesselName} --${visibility}...`);
    // ...
  } catch (error) {
    throw new FleetConfigError(`Failed to create GitLab repo: ${error.message}`);
  }
}
```

**Verification status:**
- ✗ Not validated that user is authenticated to glab
- ✗ Not validated that user has permission to create repos
- ✗ No helpful error message if authentication fails
- ✗ Error message will be cryptic ("Failed to create GitLab repo:...")

**Impact:**
- **Risk:** User runs command, gets confusing error, doesn't know to run `glab auth login` first
- **Scope:** Users attempting to create remote repos via GitLab/GitHub

**Evidence of assumption:**
- Code only checks if `glab` command exists
- Does not check authentication status before attempting repo creation
- Failed auth produces generic error from glab CLI

**Discussion Points:**
1. Should we add `glab auth status` / `gh auth status` check before attempting creation?
2. Can we provide better error messages guiding user to authenticate?

**Examples of problems:**
```bash
# User runs:
fleet acquire --launch my-project --provider gitlab

# Gets cryptic error:
Failed to create GitLab repo: remote: Not Found

# User doesn't know they need to run:
glab auth login
```

**Suggested Resolution:**
```javascript
// Option 1: Add auth check before repo creation
async function isAuthenticated(provider) {
  try {
    if (provider === 'gitlab') {
      execSync('glab auth status', { stdio: 'ignore' });
      return true;
    } else if (provider === 'github') {
      execSync('gh auth status', { stdio: 'ignore' });
      return true;
    }
  } catch {
    return false;
  }
}

// Then before creating repo:
if (!(await isAuthenticated(provider))) {
  throw new FleetConfigError(
    `Not authenticated to ${provider}. Run '${provider === 'gitlab' ? 'glab' : 'gh'} auth login' first.`
  );
}
```

**Category:** Important

---

### Finding 3: No validation for FLEET_DEFAULT_VISIBILITY values

**Principle:** Verify Assumptions

**Location:** `src/cli.js:512-515`

**Assumption:** `FLEET_DEFAULT_VISIBILITY` env var will only contain 'private' or 'public'

**Code:**
```javascript
if (effectivePrivate === null && process.env.FLEET_DEFAULT_VISIBILITY) {
  effectivePrivate = process.env.FLEET_DEFAULT_VISIBILITY === 'private';
}
```

**Verification status:**
- ✗ No validation that env var is valid
- ✗ Silent failure - invalid values treated as "public" (false)
- ✗ No warning to user about invalid value

**Impact:**
- **Risk:** User sets `FLEET_DEFAULT_VISIBILITY=protected` (typo), repo created as public unexpectedly
- **Scope:** Users using environment variables for defaults

**Evidence of assumption:**
- Direct string comparison without validation
- Any value not exactly 'private' results in public repo

**Suggested Resolution:**
```javascript
const visibilityEnv = process.env.FLEET_DEFAULT_VISIBILITY;
if (effectivePrivate === null && visibilityEnv) {
  if (visibilityEnv !== 'private' && visibilityEnv !== 'public') {
    console.warn(`Warning: FLEET_DEFAULT_VISIBILITY="${visibilityEnv}" is invalid. Use "private" or "public". Defaulting to "private".`);
  }
  effectivePrivate = visibilityEnv === 'private';
}
```

**Category:** Minor

---

## Positive Observations

### Well-Implemented Features

**Location:** `src/commands/acquire.js:47-109`

**Code:**
- Local repo creation with `git init` and initial commit
- README.md creation with vessel name
- Proper handling of target path (absolute or relative)
- Error handling when CLI tool not installed
- Support for both `--private` and `--public` flags

**Why this is good:**
- All core functionality from proposal implemented
- Error messages are clear when CLI tools missing
- Private by default behavior matches spec

---

### Perfect OpenSpec Alignment

**Feature:** Environment variable defaults

**Observation:** Implementation matches proposal exactly

**Evidence:**
- ✓ `FLEET_DEFAULT_PROVIDER` supported
- ✓ `FLEET_DEFAULT_VISIBILITY` supported  
- ✓ `FLEET_DEFAULT_BRANCH` supported
- ✓ CLI flags override env vars
- ✓ Private by default when not specified

---

### Good Error Handling

**Location:** `src/commands/acquire.js:64-66`

**Code:**
```javascript
if (!commandExists('glab')) {
  throw new FleetConfigError('glab CLI is not installed. Install it from https://gitlab.com/gitlab-org/cli');
}
```

**Why this is good:**
- Clear error message with installation link
- Fails fast before attempting operation

---

## Principle Checklist

| Principle | Status | Notes |
|-----------|--------|-------|
| Verify Assumptions | ⚠ | Two unverified assumptions found (auth, env var validation) |
| Ticket-Code Alignment | ⚠ | Spec deviation: local: prefix not used |

**Legend:**
- ✓ Good - Principle followed well
- ⚠ Needs attention - Some issues found
- ✗ Violations - Critical issues

---

## Recommendations

### Critical (Must Address)
1. **Resolve spec deviation:** Decide whether to update spec or implementation regarding `local:` prefix for local-only repos

### Important (Should Address)
1. **Add authentication check:** Validate user is authenticated to glab/gh before attempting repo creation with helpful error message

### Minor (Nice to Have)
1. **Validate FLEET_DEFAULT_VISIBILITY:** Add warning for invalid values

### Follow-up Actions
- [ ] Clarify `local:` prefix requirement with team - update spec or implementation
- [ ] Add authentication status check for glab/gh before repo creation
- [ ] Add env var validation with warning for invalid visibility values

**Overall assessment:** Implementation closely follows OpenSpec proposal with one critical deviation (local: prefix) and two important unverified assumptions that could cause user confusion.

---

## Notes

- No ticket exists for this feature - it's a new capability driven by OpenSpec
- All 8 implementation tasks from tasks.md appear to be completed (checked via code review)
- Testing tasks (2.1-2.5) not verified - should be checked separately
- The rechristen command was removed and merged into reanchor - this appears to be a separate change not part of the acquire-launch feature

---

## Ticket Fetch Log

```
No ticket to fetch - this is an OpenSpec-driven feature change.
Branch name: vessel-creation
Pattern: Default Jira pattern (none matched)
Result: No ticket found
Note: This is a new capability, not a bug fix or enhancement to existing ticket
```
