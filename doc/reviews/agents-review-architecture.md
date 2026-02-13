# Architecture Review: agents

**Branch:** `agents`
**Base:** `origin/main`
**Date:** 2026-02-09
**Reviewer:** review-architecture agent
**Model:** gpt-5.2-codex

---

## Summary

**Total findings:** 4
- Critical: 0
- Important: 4
- Minor: 0

**Key concerns:**
1. Crew link planning logic is duplicated between muster and status, which will drift over time.
2. Manifest parsing/serialization now exists in two implementations (`add.js` and `crew-init.js`).
3. CLI routing in `src/cli.js` is becoming a monolithic command parser with growing branching complexity.

**Positive observations:**
- `src/lib/crew.js` cleanly separates merge/resolution rules from filesystem I/O and is reused by multiple commands.
- New crew-facing operations are split into focused command modules (`muster`, `logbooks`, `crew-init`) instead of being embedded in `cli.js`.
- No circular import cycles were introduced in the changed modules.

---

## Pattern Compliance

### Finding 1: Scope resolution is coupled to `status` command module

**Location:** `src/commands/muster.js:16`, `src/commands/logbooks.js:7`, `src/commands/status.js:413`

**Issue:** Multiple command modules import `scopeVessels` from `status.js`, so a presentation/reporting command now acts as a shared domain utility module.

**Existing pattern in codebase:** Shared behavior typically lives in `src/lib/*` (`git.js`, `backlog.js`, `vessel-context.js`) while command files focus on command behavior.

**Impact:**
- Tight coupling from new crew features to status internals.
- Higher risk of accidental regressions when editing status output features.
- Harder future extraction of status formatting/reporting from status scoping logic.

**Suggested approach:**
- Extract `scopeVessels` and related helpers (`resolveManifestPath`, descendant traversal) into `src/lib/fleet-scope.js`.
- Keep `status.js` focused on report composition and output.

**Learning:** When a helper is consumed by multiple commands, move it out of a command module into a neutral library boundary to prevent hidden architectural gravity.

**Category:** Important

---

## Design Quality

### Finding 2: Crew link planning is duplicated across muster and status

**Location:** `src/commands/muster.js:193`, `src/commands/muster.js:222`, `src/commands/muster.js:245`, `src/commands/status.js:145`

**Issue:** `muster` and `status --crew` each implement separate logic to enumerate expected assistant symlinks from crew config.

**Evidence:**
- `distributeAgents/Commands/Skills` in `muster.js` define the effective target mapping.
- `collectExpectedCrewLinks` in `status.js` independently re-derives the same mapping.

**Problems:**
1. Rule drift risk: one module can add/adjust mapping behavior without the other.
2. Harder testing: both must be tested for identical mapping semantics.
3. Lower confidence in `stale/not mustered` detection correctness over time.

**Suggested refactoring:**
- Add a pure planner in `src/lib/crew-plan.js` (or `src/lib/crew.js`) that yields canonical link intents.
- Let `muster` consume the plan for writes; let `status` consume the same plan for inspection.

**Design rationale:** Single source of truth for mapping rules improves correctness and extension safety (e.g., future crew file types).

**Learning:** If two modules encode the same domain mapping, the mapping is a domain abstraction and should be centralized.

**Category:** Important

---

## Architectural Improvements

### Finding 3: Manifest serialization/parsing is duplicated and divergent

**Context:** `crew-init` introduces its own manifest parser/serializer while `add.js` already contains manifest helpers.

**Code locations:** `src/commands/add.js:35`, `src/commands/add.js:123`, `src/commands/add.js:179`, `src/commands/crew-init.js:110`, `src/commands/crew-init.js:163`, `src/commands/crew-init.js:229`

**Observation:** Two independent implementations now own YAML serialization behavior for includes/vessels/crew.

**Impact:**
- Future manifest shape changes must be implemented twice.
- Inconsistent serialization edge-case behavior becomes likely.
- Increased regression surface for config-related features.

**Improvement opportunity:**
- Extract manifest I/O into a dedicated shared module (`src/lib/manifest.js`) with:
  - `parseManifestFile(raw, path)`
  - `serializeManifest(data)`
  - optional mutation helpers for vessel/include/crew updates.

**Implementation strategy:**
1. Keep current behavior in this branch.
2. Follow-up refactor: move all manifest helpers to shared module.
3. Update `add.js`, `crew-init.js`, and `vessel.js` to consume the shared API.

**Learning:** When write-format logic becomes business critical, one serializer is safer than many similar serializers.

**Category:** Important

---

## Dependency Management

### Finding 4: CLI orchestration is accumulating parser and workflow responsibilities

**Location:** `src/cli.js:258` onward (notably `acquire`, `crew`, `logbooks`, `status`, `vessel` branches)

**Issue:** `cli.js` now contains extensive argument parsing, alias handling, flow orchestration, and command-specific validation across many branches.

**Problems:**
- New crew namespace and vessel subcommands increased branching complexity.
- Similar flag parsing patterns are repeated (`--name`, `--target`, `--muster`, `--push`, scoped args).
- Extending future crew capabilities likely requires touching a large central switch.

**Suggested approach:**
- Introduce a declarative command/subcommand registry with dedicated parsers per command (`commands/*/parse.js` pattern), keeping `cli.js` as dispatcher.
- Alternatively adopt a lightweight parser library while preserving current UX.

**Benefits:** Better extensibility for future crew features, clearer test boundaries, and reduced coupling between unrelated command flows.

**Learning:** A central switch is fine early; once commands gain nested workflows, parser extraction pays off quickly in maintainability.

**Category:** Important

---

## Positive Patterns

### Strength 1: Crew merge/resolution logic is mostly separated from I/O

**Location:** `src/lib/crew.js:78`

**What's done well:** `resolveCrewForVessel` encapsulates merge precedence (fleet + vessel overrides), while commands consume it for execution (`muster`, `logbooks`, `status`).

**Why this is good:** Keeps domain rules testable and reusable independent of command plumbing.

**Learning:** Centralizing merge semantics is the right base for adding future crew policy toggles.

---

## Recommendations

### Immediate Actions (This PR)
1. No blocking architectural changes required before merge.

### Follow-up Tasks
1. Extract shared scoping helpers from `status.js` into a neutral `lib` module.
2. Extract shared crew link planner to remove muster/status duplication.
3. Consolidate manifest parsing/serialization into one shared module.
4. Start incremental CLI parser decomposition to keep `cli.js` from becoming a bottleneck.

### Technical Debt to Track
- Central CLI switch growth (`src/cli.js`) versus new crew surface area.
- Parallel implementations of manifest and crew-link mapping rules.

**Overall assessment:** Architecture is directionally strong (good module additions, no cycle introduced), but important consolidation work is needed to preserve extensibility as crew features grow.
