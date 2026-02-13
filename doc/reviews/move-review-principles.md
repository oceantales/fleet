# Principles Review: move

**Branch:** `move`
**Base:** `origin/main`
**Date:** 2026-02-13
**Reviewer:** review-principles agent
**Model:** gpt-5.2-codex
**Ticket:** No ticket reference found

---

## Summary

**Total findings:** 2
- Critical: 0
- Important: 1 (unverified assumption)
- Minor: 1 (documentation suggestions)

**Key concerns:**
1. Unverified assumption about null target handling when moveFiles is true
2. No ticket found - cannot verify ticket alignment

---

## Ticket Verification

### No Ticket Found

**Extraction attempt:**
- Branch name: `move`
- Pattern: `[A-Z]+-\d+`
- Result: No match

**Note:** This appears to be a feature implementation (new CLI commands) that should have a ticket for proper tracking and requirements verification.

---

## Assumption Verification Findings

### Finding 1: Unverified assumption about null target with --move flag

**Principle:** Verify Assumptions

**Location:** `src/commands/reanchor.js:46-58`

**Assumption:** When `moveFiles` is true but the vessel has no target (null), the code silently proceeds without moving any files and updates only the manifest.

**Code:**
```javascript
const oldTarget = vessel.target;
const resolvedOldTarget = oldTarget ? path.resolve(manifestDir, oldTarget) : null;

if (moveFiles && resolvedOldTarget && resolvedOldTarget !== resolvedNewTarget) {
  // Only moves if resolvedOldTarget is truthy (not null)
  // If vessel.target is null, this block is skipped silently
}
```

**Verification status:**
- ✗ Not mentioned in ticket (no ticket exists)
- ✗ Not documented in code comments
- ✗ No warning when --move is used with null target
- ✗ No reference to business rules

**Impact:**
- **Risk:** User may expect files to be moved but nothing happens silently
- **Scope:** Users using reanchor with vessels that have no explicit target

**Evidence:** When `vessel.target` is `null`, `resolvedOldTarget` becomes `null`, so the `if` condition fails and the file move is silently skipped.

**Discussion Points:**
1. Is this the intended behavior for vessels without targets?
2. Should users be warned when --move has no effect?
3. Should this be configurable?

**Suggested Resolution:**
```javascript
// Option 1: Add warning for clarity
if (moveFiles && !resolvedOldTarget) {
  console.warn(`[reanchor] Vessel "${vesselName}" has no target, skipping file move.`);
} else if (moveFiles && resolvedOldTarget && resolvedOldTarget !== resolvedNewTarget) {
  // existing move logic
}

// Option 2: Throw error to prevent confusion
if (moveFiles && !resolvedOldTarget) {
  throw new FleetConfigError(`Cannot use --move: Vessel "${vesselName}" has no target.`);
}
```

**Learning:** When feature flags (like --move) have no effect, users should be notified rather than silently continuing.

**Category:** Important

---

### Finding 2: Same null target assumption in transfer command

**Principle:** Verify Assumptions

**Location:** `src/commands/transfer.js:65-75`

**Assumption:** Same as above - when vessel has null target and --move is used, silent skip occurs.

**Code:**
```javascript
const resolvedOldTarget = vessel.target ? path.resolve(sourceDir, vessel.target) : null;

if (moveFiles && resolvedOldTarget && resolvedNewTarget && resolvedOldTarget !== resolvedNewTarget) {
  // Silently skipped when resolvedOldTarget is null
}
```

**Suggested Resolution:** Same as Finding 1 - add warning or error when --move has no effect.

**Category:** Important

---

## Positive Observations

### Well-Handled Error Cases

**Location:** `src/commands/reanchor.js:50-58`, `src/commands/transfer.js:73-85`

**Code:**
```javascript
} catch (error) {
  if (error.code === 'ENOENT') {
    console.warn(`[reanchor] Source target ${resolvedOldTarget} not found, skipping file move.`);
  } else if (error.code === 'ENOTEMPTY' || error.code === 'EEXIST') {
    throw new FleetConfigError(`Target directory ${resolvedNewTarget} already exists...`);
  } else {
    throw new FleetConfigError(`Failed to move files: ${error.message}`);
  }
}
```

**Why this is good:**
- Multiple error cases are handled explicitly
- User gets clear error messages
- Distinguishes between different failure modes

---

### Good Validation

**Location:** `src/commands/reanchor.js:23-38`, `src/commands/transfer.js:26-45`

**Observation:** Both commands validate required parameters (vesselName, target paths) and provide helpful error messages when vessels are not found.

**Evidence:**
- ✓ Input validation with clear error messages
- ✓ Lists known vessels when target not found
- ✓ Validates target manifest exists before transfer

---

## Principle Checklist

| Principle | Status | Notes |
|-----------|--------|-------|
| Verify Assumptions | ⚠ | Null target + --move silent skip needs addressing |
| Ticket-Code Alignment | ✗ | No ticket found - cannot verify |

**Legend:**
- ✓ Good - Principle followed well
- ⚠ Needs attention - Some issues found
- ✗ Violations - Critical issues

---

## Recommendations

### Critical (Must Address)
None

### Important (Should Address)
1. Add warning/error when --move flag has no effect due to null target
2. Create ticket to document this feature for future reference

### Minor (Nice to Have)
1. Document expected behavior when vessel has no target
2. Consider adding integration tests for edge cases

### Follow-up Actions
- [ ] Add warning when --move is used with null target vessel
- [ ] Document this feature in a ticket (if applicable)
- [ ] Consider adding test coverage for null target edge case

**Overall assessment:** Code is generally well-implemented with good error handling. Main issue is unverified assumption about null target behavior with --move flag. Cannot verify ticket alignment as no ticket was found.

---

## Notes

- No Jira ticket found for this branch. Feature adds two new CLI commands: `reanchor` and `transfer`
- Both commands handle the common case of moving vessels well
- The silent skip when --move has no effect could confuse users
- Error handling is comprehensive and user-friendly
