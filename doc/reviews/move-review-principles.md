# Principles Review: move

**Branch:** `move`
**Base:** `origin/main`
**Date:** 2026-02-13
**Reviewer:** review-principles agent
**Model:** gpt-5.2-codex
**Ticket:** No ticket reference found

---

## Summary

**Total findings:** 3
- Critical: 1 (no ticket reference - scope unclear)
- Important: 2 (undocumented assumptions)

**Key concerns:**
1. No ticket reference found - cannot verify ticket alignment
2. Undocumented assumption about target path resolution in acquire.js
3. Implicit behavioral change in add.js default target

---

## Ticket Verification

### No Ticket Found

**Extraction attempt:**
- Branch name: `move`
- Pattern: `[A-Z]+-\d+`
- Result: No match

**Note:** This appears to be a refactoring that should have a ticket for proper tracking and requirements verification.

---

## Assumption Verification Findings

### Finding 1: Undocumented target path assumption in acquire.js

**Principle:** Verify Assumptions

**Location:** `src/commands/acquire.js:75-82`

**Assumption:** When acquiring an existing repo with a relative target, the target should be joined with the derived vessel name.

**Code:**
```javascript
let effectiveTarget;
if (target && !path.isAbsolute(target)) {
  effectiveTarget = path.join(target, candidateName);
} else {
  effectiveTarget = candidateName;
}
```

**Verification status:**
- ✗ Not mentioned in ticket (no ticket exists)
- ✗ Not documented in code comments
- ✗ No reference to business rules
- ✗ Not discussed in comments

**Impact:**
- **Risk:** Changes behavior from previous version where target was `repoRoot`. Users may expect different behavior.
- **Scope:** Users acquiring existing repos with custom targets

**Discussion Points:**
1. Was this behavior change discussed with users?
2. Is this consistent with other commands (reanchor, transfer)?
3. Should there be a migration path for existing vessels?

**Suggested Resolution:**
```javascript
// Assumption: Relative target paths are joined with vessel name
// for consistency with reanchor and transfer commands
let effectiveTarget;
if (target && !path.isAbsolute(target)) {
  effectiveTarget = path.join(target, candidateName);
} else {
  effectiveTarget = candidateName;
}
```

**Category:** Important

---

### Finding 2: Implicit behavioral change in add.js

**Principle:** Verify Assumptions

**Location:** `src/commands/add.js:373`

**Assumption:** Default target should be just the candidate name (relative), not an explicit path relative to manifest directory.

**Code:**
```javascript
// Old behavior:
const defaultTarget = path.join(manifestDir, candidateName);

// New behavior:
const defaultTarget = candidateName;
```

**Verification status:**
- ✗ Not mentioned in ticket
- ✗ Not documented in code comments
- ✗ No reference to business rules

**Impact:**
- **Risk:** Changes how relative paths are resolved. Previously stored as resolved absolute path, now stored as relative path.
- **Scope:** All new vessels added without explicit target

**Discussion Points:**
1. Why is relative path preferred now?
2. Does this affect existing vessels?
3. Are there edge cases where this breaks?

**Suggested Resolution:**
```javascript
// Use relative path for portability
// The manifest directory is the base for resolution
const defaultTarget = candidateName;
```

**Category:** Important

---

## Ticket Alignment Findings

### Finding 3: No ticket reference

**Principle:** Ticket-Code Alignment

**Location:** Branch-wide

**Ticket requirement:** N/A - no ticket found

**Actual implementation:** Multiple changes:
1. Rechristen merged into reanchor with --name flag
2. acquire.js target path changes
3. add.js default target changes
4. transfer.js target path changes

**Questions:**
1. Is this work tracked in a ticket?
2. Should the branch name include a ticket ID?
3. Are requirements documented elsewhere?

**Impact:**
- Cannot verify ticket-code alignment
- No acceptance criteria to validate
- Makes PR harder to review

**Suggested Resolution:**
Either create a ticket documenting requirements or document them in PR description.

**Category:** Critical

---

## Positive Observations

### Well-Handled Error Cases

**Location:** `src/commands/reanchor.js:43-49`

**Code:**
```javascript
const effectiveName = newName || vesselName;

if (newName && newName !== vesselName) {
  const existingWithNewName = parsed.vessels.find((v) => v.name === newName);
  if (existingWithNewName) {
    throw new FleetConfigError(`Vessel "${newName}" already exists in manifest. Choose a different name.`);
  }
}
```

**Why this is good:**
- Explicit validation for duplicate names
- Clear error message
- Handles edge case gracefully

---

### Good Input Validation

**Observation:** Both reanchor and transfer validate required parameters and provide helpful error messages.

**Evidence:**
- ✓ Input validation with clear error messages
- ✓ Lists known vessels when target not found
- ✓ Validates target manifest exists before transfer

---

## Principle Checklist

| Principle | Status | Notes |
|-----------|--------|-------|
| Verify Assumptions | ⚠ | Two undocumented assumptions found |
| Ticket-Code Alignment | ✗ | No ticket found - cannot verify |

**Legend:**
- ✓ Good - Principle followed well
- ⚠ Needs attention - Some issues found
- ✗ Violations - Critical issues

---

## Recommendations

### Critical (Must Address)
1. Create or reference a ticket documenting requirements for this refactor

### Important (Should Address)
1. Document assumptions in acquire.js about target path resolution
2. Document assumptions in add.js about default target path behavior

### Minor (Nice to Have)
1. Consider CHANGELOG entry for removed rechristen command
2. Document breaking changes if any

### Follow-up Actions
- [ ] Create ticket documenting requirements
- [ ] Add inline comments documenting target path assumptions
- [ ] Consider CHANGELOG entry

**Overall assessment:** Cannot fully verify principles without ticket reference. Code shows good error handling and validation, but assumptions are not documented. Changes appear consistent with consolidating rechristen into reanchor for cleaner CLI.

---

## Notes

This branch refactors the Fleet CLI to:
1. Merge `rechristen` into `reanchor` with `--name` flag
2. Update target path resolution in acquire/add/transfer for consistency

Without a ticket reference, I cannot verify requirements alignment or if this was discussed with stakeholders.
