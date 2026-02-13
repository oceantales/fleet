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
- Important: 2
- Minor: 1

**Key concerns:**
1. Inconsistent manifest loading between new commands and abandon.js
2. Duplicated helper functions (isPathInside, pathExists) across reanchor.js and transfer.js
3. No user confirmation for destructive file move operations

**Positive observations:**
- New commands now use centralized `lib/manifest.js` for manifest loading
- Proper use of shared utilities (parseManifestFile, serializeManifest) from add.js
- Consistent error handling with FleetConfigError
- Good JSDoc documentation
- Clean CLI integration Compliance

### Finding

---

## Pattern 1: Inconsistent manifest loading

**Location:** `src/commands/abandon.js` vs `src/lib/manifest.js`

**Issue:** The new commands (reanchor.js, rechristen.js, transfer.js) import `loadManifest` from the new centralized `lib/manifest.js`, but `abandon.js` still has its own local implementation.

**Existing pattern in new commands:**
```javascript
// src/commands/reanchor.js
import { loadManifest } from '../lib/manifest.js';
```

**abandon.js still uses local implementation:**
```javascript
// src/commands/abandon.js (lines 8-17)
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
- Inconsistent patterns across the codebase
- Duplicate maintenance burden
- New lib/manifest.js was created but not adopted everywhere

**Suggested refactoring:**
Migrate `abandon.js` to use the centralized utility:
```javascript
// In abandon.js, replace local loadManifest with:
import { loadManifest } from '../lib/manifest.js';
```

**Benefits:** Consistent pattern, single source of truth, easier maintenance

**Learning:** When creating shared utilities, update existing code to use them for consistency

**Category:** Important

---

### Finding 2: Duplicated helper functions

**Location:** `src/commands/reanchor.js` (lines 5-8, 10-17), `src/commands/transfer.js` (lines 8-15, 17-24)

**Issue:** Both `reanchor.js` and `transfer.js` define identical `isPathInside` and `pathExists` helper functions.

**Evidence:**
```javascript
// reanchor.js (lines 5-17)
function isPathInside(childPath, parentPath) {
  const resolvedChild = path.resolve(childPath);
  const resolvedParent = path.resolve(parentPath);
  return resolvedChild.startsWith(resolvedParent + path.sep) || resolvedChild === resolvedParent;
}

async function pathExists(filePath) {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

// transfer.js has identical copies
```

**Problems:**
1. Code duplication violates DRY principle
2. Changes to path validation logic must be made in multiple places
3. Slightly increases bundle size

**Suggested refactoring:**
Extract to shared utility in `lib/manifest.js`:
```javascript
// src/lib/manifest.js
export async function pathExists(filePath) {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export function isPathInside(childPath, parentPath) {
  const resolvedChild = path.resolve(childPath);
  const resolvedParent = path.resolve(parentPath);
  return resolvedChild.startsWith(resolvedParent + path.sep) || resolvedChild === resolvedParent;
}
```

Then import in both commands:
```javascript
import { loadManifest, pathExists, isPathInside } from '../lib/manifest.js';
```

**Benefits:** Centralized logic, easier maintenance, consistent behavior

**Learning:** Extract repeated utility functions to shared modules early

**Category:** Important

---

## Design Quality

### Finding 3: No confirmation for destructive file moves

**Location:** `src/commands/reanchor.js:49-57`, `src/commands/transfer.js:65-73`

**Issue:** The commands automatically move filesystem directories without user confirmation, unlike `abandon --scuttle` which prompts before deletion.

**Evidence (current code):**
```javascript
// reanchor.js - auto-moves without confirmation
if (oldExists && newExists) {
  throw new FleetConfigError(`Both source ${resolvedOldTarget} and target ${resolvedNewTarget} exist...`);
} else {
  await mkdir(path.dirname(resolvedNewTarget), { recursive: true });
  await rename(resolvedOldTarget, resolvedNewTarget);
  console.log(`[reanchor] Moved files from ${resolvedOldTarget} to ${resolvedNewTarget}`);
}
```

**Problems:**
1. Accidental data movement if user typos target path
2. No undo mechanism
3. Unlike abandon.js, no confirmation prompt for destructive operations

**Suggested refactoring:**
Add confirmation like abandon.js:
```javascript
// Similar to abandon.js pattern
async function confirm(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((resolve) => rl.question(question, resolve));
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}
```

**Design rationale:** Destructive operations should require explicit user confirmation

**Learning:** Destructive operations (moving/deleting files) should always confirm with the user

**Category:** Minor

---

## Positive Patterns

### Strength 1: Good use of shared utilities

**Location:** `src/commands/reanchor.js`, `src/commands/rechristen.js`, `src/commands/transfer.js`

**What's done well:** Commands import and use `parseManifestFile` and `serializeManifest` from add.js, and `loadManifest` from lib/manifest.js.

**Code:**
```javascript
import { parseManifestFile, serializeManifest } from './add.js';
import { loadManifest } from '../lib/manifest.js';
```

**Why this is good:**
- Consistent YAML handling across commands
- Shared serialization logic ensures uniform manifest format
- Centralized manifest loading

**Learning:** Import shared utilities rather than reimplementing common functionality

---

### Strength 2: Proper error handling

**Location:** Throughout new command files

**What's done well:** All validation errors throw `FleetConfigError` with descriptive messages.

**Code:**
```javascript
if (!vesselName) {
  throw new FleetConfigError('Vessel name is required: fleet vessel <vessel> reanchor <new-target>');
}
```

**Why this is good:**
- Consistent error type allows CLI to handle uniformly
- Clear error messages help users understand what went wrong
- Matches pattern used in abandon.js, acquire.js, etc.

**Learning:** Use domain-specific error types for better error handling

---

### Strength 3: Good JSDoc documentation

**Location:** All new command files

**What's done well:** Each exported function has comprehensive JSDoc comments with @param, @returns, and @throws.

**Code:**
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

**Why this is good:** Enables IDE autocompletion and documents API for future developers

---

## Recommendations

### Immediate Actions (This PR)
1. **Consider adding user confirmation** for file move operations to prevent accidental data movement

### Follow-up Tasks
1. **Extract duplicate helper functions**: Move `isPathInside` and `pathExists` to `lib/manifest.js` and update imports
2. **Migrate abandon.js**: Update to use centralized `loadManifest` from `lib/manifest.js`
3. **Add pathExists to lib/manifest.js**: Export the function for reuse

### Technical Debt to Track
- Duplicated `isPathInside` and `pathExists` in reanchor.js and transfer.js
- Inconsistent manifest loading between abandon.js and new commands

**Overall assessment:** Ready with minor improvements suggested

---

## Learning Opportunities

**For the team:**
1. **DRY principle**: Extract duplicated utilities to shared modules rather than copying
2. **Consistency**: When creating new shared utilities (lib/manifest.js), migrate existing code to use them
3. **Safety**: Destructive operations (moving/deleting files) should confirm with the user

**Resources:**
- Shared utilities in `src/commands/add.js`
- New centralized utilities in `src/lib/manifest.js`
- Confirmation pattern in `src/commands/abandon.js:40-45`

---

## Notes

The architecture is generally sound. The commands follow established patterns with proper separation between CLI and business logic. The main improvements are reducing code duplication by extracting helper functions to lib/manifest.js and ensuring consistency with abandon.js. The code quality is good with proper error handling and documentation.
