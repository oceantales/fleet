# Architecture Review: move

**Branch:** `move`
**Base:** `origin/main`
**Date:** 2026-02-13
**Reviewer:** review-architecture agent
**Model:** gpt-5.2-codex

---

## Summary

**Total findings:** 4
- Critical: 0
- Important: 2
- Minor: 2

**Key concerns:**
1. The `reanchorVessel` function now handles both moving and renaming - violates Single Responsibility Principle
2. Target path logic changed from absolute to relative in `add.js` - could cause migration issues for existing manifests

**Positive observations:**
- Excellent consolidation of related vessel operations (`rechristen` → `reanchor`)
- Clean CLI interface with intuitive `--name` flag
- Consistent pattern for target path construction across commands
- Good use of shared utilities from `lib/manifest.js`

---

## Pattern Compliance

### Finding 1: Path Resolution Pattern Change

**Location:** `src/commands/add.js:373`

**Issue:** Default target path changed from absolute to relative

**Existing pattern in codebase:**
```javascript
// Before this PR
const manifestDir = path.dirname(manifestPath);
const defaultTarget = path.join(manifestDir, candidateName);
```

**Actual implementation:**
```javascript
// After this PR
const defaultTarget = candidateName;
```

**Impact:**
- Inconsistent with other commands that use absolute path resolution internally
- May break scripts that depend on absolute paths in manifest
- Makes debugging harder since target paths now vary based on manifest location

**Suggested refactoring:**
```javascript
// Keep relative but add clarity
// Default target is relative to manifest directory
const defaultTarget = candidateName;
```

**Benefits:** Clearer intent

**Learning:** When changing path resolution behavior, document the rationale and migration path

**Category:** Important

---

## Design Quality

### Finding 2: Dual Responsibility in reanchorVessel

**Location:** `src/commands/reanchor.js:18-107`

**Issue:** The `reanchorVessel` function now handles both:
1. Moving a vessel's target location (reanchor)
2. Renaming a vessel (rechristen)

**SOLID Principle Violated:** Single Responsibility

**Evidence:**
```javascript
export async function reanchorVessel({
  manifestPath,
  vesselName,
  newTarget,
  newName,  // This parameter adds renaming capability
}) {
  // ... handles both moving files AND renaming
  const effectiveName = newName || vesselName;
  const effectiveTarget = path.join(newTarget, effectiveName);
  // ... both operations intertwined
}
```

**Problems:**
1. Function does two distinct things - harder to test
2. If either operation fails, partial state is confusing
3. More complex error handling needed
4. Harder to reuse just the move or rename logic

**Suggested refactoring:**
```javascript
// Separate into two focused functions
export async function reanchorVessel({ manifestPath, vesselName, newTarget }) {
  // Only handles moving - single responsibility
}

export async function renameVessel({ manifestPath, vesselName, newName }) {
  // Only handles renaming - single responsibility
}

// Combined command can call both
export async function reanchorAndRenameVessel({ manifestPath, vesselName, newTarget, newName }) {
  // Orchestrates both operations
}
```

**Design rationale:** Smaller, focused functions are easier to test, maintain, and reason about

**Learning:** The Single Responsibility Principle isn't just for classes - functions should also have one reason to change

**Category:** Important

---

### Finding 3: Target Path Construction Now Consistent

**Location:** `src/commands/transfer.js:65`

**Issue:** This is actually a positive change - documenting for consistency

**Current implementation:**
```javascript
const effectiveName = vessel.name;
const finalTarget = newTarget ? path.join(newTarget, effectiveName) : vessel.target;
```

**Why this is good:**
- Consistent with how `reanchor` handles target paths
- The vessel name is automatically appended, which is better UX
- Reduces user cognitive load

**Benefits:**
- Consistent behavior across commands
- Predictable target paths

**Learning:** Consistent patterns across commands reduce cognitive load for users

**Category:** Minor (positive)

---

## Layer Violations

### Finding 4: No Layer Violations Found

