# Architecture Review: vessel-creation

**Branch:** `vessel-creation`
**Base:** `origin/main`
**Date:** 2026-02-14
**Reviewer:** review-architecture agent
**Model:** gpt-5.2-codex

---

## Summary

**Total findings:** 3
- Critical: 1 (layer violation with subprocess execution)
- Important: 1 (missing abstraction for CLI command execution)
- Minor: 1 (inconsistent error handling)

**Key concerns:**
1. Using `execSync` directly violates the established pattern of using the `runGit` abstraction
2. The `launchVessel` function mixes multiple responsibilities (directory creation, git init, remote creation, manifest updates)
3. CLI argument parsing in cli.js is manual and doesn't follow any existing pattern

**Positive observations:**
- The feature correctly integrates with the existing manifest system via `appendVesselToManifest`
- The `--launch` flag approach aligns with CLI design patterns
- Environment variable configuration follows 12-factor app principles

---

## Pattern Compliance

### Finding 1: Direct use of `execSync` violates git abstraction pattern

**Location:** `src/commands/acquire.js:65-95`

**Issue:** The new code uses `execSync` directly for executing `glab` and `gh` CLI tools, bypassing the established `runGit` pattern in `src/lib/git.js`.

**Existing pattern in codebase:**
All git operations in the codebase use the `runGit` function from `src/lib/git.js`, which provides:
- Consistent error handling via `GitCommandError`
- Helpful hints for common errors (permission denied, network issues)
- Proper cwd handling
- Async/await interface

```javascript
// src/lib/git.js:69-78 (existing pattern)
export async function runGit(args, { cwd, capture = true } = {}) {
  const options = {
    cwd,
    maxBuffer: 10 * 1024 * 1024,
    env: process.env,
  };
  if (capture) {
    const { stdout } = await execGit(args, options);
    return stdout;
  }
  // ...
}
```

**Actual implementation:**
```javascript
// src/commands/acquire.js:65-95 (current code)
const output = execSync(`glab repo create ${vesselName} --${visibility} ...`, {
  cwd: effectiveTarget,
  encoding: 'utf-8',
});
```

**Impact:**
- Inconsistent error handling - git errors have rich context, but glab/gh errors are raw
- Synchronous execution blocks the event loop
- No timeout handling for potentially long-running operations
- No ability to capture stderr separately

**Suggested refactoring:**
Create a new abstraction in `src/lib/` for running external CLI commands:

```javascript
// src/lib/cli.js (new file)
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export class CliCommandError extends Error {
  constructor(message, { cause, command } = {}) {
    super(message);
    this.name = 'CliCommandError';
    this.cause = cause;
    this.command = command;
  }
}

export async function runCli(command, args, { cwd, capture = true, timeout = 30000 } = {}) {
  try {
    if (capture) {
      const { stdout } = await execFileAsync(command, args, {
        cwd,
        maxBuffer: 10 * 1024 * 1024,
        timeout,
      });
      return stdout;
    }
    // Handle non-capturing case...
  } catch (error) {
    throw new CliCommandError(`${command} ${args.join(' ')} failed: ${error.message}`, {
      cause: error,
      command: `${command} ${args.join(' ')}`,
    });
  }
}
```

Then use it in acquire.js:

```javascript
import { runCli } from '../lib/cli.js';

const output = await runCli('glab', ['repo', 'create', vesselName, `--${visibility}`, ...]);
```

**Benefits:**
- Consistent error handling with custom error class
- Async execution (non-blocking)
- Timeout support for long-running commands
- Follows existing patterns in the codebase

**Learning:** When the codebase has established patterns for external command execution, follow them even for new tools. This provides consistency, better error handling, and makes the codebase more maintainable.

**Category:** Critical

---

## Design Quality

### Finding 2: `launchVessel` violates Single Responsibility Principle

**Location:** `src/commands/acquire.js:47-138`

