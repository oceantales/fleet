# Security Review: move branch

## Security Findings

### HIGH: Path Traversal in reanchor.js

**Location**: `src/commands/reanchor.js:44`

**Issue**: The `reanchorVessel` function uses `path.resolve()` to compute the new target path but does not validate that the resolved path stays within an expected directory boundary. This allows path traversal attacks where an attacker can move files to arbitrary locations outside the fleet directory.

**Vulnerable Code**:
```javascript
const manifestDir = path.dirname(manifestPath);
const resolvedOldTarget = oldTarget ? path.resolve(manifestDir, oldTarget) : null;
const resolvedNewTarget = path.resolve(manifestDir, newTarget);

if (moveFiles && resolvedOldTarget && resolvedOldTarget !== resolvedNewTarget) {
  await rename(resolvedOldTarget, resolvedNewTarget);
```

**Impact**: HIGH - Attackers can move files to locations outside the intended fleet directory, potentially overwriting system files or accessing sensitive data.

**Fix**:
```javascript
function isPathInside(basePath, targetPath) {
  const resolvedBase = path.resolve(basePath);
  const resolvedTarget = path.resolve(targetPath);
  return resolvedTarget.startsWith(resolvedBase + path.sep);
}

const manifestDir = path.dirname(manifestPath);
const resolvedOldTarget = oldTarget ? path.resolve(manifestDir, oldTarget) : null;
const resolvedNewTarget = path.resolve(manifestDir, newTarget);

// Validate the new target stays within manifest directory
if (!isPathInside(manifestDir, resolvedNewTarget)) {
  throw new FleetConfigError('Target path must be within the fleet directory');
}
```

---

### HIGH: Path Traversal in transfer.js

**Location**: `src/commands/transfer.js:63-68`

**Issue**: Same path traversal vulnerability as reanchor.js. The `transferVessel` function does not validate that the resolved target path stays within an expected directory.

**Vulnerable Code**:
```javascript
const targetDir = path.dirname(targetManifestPath);
const finalTarget = newTarget || vessel.target;
const resolvedNewTarget = finalTarget ? path.resolve(targetDir, finalTarget) : null;
const sourceDir = path.dirname(sourceManifestPath);
const resolvedOldTarget = vessel.target ? path.resolve(sourceDir, vessel.target) : null;

if (moveFiles && resolvedOldTarget && resolvedNewTarget && resolvedOldTarget !== resolvedNewTarget) {
  await rename(resolvedOldTarget, resolvedNewTarget);
```

**Impact**: HIGH - Attackers can move files to arbitrary locations outside the target fleet directory.

**Fix**:
```javascript
function isPathInside(basePath, targetPath) {
  const resolvedBase = path.resolve(basePath);
  const resolvedTarget = path.resolve(targetPath);
  return resolvedTarget.startsWith(resolvedBase + path.sep);
}

const targetDir = path.dirname(targetManifestPath);
const finalTarget = newTarget || vessel.target;
const resolvedNewTarget = finalTarget ? path.resolve(targetDir, finalTarget) : null;

// Validate the new target stays within target directory
if (resolvedNewTarget && !isPathInside(targetDir, resolvedNewTarget)) {
  throw new FleetConfigError('Target path must be within the target fleet directory');
}
```

---

### MEDIUM: Missing Input Validation for Absolute Paths

**Location**: `src/commands/reanchor.js:28-29`, `src/commands/transfer.js:39-40`

**Issue**: Both commands accept user-provided paths without validating whether they are absolute paths that could reference system directories outside the fleet context.

**Vulnerable Code**:
```javascript
const newTarget = reanchorPositional[1];
// ... later used directly
const resolvedNewTarget = path.resolve(manifestDir, newTarget);
```

**Impact**: MEDIUM - Users could accidentally specify absolute paths that resolve outside intended directories. Combined with `--move`, this could unexpectedly move files.

**Fix**:
```javascript
if (path.isAbsolute(newTarget)) {
  throw new FleetConfigError('Absolute paths are not allowed. Use relative paths.');
}
```

---

### LOW: No Validation of Target Directory Existence Before Manifest Write

**Location**: `src/commands/reanchor.js:58-62`, `src/commands/transfer.js:86-90`

**Issue**: After updating vessel targets, the manifest is written but there's no validation that the new target directory exists when `--move` is not specified.

**Impact**: LOW - The vessel will reference a non-existent directory until explicitly checked out.

**Recommendation**: Consider warning users when the target directory doesn't exist and `--move` is not used.

---

## Summary

| Finding | Impact | Category |
|---------|--------|----------|
| Path traversal in reanchor.js | HIGH | Path Traversal |
| Path traversal in transfer.js | HIGH | Path Traversal |
| Missing absolute path validation | MEDIUM | Path Traversal |
| Missing target directory validation | LOW | Code Correctness |

## References

- OWASP Path Traversal: https://owasp.org/www-community/attacks/Path_Traversal
- Node.js Security Best Practices: https://nodejs.org/en/docs/guides/security/
