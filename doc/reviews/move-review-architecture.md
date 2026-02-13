# Architecture Review: move

**Branch:** `move`
**Base:** `origin/main`
**Date:** 2026-02-13
**Reviewer:** review-architecture agent
**Model:** gpt-5.2-codex

---

## Summary

**Total findings:** 3
- Critical: 0
- Important: 2 (code duplication, inconsistent manifest loading)
- Minor: 1 (missing safety confirmation)

**Key concerns:**
1. Duplicated `loadManifest` and `manifestExists` functions between reanchor.js and transfer.js
2. Inconsistent manifest parsing approach compared to abandon.js
3. No user confirmation for destructive file move operations

**Positive observations:**
- Consistent import pattern using shared utilities from add.js
- Proper error handling with FleetConfigError
- Good separation of concerns between CLI and command logic
- Clean parameter validation at entry points

---

## Pattern Compliance

### Finding 1: Duplicated manifest loading utilities

**Location:** `src/commands/reanchor.js:6-17` and `src/commands/transfer.js:7-27`

**Issue:** Both reanchor.js and transfer.js define their own `loadManifest` and `manifestExists` helper functions. This duplicates code that could be shared.

**Existing pattern in codebase:**
The codebase already has shared utilities in `add.js`:
- `parseManifestFile(rawContent, manifestPath)` - parses and validates manifest
- `serializeManifest({ includes, crew, vessels })` - serializes manifest back to YAML

**Actual implementation:**
```javascript
// reanchor.js - duplicated function
async function loadManifest(manifestPath) {
  try {
    return await readFile(manifestPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new FleetConfigError(`Manifest not found at ${manifestPath}.`);
    }
    throw error;
  }
}

// transfer.js - identical duplicated function
async function loadManifest(manifestPath) {
  try {
    return await readFile(manifestPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new FleetConfigError(`Manifest not found at ${manifestPath}.`);
    }
    throw error;
  }
}
```

**Impact:**
- Code duplication violates DRY principle
- Inconsistent error messages if one is updated without the other
- More maintenance burden

**Suggested refactoring:**
Extract to a shared module:
```javascript
// src/lib/manifest.js (new file)
import { readFile } from 'node:fs/promises';
import { FleetConfigError } from './config.js';

export async function loadManifest(manifestPath) {
  try {
    return await readFile(manifestPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new FleetConfigError(`Manifest not found at ${manifestPath}.`);
    }
    throw error;
  }
}
```

**Benefits:** Single source of truth, easier maintenance, consistent error handling

**Learning:** When multiple commands need the same utility, extract to a shared module rather than duplicating

**Category:** Important

---

### Finding 2: Inconsistent manifest parsing approach

**Location:** `src/commands/transfer.js:30-37` vs `src/commands/abandon.js:19-38`

**Issue:** transfer.js defines its own inline manifest parsing while abandon.js also defines its own (different) `parseManifest` function. Neither uses the shared `parseManifestFile` from add.js consistently.

**Existing pattern in codebase:**
```javascript
// add.js - shared utility
export function parseManifestFile(rawContent, manifestPath) {
  if (!rawContent.trim()) {
    return { includes: [], crew: undefined, vessels: [] };
  }
  try {
    const parsed = parseSimpleYaml(rawContent);
    return {
      includes: Array.isArray(parsed.includes) ? parsed.includes : [],
      crew: parsed.crew,
      vessels: Array.isArray(parsed.vessels) ? parsed.vessels : [],
    };
  } catch (error) {
    if (error instanceof SimpleYamlError) {
      throw new FleetConfigError(`Failed to parse ${manifestPath}: ${error.message}`);
    }
    throw error;
  }
}
```

**Actual implementation:**
```javascript
// transfer.js - inlines parsing instead of using add.js
const parsedTarget = parseManifestFile(targetRaw, targetManifestPath);

// abandon.js - defines its own parseManifest
function parseManifest(raw, manifestPath) {
  if (!raw.trim()) {
    return { includes: [], vessels: [] };
  }
  // ... duplicate implementation
}
```

**Impact:**
- Inconsistent behavior between commands
- Duplicated validation logic
- Harder to make universal changes to manifest parsing

**Suggested refactoring:**
Use `parseManifestFile` consistently in all commands. The function already handles empty manifests and parsing errors.

