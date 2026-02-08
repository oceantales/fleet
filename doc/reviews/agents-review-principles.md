# Principles Review: agents

**Branch:** `agents`
**Base:** `origin/main`
**Date:** 2026-02-09
**Reviewer:** review-principles agent
**Model:** gpt-5.3-codex
**Ticket:** No external ticket (OpenSpec-driven)

---

## Summary

**Total findings:** 5
- Critical: 1
- Important: 4
- Minor: 0

**Key concerns:**
1. `update-vessel-name-scoping` spec is added but core behavior is still not implemented.
2. `crew init` and `vessel flag` manifest rewrites rely on lossy parse/serialize and can drop comments/formatting.
3. Agent assistant-suffix validation is not enforced; unknown suffix files are routed as universal agents.

---

## Spec Alignment Findings

### Finding 1: Qualified vessel-name scoping spec not implemented

**Principle:** Spec alignment

**Location:** `src/lib/config.js:171`, `src/commands/status.js:434`

**Issue:** `openspec/changes/update-vessel-name-scoping/specs/fleet/spec.md` requires manifest-scoped uniqueness and qualified names (`<qualifier>/<vessel>`), but implementation still enforces global unique vessel names and unqualified lookup.

**Evidence:**
- Global duplicate rejection remains in loader (`if (this.vesselMap.has(name)) ... Duplicate vessel name ...`).
- Scope resolution still matches only unqualified `v.name === targetArg`.
- Planned tasks for this change are still unchecked in `openspec/changes/update-vessel-name-scoping/tasks.md`.

**Impact:**
- **Risk:** Branch ships spec docs that claim behavior Fleet does not provide.
- **Scope:** All commands relying on vessel scoping (`status`, `crew muster`, `vessel flag`, `logbooks`, etc.) when duplicate names exist across sub-fleets.

**Suggested resolution:**
Either defer/omit this spec change from the branch or implement the scoped-uniqueness + qualified-name resolution end-to-end before treating the change as delivered.

**Category:** Critical

---

### Finding 2: `crew init --target` does not honor tilde path semantics

**Principle:** Spec alignment + verify assumptions

**Location:** `src/commands/crew-init.js:256`

**Issue:** Spec scenario expects `fleet crew init --target ~/repos/ops-agents` to resolve under home, but implementation uses `path.resolve(target)` without `~/` expansion.

**Evidence:**
- `targetDir = target ? path.resolve(target) : ...`
- No `~` handling helper is applied in `crew-init`.

**Impact:**
- **Risk:** Creates unexpected directories like `<cwd>/~/repos/...`.
- **Scope:** Users passing tilde targets; custom target path flows.

**Suggested resolution:**
Reuse existing tilde expansion logic used in config path resolution (`resolveTargetPath` semantics) before `path.resolve`.

**Category:** Important

---

### Finding 3: Unknown assistant suffixes are silently treated as universal agents

**Principle:** Verify assumptions + spec alignment

**Location:** `src/lib/crew.js:71`, `src/commands/muster.js:203`

**Issue:** `add-crew-config` tasks/spec call for enforcing/validating assistant suffix convention and warning on unrecognized suffixes. Current parser falls back to universal distribution (`assistant: null`) for unknown suffixes.

**Evidence:**
- `parseAgentFileName()` returns `{ baseName: withoutExtension, assistant: null }` when suffix is unrecognized.
- `muster` then distributes such files to all assistants.
- No warning emission path exists for unknown assistant suffix files.

**Impact:**
- **Risk:** Misroutes files intended for one assistant into all assistants, causing prompt/tool contamination.
- **Scope:** Any mistakenly named `*.{typo}.md` agent files.

**Suggested resolution:**
Detect suffix-like filenames (`name.something.md`) where `something` is not in configured assistants; emit warning and skip distribution (or require explicit opt-in behavior).

**Category:** Important

---

### Finding 4: Manifest rewrite strategy conflicts with “preserve content” expectation

**Principle:** Verify assumptions + convention adherence

**Location:** `src/commands/vessel.js:116`, `src/commands/crew-init.js:364`, `src/commands/add.js:123`

**Issue:** `vessel flag` spec says non-target content (including comments) must be preserved. Implementation rewrites manifests through parse/serialize, which inherently drops comments and original formatting.

**Evidence:**
- Both commands parse YAML and call `serializeManifest(...)` to regenerate whole file.
- Serializer only emits structured keys and cannot retain original comments/ordering nuances.

**Impact:**
- **Risk:** Surprising manifest churn and loss of human documentation/comments.
- **Scope:** Any manifest modified by `fleet vessel ... flag` or `fleet crew init`.

**Suggested resolution:**
Use targeted text updates for minimal mutations (as design notes suggest) or adopt a YAML library preserving comments/AST formatting.

**Category:** Important

---

### Finding 5: Symlink source existence is assumed at muster time for direct file/dir links

**Principle:** Verify assumptions

**Location:** `src/commands/muster.js:310`, `src/commands/muster.js:330`, `src/commands/muster.js:38`

**Issue:** Muster validates source directories indirectly for agents/commands/skills by listing entries, but `agents_md`, `claude_md`, and `cargo` links are attempted without re-checking current source existence. This can create broken symlinks if sources disappear after config load.

**Evidence:**
- Direct calls to `distributeSymlink(...)` for root files and cargo without `pathExists(sourcePath)` checks.
- Loader warning is only at config-read time, not at operation time.

**Impact:**
- **Risk:** Broken workspace links after source moves/deletions between load and muster execution.
- **Scope:** Root instruction and cargo distribution paths.

**Suggested resolution:**
Add runtime source checks before symlink creation; warn and skip missing sources (consistent with current non-fatal posture).

**Category:** Important

---

## Positive Observations

- The new commands generally follow Fleet's `[label]` console prefix pattern (`[muster]`, `[flag]`, `[skip]`, `[dry-run]`, `[crew-init]`).
- Crew schema parsing covers fleet-level and vessel-level blocks with sensible default assistants and subset validation.
- Status/logbooks integrations are cohesive and reuse shared scoping + crew-resolution helpers.

---

## Principle Checklist

| Principle | Status | Notes |
|-----------|--------|-------|
| Verify Assumptions | ⚠ | Multiple implicit assumptions remain (suffix handling, runtime source existence, tilde target handling). |
| Spec Alignment | ✗ | One added spec (`update-vessel-name-scoping`) is not implemented; other deltas partially diverge. |
| Convention Adherence | ⚠ | Label/output style is consistent; manifest mutation and some error-path patterns are less consistent with expectations. |

---

## Recommendations

### Critical (Must Address)
1. Align `update-vessel-name-scoping` docs/spec/tasks with implementation status (implement or defer).

### Important (Should Address)
1. Expand `crew init --target` to support `~` expansion.
2. Enforce unknown assistant suffix validation/warnings.
3. Reduce manifest rewrite destructiveness for `crew init` and `vessel flag`.
4. Add runtime source-existence guards for `agents_md`, `claude_md`, and `cargo` links.

**Overall assessment:** Solid progress on crew provisioning, but there are meaningful principle-level mismatches between declared spec behavior and current implementation details.