**Issue:** The `launchVessel` function handles multiple distinct responsibilities:
1. Directory creation
2. Git initialization
3. README creation
4. Remote repository creation (provider-specific logic)
5. Git remote configuration
6. Manifest update

**SOLID Principle Violated:** Single Responsibility

**Evidence:**
```javascript
async function launchVessel({ name, target, provider, isPrivate, defaultBranch, manifestPath, existingVessels }) {
  // Responsibility 1: Directory creation
  await mkdir(effectiveTarget, { recursive: true });
  
  // Responsibility 2: Git initialization
  await runGit(['init', '-b', defaultBranch], { cwd: effectiveTarget });
  
  // Responsibility 3: README creation
  await writeFile(readmePath, `# ${vesselName}\n\nCreated via Fleet.\n`);
  
  // Responsibility 4: Remote creation (with branching logic for provider)
  if (provider === 'gitlab') {
    // GitLab-specific logic
  } else if (provider === 'github') {
    // GitHub-specific logic
  }
  
  // Responsibility 5: Remote configuration
  await runGit(['remote', 'add', 'origin', remoteUrl], { cwd: effectiveTarget });
  
  // Responsibility 6: Manifest update
  await appendVesselToManifest({ ... });
}
```

**Problems:**
1. Hard to test - each responsibility needs different test setup
2. Provider logic will grow unwieldy as more providers are added
3. The function is 90+ lines, making it hard to understand at a glance
4. Changes to one responsibility risk breaking others

**Suggested refactoring:**

Extract separate functions:

```javascript
// src/commands/acquire.js

async function initializeLocalRepository({ name, target, defaultBranch, manifestPath, existingVessels }) {
  await mkdir(target, { recursive: true });
  await runGit(['init', '-b', defaultBranch], { cwd: target });
  
  const readmePath = path.join(target, 'README.md');
  await writeFile(readmePath, `# ${name}\n\nCreated via Fleet.\n`);
  await runGit(['add', 'README.md'], { cwd: target });
  await runGit(['commit', '-m', 'Initial commit'], { cwd: target });
  
  return target;
}

async function createRemoteRepository({ provider, name, isPrivate, target }) {
  const providerImpl = getProviderImplementation(provider);
  return providerImpl.createRemote({ name, isPrivate, cwd: target });
}

function getProviderImplementation(provider) {
  const providers = {
    gitlab: GitLabProvider,
    github: GitHubProvider,
  };
  const Provider = providers[provider];
  if (!Provider) {
    throw new FleetConfigError(`Unknown provider: ${provider}`);
  }
  return new Provider();
}

class GitLabProvider {
  async createRemote({ name, isPrivate, cwd }) {
    // glab-specific implementation
  }
}

class GitHubProvider {
  async createRemote({ name, isPrivate, cwd }) {
    // gh-specific implementation
  }
}
```

**Design rationale:** This follows the Strategy pattern, making it easy to add new providers without modifying core logic. Each class has a single responsibility.

**Learning:** When a function grows beyond 30-40 lines or handles multiple "how" questions (how to create dir, how to init git, how to create remote), it's a sign to extract responsibilities.

**Category:** Important

---

## Layer Violations

### Finding 3: Business logic in CLI layer

**Location:** `src/cli.js:401-514`

**Issue:** The CLI layer (`src/cli.js`) contains business logic that should be in the command layer (`src/commands/acquire.js`). Specifically:
- Computing effective values from environment variables
- Determining launch mode vs acquire mode
- Setting up the `launch` configuration object

**Current code (in cli.js):**
```javascript
// This belongs in acquire.js or a dedicated config module
let effectiveProvider = launchProvider || process.env.FLEET_DEFAULT_PROVIDER || null;
let effectivePrivate = launchPrivate;
if (effectivePrivate === null && process.env.FLEET_DEFAULT_VISIBILITY) {
  effectivePrivate = process.env.FLEET_DEFAULT_VISIBILITY === 'private';
}
const defaultBranch = process.env.FLEET_DEFAULT_BRANCH || 'main';

