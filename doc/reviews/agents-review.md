# Code Review: agents

**Branch:** `agents`
**Base:** `origin/main`
**Date:** 2026-02-09
**Reviewer:** OpenCode (gpt-5.3-codex)
**Commits:** 7 (`66094aa` through `c9ab883`)

---

## Summary

This branch introduces a substantial crew-provisioning surface area for Fleet: parsing new `crew` manifest structures, distributing assistant assets via symlinks (`muster`), searching configured logbook directories (`logbooks search`), reporting crew provisioning state (`status --crew`), scaffolding an agents vessel (`crew init`), and adding a vessel remote assignment flow (`vessel flag`).

The overall implementation is cohesive and well-tested for happy paths and many practical edge cases. The largest risks are around consistency boundaries (root-vs-included fleet crew semantics), non-atomic side effects in initialization/flagging flows, and input hardening for path-derived targets.

### Commits

1. `66094aa` - add crew provisioning OpenSpec changes
2. `4464c17` - implement crew parsing, muster, logbooks search, status crew state
3. `4b195e8` - add crew init and namespace migration OpenSpec change
4. `c032a3e` - implement crew namespace and crew init command
5. `60af0fc` - add vessel flag OpenSpec change
6. `b92d877` - implement `fleet vessel flag`
7. `c9ab883` - add vessel name scoping OpenSpec change

### Files Changed

| File | Change Type | Description |
|------|-------------|-------------|
| `src/lib/config.js` | Feature | Adds crew schema parsing/validation and vessel crew attachment |
| `src/lib/crew.js` | Feature | Adds crew merge/routing helpers |
| `src/commands/muster.js` | Feature | Implements symlink distribution + cleanup + git exclude support |
| `src/commands/logbooks.js` | Feature | Adds logbook list/search behavior |
| `src/commands/status.js` | Enhancement | Adds `--crew` state detection and formatting |
| `src/commands/crew-init.js` | Feature | Scaffolds agents vessel and rewires manifest crew defaults |
| `src/commands/vessel.js` | Feature | Adds `flag` subcommand remote assignment/push |
| `src/cli.js` | Enhancement | Wires crew/logbooks/muster namespace and new flags |
| `test/*.test.js` | Test | Adds broad coverage for config, muster, logbooks, status, crew-init, vessel-flag |

---

## What the Code Does

`FleetConfigLoader` now parses optional top-level and per-vessel `crew` data (`assistants`, `agents`, `commands`, `skills`, `agents_md`, `claude_md`, `cargo`, `logbooks`) and resolves filesystem paths. `muster` builds per-vessel target links across assistants and root-level cargo/docs files, updates stale links, and cleans broken symlinks. `status --crew` computes expected links and classifies vessel crew state as `mustered`, `stale`, or `not mustered`.

CLI ergonomics were expanded to include a `crew` namespace (`init`, `muster`) while keeping `fleet muster` as alias, plus `logbooks` list/search and `vessel flag` for setting/updating origin URLs and optional push. The test suite validates most functional flows and backward compatibility.

---

## Strengths

### 1. Thoughtful feature decomposition across modules

Crew parsing (`src/lib/config.js`), resolution (`src/lib/crew.js`), provisioning (`src/commands/muster.js`), observability (`src/commands/status.js`), and orchestration (`src/cli.js`) are split cleanly, making command behavior easier to reason about and test.

### 2. Practical safety in symlink writes

`ensureSymlink` protects existing regular files/directories from overwrite and marks them as protected skips (`src/commands/muster.js:43-46`), reducing destructive behavior during repeat musters.

### 3. Solid functional test coverage for core scenarios

The new tests cover idempotency, stale link updates, dry-run behavior, scoping behavior, vessel flag push success/failure, and command help output (`test/muster.test.js`, `test/vessel-flag.test.js`, `test/crew-init.test.js`, `test/logbooks.test.js`, `test/status-crew.test.js`).

---