**Benefits:** Consistent behavior, shared error handling, easier testing

**Learning:** Prefer shared utilities over local implementations for common operations

**Category:** Important

---

## Design Quality

### Finding 3: Missing safety confirmation for destructive file moves

**Location:** `src/commands/reanchor.js:49-57` and `src/commands/transfer.js:65-73`

**Issue:** The `--move` flag moves actual filesystem directories without user confirmation, unlike `abandon --scuttle` which prompts for confirmation before deleting.

**Evidence:**
```javascript
// reanchor.js - moves files without confirmation
if (moveFiles && resolvedOldTarget && resolvedOldTarget !== resolvedNewTarget) {
  try {
    await rename(resolvedOldTarget, resolvedNewTarget);
    console.log(`[reanchor] Moved files from ${resolvedOldTarget} to ${resolvedNewTarget}`);
  } catch (error) {
    // ...
  }
}
```

**Problems:**
1. Accidental data loss if user typos target path
2. No undo mechanism
3. Unlike abandon.js, no confirmation prompt

**Suggested refactoring:**
Add confirmation like abandon.js:
```javascript
async function confirmMove(oldTarget, newTarget) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((resolve) => 
    rl.question(`Move files from ${oldTarget} to ${newTarget}? [y/N] `, resolve)
  );
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}
```

**Design rationale:** Destructive operations should require explicit user confirmation

**Learning:** Destructive operations (moving/deleting files) should always confirm with the user

**Category:** Minor

---

## Positive Patterns

### Strength 1: Good use of shared utilities from add.js

**Location:** `src/commands/reanchor.js:4`, `src/commands/transfer.js:4`

**What's done well:** Both commands import and use `parseManifestFile` and `serializeManifest` from add.js, following the established pattern.

**Code:**
```javascript
import { parseManifestFile, serializeManifest } from './add.js';
```

**Why this is good:**
- Consistent YAML handling across commands
- Shared serialization logic ensures uniform manifest format
- Easier to maintain single serialization function

**Learning:** Import shared utilities rather than reimplementing common functionality

---

### Strength 2: Proper error handling with FleetConfigError

**Location:** Throughout reanchor.js and transfer.js

**What's done well:** All validation errors throw `FleetConfigError` with descriptive messages, following the pattern from other commands.

**Code:**
```javascript
if (!vesselName) {
  throw new FleetConfigError('Vessel name is required: fleet reanchor <vessel> <new-target> [--move]');
}
```

**Why this is good:**
- Consistent error type allows CLI to handle uniformly
- Clear error messages help users understand what went wrong
- Matches pattern used in abandon.js, acquire.js, etc.

**Learning:** Use domain-specific error types for better error handling

---

### Strength 3: Clean CLI integration

**Location:** `src/cli.js:563-616`

**What's done well:** Command routing and parameter parsing follows existing patterns in the codebase.

**Why this is good:**
- Consistent with other commands
- Easy to understand and maintain
- Proper argument validation before calling command functions

---

## Recommendations

### Immediate Actions (This PR)
1. **Consider adding user confirmation** for `--move` operations to prevent accidental data loss

### Follow-up Tasks
1. Extract shared manifest utilities (`loadManifest`, `manifestExists`) to a new `src/lib/manifest.js` module
2. Update abandon.js to use `parseManifestFile` from add.js instead of its own implementation
3. Consider adding validation that the moved vessel's target directory is a git repository (similar to vessel.js:143-157)

### Technical Debt to Track
- Duplicated manifest loading code across commands
- Inconsistent manifest parsing between abandon.js and other commands

**Overall assessment:** Ready with minor improvements

---

## Learning Opportunities

**For the team:**
1. **DRY principle**: Extract duplicated utilities to shared modules rather than copying
2. **Consistency**: Use existing shared functions (parseManifestFile) instead of local implementations
3. **Safety**: Add user confirmation for destructive filesystem operations

**Resources:**
- Existing utilities in `src/commands/add.js`
- Error handling pattern in `src/commands/abandon.js`
- Confirmation pattern in `src/commands/abandon.js:40-45`

---

## Notes

The architecture is generally sound. The commands follow the established patterns in the codebase with proper separation between CLI argument parsing and business logic. The main improvement opportunity is reducing code duplication by extracting shared manifest utilities.