// This state management belongs in the command
if (launchMode) {
  launchName = remoteArg;
  launchTarget = target;
  target = null;
  effectiveRemote = null;
}
```

**Why this matters:**
- CLI should only parse arguments and delegate to commands
- Business logic in CLI makes it harder to test
- Other entry points (API, tests) can't reuse the logic

**Suggested refactoring:**
Move configuration resolution to acquire.js:

```javascript
// src/commands/acquire.js

export function resolveLaunchConfig({ launchMode, launchProvider, launchPrivate, positional }) {
  if (!launchMode) return null;
  
  return {
    name: positional[0],
    target: positional[1],
    provider: launchProvider || process.env.FLEET_DEFAULT_PROVIDER || null,
    private: resolveEffectiveVisibility(launchPrivate),
    defaultBranch: process.env.FLEET_DEFAULT_BRANCH || 'main',
  };
}

function resolveEffectiveVisibility(launchPrivate) {
  if (launchPrivate !== null) return launchPrivate;
  if (process.env.FLEET_DEFAULT_VISIBILITY) {
    return process.env.FLEET_DEFAULT_VISIBILITY === 'private';
  }
  return true; // default to private
}
```

Then in cli.js:

```javascript
const launchConfig = resolveLaunchConfig({
  launchMode,
  launchProvider,
  launchPrivate,
  positional,
});

