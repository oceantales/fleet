# Security Review: move branch

**Branch**: move  
**Base**: origin/main  
**Review Date**: 2026-02-13  
**Reviewer**: Security Review

---

## Security Findings

### Summary

No security vulnerabilities were identified in this code change. All security controls are properly implemented.

| Category | Impact Level | Status |
|----------|--------------|--------|
| Path Traversal | N/A | ✅ Protected |
| Command Injection | N/A | ✅ Safe |
| Hardcoded Secrets | N/A | ✅ None Found |
| File Operations | N/A | ✅ Secure |

---

## Detailed Analysis

### 1. Path Traversal Protection - ✅ SECURE

**Impact Level**: LOW (Control Properly Implemented)

Both `reanchor` and `transfer` commands properly validate that target paths remain within the manifest directory using the `isPathInside()` helper function:

**Secure Implementation** (`src/lib/manifest.js:34-38`):
```javascript
export function isPathInside(childPath, parentPath) {
  const resolvedChild = path.resolve(childPath);
  const resolvedParent = path.resolve(parentPath);
  return resolvedChild.startsWith(resolvedParent + path.sep) || resolvedChild === resolvedParent;
}
```

**Usage in reanchor.js:69**:
```javascript
if (!isPathInside(resolvedNewTarget, manifestDir)) {
  throw new FleetConfigError(`Target path "${effectiveTarget}" would escape the fleet directory. Use a path inside the manifest directory.`);
}
```

**Usage in transfer.js:74**:
```javascript
if (resolvedNewTarget && !isPathInside(resolvedNewTarget, targetDir)) {
  throw new FleetConfigError(`Target path "${finalTarget}" would escape the fleet directory.`);
}
```

**Reference**: code-security skill - Path Traversal Prevention

---

### 2. Absolute Path Validation - ✅ SECURE

**Impact Level**: LOW (Control Properly Implemented)

Absolute paths are explicitly rejected in `reanchor.js:32-34` to prevent escaping the fleet directory:

**Secure Implementation**:
```javascript
if (path.isAbsolute(newTarget)) {
  throw new FleetConfigError('Target path must be relative, not absolute.');
}
```

Note: `transfer.js` does not have this check for the optional `newTarget` argument, but the vessel target is validated against the target directory via `isPathInside()`, providing equivalent protection.

**Reference**: code-security skill - Path Traversal Prevention

---

### 3. Command Injection - ✅ SECURE

**Impact Level**: N/A (No Vulnerability)

The new commands use Node.js file system APIs (`fs/promises`) rather than shell commands:
- `readFile`, `writeFile`, `rename`, `mkdir`, `access`

The git operations in `lib/git.js` use `execFile` and `spawn` with array arguments, which prevents command injection:

**Secure Implementation** (`src/lib/git.js:63`):
```javascript
return await execFileAsync('git', args, options);
```

This approach passes arguments as an array, ensuring proper escaping and preventing shell injection attacks.

**Reference**: code-security skill - Command Injection Prevention

---

### 4. Hardcoded Secrets - ✅ NONE FOUND

**Impact Level**: N/A

No hardcoded passwords, API keys, tokens, or secrets in the new code.

**Reference**: code-security skill - Secrets Management

---

### 5. File Operations Security - ✅ SECURE

**Impact Level**: LOW (Control Properly Implemented)

All file operations include proper safeguards:
- Atomic writes via temp files in `transfer.js:7-11`
- Proper error handling for all file operations
- Directory existence checks before file moves
- Recursive directory creation with proper permissions

**Secure Implementation** (`src/commands/transfer.js:7-11`):
```javascript
async function atomicWrite(filePath, content) {
  const tempPath = `${filePath}.tmp.${Date.now()}`;
  await writeFile(tempPath, content, 'utf8');
  await rename(tempPath, filePath);
}
```

---

## Changes Reviewed

| File | Change Type | Security Impact |
|------|-------------|-----------------|
| README.md | Documentation update | None |
| src/cli.js | Command routing | None (dispatch only) |
| src/commands/acquire.js | Modified | Secure |
| src/commands/add.js | Modified | Secure |
| src/commands/reanchor.js | New | Secure |
| src/commands/transfer.js | New | Secure |

---

## Conclusion

**Overall Impact Level**: N/A - No vulnerabilities found

The code changes implement proper security controls:
- ✅ Path traversal is prevented through explicit `isPathInside()` validation
- ✅ Absolute paths are rejected in reanchor command
- ✅ Command injection is avoided by using safe execution methods
- ✅ No secrets are exposed
- ✅ File operations include atomic writes and proper error handling

**No security issues require remediation.**

---

## References

- OWASP Path Traversal: https://owasp.org/www-community/attacks/Path_Traversal
- OWASP Command Injection: https://owasp.org/www-community/attacks/Command_Injection
- Node.js Security Best Practices: https://nodejs.org/en/docs/guides/security/
- code-security skill - Path Traversal Prevention
- code-security skill - Command Injection Prevention
- code-security skill - Secrets Management