The code follows proper layering:
- CLI logic stays in `cli.js`
- Business logic in `commands/*.js`
- Shared utilities in `lib/*.js`
- Proper separation maintained

---

## Architectural Improvements

### Observation: Excellent Command Consolidation

**Context:** The `rechristen` command was removed and merged into `reanchor`

**What's done well:**
- Reduces CLI surface area
- Keeps related operations together
- Maintains backward compatibility via `--name` flag
- Intuitive UX

**Code:**
```javascript
// Old way (removed)
fleet vessel ocean-app rechristen ocean-service

// New way (combined)
fleet vessel ocean-app reanchor apps/ --name ocean-service
```

**Benefits:**
- Users who want to move and rename can do it in one command
- Consolidation is sensible because moving and renaming are often done together

**Learning:** When commands are thin wrappers around similar operations, consider consolidation for better UX

---

## Positive Patterns

### Strength 1: Good Use of Shared Utilities

**Location:** `src/commands/reanchor.js`

**What's done well:** Commands import and use `parseManifestFile` and `serializeManifest` from add.js, and `loadManifest`, `pathExists`, `isPathInside` from lib/manifest.js.

**Code:**
```javascript
import { parseManifestFile, serializeManifest } from './add.js';
import { loadManifest, pathExists, isPathInside } from '../lib/manifest.js';
```

**Why this is good:**
- Consistent YAML handling across commands
- Shared serialization logic ensures uniform manifest format
- Centralized manifest loading
- Previous review findings about duplication have been addressed

---

### Strength 2: Proper Error Handling

**Location:** Throughout command files

**What's done well:** All validation errors throw `FleetConfigError` with descriptive messages.

**Code:**
```javascript
if (!vesselName) {
  throw new FleetConfigError('Vessel name is required: fleet vessel <vessel> reanchor <new-target> [--name <new-name>]');
}
```

**Why this is good:**
- Consistent error type allows CLI to handle uniformly
- Clear error messages help users understand what went wrong
- Matches pattern used in other commands

---

### Strength 3: Good JSDoc Documentation

**Location:** `src/commands/reanchor.js`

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
 * @param {string} [options.newName] - Optional new name for the vessel
 * @returns {Promise<void>}
 * @throws {FleetConfigError} If vessel name is missing, target is missing, or path validation fails
 */
```

---

## Recommendations

### Immediate Actions (This PR)
1. Add migration note in changelog about `rechristen` deprecation
2. Document the path resolution change in `add.js` for users migrating

### Follow-up Tasks
1. Consider splitting `reanchorVessel` into separate `moveVessel` and `renameVessel` functions for better SRP
2. Add integration test covering `reanchor --name` to prevent regression

### Technical Debt to Track
- The dual-purpose `reanchorVessel` function (SRP violation)
- Path resolution behavior change in `add.js` may need documentation

**Overall assessment:** Ready with minor changes - the consolidation is well done, but the dual responsibility in reanchor should be addressed in follow-up

---

## Learning Opportunities

**For the team:**
1. **Single Responsibility extends to functions** - A function should do one thing. Combining reanchor + rename was pragmatic but creates technical debt.
2. **Path resolution consistency matters** - Changes to how paths are stored (absolute vs relative) can break external tooling
3. **Command consolidation is good** - When operations are frequently done together, combining them improves UX
4. **Address previous review findings** - The duplicate helper functions from earlier have been properly addressed by using shared utilities

**Resources:**
- See `src/lib/manifest.js` for shared utilities
- Review `src/commands/transfer.js` for consistent target path pattern

---

## Notes

This PR makes sensible UX improvements by consolidating `rechristen` into `reanchor`. The code is clean and follows existing patterns. The main architectural concern is the dual responsibility in the refactored function, which should be addressed in a follow-up to maintain long-term maintainability.

Previous findings about duplicated helper functions (isPathInside, pathExists) and inconsistent manifest loading have been addressed - the code now properly uses shared utilities from `lib/manifest.js`.