await acquireVessel({
  manifestPath: fleet.manifestPath,
  existingVessels: vessels,
  remote: launchConfig ? null : positional[0],
  target: launchConfig ? null : positional[1],
  name: launchConfig ? launchConfig.name : providedName,
  description,
  fleetPath,
  launch: launchConfig,
});
```

**Benefits:**
- CLI remains thin (only argument parsing)
- Configuration logic is testable in isolation
- Other entry points can reuse the configuration resolution
- Clearer separation of concerns

**Learning:** The CLI layer should be a "thin wrapper" that parses arguments and delegates to command implementations. Any logic beyond argument parsing is a sign of layer mixing.

**Category:** Important

---

## Architectural Improvements

### Finding 4: Manual CLI argument parsing has no abstraction

**Location:** `src/cli.js:401-514`

**Context:** This is a broader architectural issue, not specific to the launch feature, but relevant to the changes.

**Current approach:**
Manual argument parsing with large switch/if statements:

```javascript
for (let i = 0; i < commandArgs.length; i += 1) {
  // 50+ lines of argument handling
  if (arg === '--launch') { ... }
  if (arg === '--provider' || arg === '-p') { ... }
  if (arg === '--private') { ... }
}
```

**Observation:**
- No use of existing CLI parsing libraries (commander, yargs, meow)
- Error handling is inconsistent (some use `console.error`, others throw)
- No built-in help generation
- No validation of argument types

**Code examples:**
The codebase already has `minimist`-style parsing in other places but cli.js uses manual parsing:

```javascript
// Current approach (manual)
if (arg === '--provider') {
  const next = commandArgs[i + 1];
  if (!next || next.startsWith('-')) {
    console.error('Missing provider after --provider');
    process.exitCode = 1;
    return;
  }
  launchProvider = next;
  i += 1;
}
```

**Improvement opportunity:**
Consider using a CLI argument parsing library:

```javascript
// Proposed approach (using a library)
const parser = new ArgumentParser({
  commands: {
    acquire: {
      options: {
        '--launch': Boolean,
        '--provider': String,
        '--private': Boolean,
        '--public': Boolean,
        '--name': String,
      },
    },
  },
});
```

**Benefits:**
- Built-in error handling
- Automatic help text generation
- Type validation
- Shorter, more maintainable code

**Implementation strategy:**
1. This PR: Keep current approach (consistency with rest of cli.js)
2. Follow-up: Create a task to evaluate CLI parsing abstraction for entire cli.js

**Rationale for follow-up:** Refactoring the entire CLI argument parsing is outside the scope of this PR. However, the inconsistency between the new launch flags and other flags should be addressed consistently.

**Learning:** Manual argument parsing scales poorly. For features with multiple flags, consider using established CLI parsing libraries to reduce boilerplate and improve robustness.

**Category:** Minor

---

## Dependency Management

No significant dependency management issues found in this PR. The code correctly:
- Imports dependencies at the top of files
- Uses dependency injection for manifest operations
- Follows existing dependency patterns

---

## Positive Patterns

### Strength 1: Good integration with existing manifest system

**Location:** `src/commands/acquire.js:130-140`

**What's done well:** The code correctly uses `appendVesselToManifest` from `src/commands/add.js`, following the existing pattern for adding vessels to the manifest.

**Code:**
```javascript
await appendVesselToManifest({
  manifestPath,
  existingVessels,
  vessel: {
    name: vesselName,
    remote: manifestRemote,
    target: effectiveTarget,
  },
  operationLabel: 'launch',
});
```

**Why this is good:**
- Reuses existing, tested manifest update logic
- Consistent user output format
- Proper handling of duplicate checking

**Learning:** Always look for existing abstractions before writing new code. The `appendVesselToManifest` function handles edge cases like duplicate detection that would need to be reimplemented if the code didn't use it.

---

### Strength 2: Proper use of environment variable defaults

**Location:** `src/cli.js:541-547`

**What's done well:** The implementation follows 12-factor app principles for configuration:

```javascript
let effectiveProvider = launchProvider || process.env.FLEET_DEFAULT_PROVIDER || null;
let effectivePrivate = launchPrivate;
if (effectivePrivate === null && process.env.FLEET_DEFAULT_VISIBILITY) {
  effectivePrivate = process.env.FLEET_DEFAULT_VISIBILITY === 'private';
}
const defaultBranch = process.env.FLEET_DEFAULT_BRANCH || 'main';
```

**Why this is good:**
- CLI flags override environment variables (correct precedence)
- Clear fallback chain
- Sensible defaults (private repositories, main branch)

**Learning:** Configuration should follow a clear precedence: CLI flags > environment variables > config files > hardcoded defaults.

---

## Recommendations

### Immediate Actions (This PR)
1. **Critical:** Extract subprocess execution into a reusable module (`src/lib/cli.js`) following the `runGit` pattern
2. **Important:** Consider extracting provider logic into separate classes (Strategy pattern) - can be a follow-up task

### Follow-up Tasks
1. Refactor CLI argument parsing to use a library or at least centralize the parsing logic
2. Extract `launchVessel` responsibilities into separate functions for testability
3. Move environment variable resolution from cli.js to acquire.js

### Technical Debt to Track
- Direct `execSync` usage bypasses error handling abstraction
- Large function (`launchVessel`) that handles multiple responsibilities
- CLI layer contains business logic that should be in command layer

**Overall assessment:** Needs refactoring (Critical finding for execSync should be addressed)

---

## Learning Opportunities

### For the team:
1. **Follow existing patterns:** When the codebase has established abstractions (like `runGit`), use them even for new external tools
2. **Single Responsibility:** Functions should do one thing well. 90+ line functions handling multiple concerns are hard to maintain and test
3. **Layer separation:** CLI should be thin - parse arguments and delegate. Business logic belongs in command modules
4. **Configuration precedence:** CLI flags > env vars > config files > defaults

### Resources:
- `src/lib/git.js` - Example of proper command execution abstraction
- `src/commands/add.js` - Example of `appendVesselToManifest` for manifest operations
- `src/cli.js:400-600` - Current CLI argument parsing (for reference)

---

## Notes

The `--launch` feature is a valuable addition that simplifies the user workflow. The architectural concerns raised are about code quality and maintainability rather than functional correctness. The core feature logic is sound and integrates well with existing systems.

The most critical issue is the direct use of `execSync` which bypasses the error handling patterns established in the codebase. Addressing this will improve error messages for users and make the codebase more consistent.