## Weaknesses & Concerns

### 1. **Included-manifest fleet crew is not applied to vessels without explicit vessel crew** `[AUDIT]`

**Location:** `src/lib/config.js:116-118`, `src/lib/config.js:367-370`, `src/commands/muster.js:303`

`loadFleetConfig()` returns only `rootCrew`, while per-manifest crew for included manifests is parsed but not propagated into effective vessel resolution. `muster` resolves with `resolveCrewForVessel(fleetCrew, vessel.crew)`, where `fleetCrew` is root-only. A vessel from an included manifest with its own fleet-level crew and no vessel-level override will silently miss that included fleet crew during muster/status/logbooks.

**Recommendation:** Persist effective crew context per vessel at load time (for example `vessel.fleetCrew` from the vessel's source manifest) or precompute `vessel.effectiveCrew` in config loading and use it in all crew-consuming commands.

### 2. **`crew init` performs irreversible side effects before manifest validation** `[DELEGATE]`

**Location:** `src/commands/crew-init.js:264-304`, `src/commands/crew-init.js:309-320`

`crewInit` creates directories/files, initializes git, and commits before reading/parsing the manifest and checking duplicate vessel name conflicts. If manifest parsing fails or vessel duplication is detected, command exits with a partially-created repository and commit.

**Recommendation:** Validate manifest readability/parsing and duplicate constraints first, then scaffold. If scaffolding must happen first, wrap with rollback cleanup on downstream failure.

### 3. **Path traversal risk through unvalidated cargo names and assistant identifiers** `[AUDIT]`

**Location:** `src/lib/config.js:244-252`, `src/lib/config.js:199-204`, `src/commands/muster.js:211-212`, `src/commands/muster.js:333`

`cargo` keys and assistant names are accepted as arbitrary non-empty strings and then joined directly into target paths. Values like `../outside` or names containing path separators can move symlink targets outside vessel roots.

**Recommendation:** Restrict assistant and cargo key formats to safe identifiers (for example `^[A-Za-z0-9._-]+$`), reject path separators and `..`, and fail config load on invalid values.

### 4. **`vessel flag` mutates git remote before manifest consistency checks** `[DELEGATE]`

**Location:** `src/commands/vessel.js:84-88`, `src/commands/vessel.js:90-97`

The command sets/updates `origin` before parsing manifest and verifying vessel entry presence. If manifest parse fails or vessel is missing in manifest, repository remote is already changed, leaving split-brain state.

**Recommendation:** Validate manifest and target vessel first, then apply mutations in a safer order (or implement rollback if second phase fails).

### 5. **`status --crew` and logbook search scale linearly with repeated full scans** `[ORCHESTRATE]`

**Location:** `src/commands/status.js:242-297`, `src/commands/status.js:145-219`, `src/commands/logbooks.js:51-73`

For large fleets sharing the same crew sources, `status --crew` repeatedly enumerates source directories and checks expected symlinks per vessel, and logbook search buffers full subprocess output per directory in memory. This can become slow/noisy under high vessel counts or large logbook trees.

**Recommendation:** Introduce per-run memoization keyed by effective crew signature for expected link maps, and stream search output line-by-line with optional match limits for very large datasets.

---

## Potential Improvements

### 1. Unify manifest serialization strategy

There are now multiple serializers (`src/commands/add.js` and `src/commands/crew-init.js`) with overlapping responsibilities and subtly different preservation behavior. Consolidating to one serializer would reduce drift and accidental field loss in future manifest rewrites.

### 2. Clarify include-level crew semantics in docs/tests

Given the nested-fleet model, explicit acceptance tests for "included manifest fleet-level crew applies to its vessels" vs "root-only crew applies globally" would remove ambiguity and prevent future regressions.

---

## Verdict

Needs changes before merge. The feature set is strong and close, but the included-fleet crew resolution gap plus path traversal hardening should be addressed before relying on this in multi-fleet production setups.
