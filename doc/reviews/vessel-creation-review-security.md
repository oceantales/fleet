# Security Review: vessel-creation

## Security Findings

### CRITICAL: Command Injection in `commandExists` function

**Location**: `src/commands/acquire.js:22-28`

**Issue**: User-controlled input is passed directly to shell command without sanitization.

**Vulnerable Code**:
```javascript
function commandExists(command) {
  try {
    execSync(`command -v ${command}`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
```

**Fix**:
```javascript
function commandExists(command) {
  const safeCommand = command.replace(/[^a-zA-Z0-9.-]/g, '');
  if (safeCommand !== command) {
    return false;
  }
  try {
    execSync(`command -v ${safeCommand}`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
```

**Reference**: code-security skill - Command Injection Prevention
**Impact**: CRITICAL - Attackers can execute arbitrary shell commands

---

### CRITICAL: Command Injection in `launchVessel` function (glab)

**Location**: `src/commands/acquire.js:85-91`

**Issue**: User-provided `vesselName` is interpolated directly into shell command.

**Vulnerable Code**:
```javascript
const output = execSync(`glab repo create ${vesselName} --${visibility} --description "Created via Fleet" --defaultBranch ${defaultBranch}`, {
  cwd: effectiveTarget,
  encoding: 'utf-8',
});
```

**Fix**:
```javascript
const safeName = vesselName.replace(/[^a-zA-Z0-9._-]/g, '');
if (safeName !== vesselName) {
  throw new FleetConfigError('Invalid vessel name. Use only alphanumeric characters, dots, underscores, and hyphens.');
}
const output = execSync(
  ['glab', 'repo', 'create', safeName, `--${visibility}`, '--description', 'Created via Fleet', '--defaultBranch', defaultBranch],
  { cwd: effectiveTarget, encoding: 'utf-8' }
);
```

**Reference**: code-security skill - Command Injection Prevention
**Impact**: CRITICAL - Attackers can execute arbitrary shell commands via vessel name

---

### CRITICAL: Command Injection in `launchVessel` function (gh)

**Location**: `src/commands/acquire.js:98-104`

**Issue**: User-provided `vesselName` is interpolated directly into shell command.

**Vulnerable Code**:
```javascript
const output = execSync(`gh repo create ${vesselName} --${visibility} --source=. --clone=false --description "Created via Fleet"`, {
  cwd: effectiveTarget,
  encoding: 'utf-8',
});
```

**Fix**:
```javascript
const safeName = vesselName.replace(/[^a-zA-Z0-9._-]/g, '');
if (safeName !== vesselName) {
  throw new FleetConfigError('Invalid vessel name. Use only alphanumeric characters, dots, underscores, and hyphens.');
}
const output = execSync(
  ['gh', 'repo', 'create', safeName, `--${visibility}`, '--source=.', '--clone=false', '--description', 'Created via Fleet'],
  { cwd: effectiveTarget, encoding: 'utf-8' }
);
```

**Reference**: code-security skill - Command Injection Prevention
**Impact**: CRITICAL - Attackers can execute arbitrary shell commands via vessel name

---

### MEDIUM: Path Traversal in target path handling

**Location**: `src/commands/acquire.js:49-56`

**Issue**: User-controlled `target` parameter is used in path construction without validation for path traversal sequences.

**Vulnerable Code**:
```javascript
let effectiveTarget = vesselName;
if (target) {
  effectiveTarget = path.isAbsolute(target) ? target : path.join(manifestDir, target, vesselName);
} else {
  effectiveTarget = path.join(manifestDir, effectiveTarget);
}
```

**Fix**:
```javascript
function validatePath(targetPath, basePath) {
  const resolved = path.resolve(basePath, targetPath);
  if (!resolved.startsWith(basePath)) {
    throw new FleetConfigError('Invalid target path: path traversal detected');
  }
  return resolved;
}
```

**Reference**: code-security skill - Path Traversal Prevention
**Impact**: MEDIUM - Users could potentially write files outside intended directory

---

### LOW: Missing input validation on provider parameter

**Location**: `src/cli.js:484-493`

**Issue**: The provider parameter is validated after it's used, but more importantly, the validation only checks if it's 'gitlab' or 'github' after the fact. The environment variable `FLEET_DEFAULT_PROVIDER` is used without validation.

**Vulnerable Code**:
```javascript
let effectiveProvider = launchProvider || process.env.FLEET_DEFAULT_PROVIDER || null;
```

**Fix**:
```javascript
const validProviders = ['gitlab', 'github', null];
let effectiveProvider = launchProvider || process.env.FLEET_DEFAULT_PROVIDER || null;
if (effectiveProvider && !validProviders.includes(effectiveProvider)) {
  throw new FleetConfigError('Invalid provider. Use "gitlab" or "github".');
}
```

**Reference**: code-security skill - Input Validation
**Impact**: LOW - Currently handled by error, but could be more explicit

---

## Summary

| Severity | Count | Issues |
|----------|-------|--------|
| CRITICAL | 3 | Command injection vulnerabilities in execSync calls |
| MEDIUM | 1 | Path traversal in target path |
| LOW | 1 | Input validation gaps |

## Recommendations

1. **Immediate action required**: Fix all CRITICAL command injection issues before deployment
2. Use array-based argument passing for execSync instead of string interpolation
3. Validate all user inputs (vesselName, target, provider) against allowlists
4. Consider using the `execa` library which provides safer command execution
