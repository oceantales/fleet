# Implementation Report: add-config-composition Review

**Branch:** `add-config-composition`
**Ingestion file:** `doc/reviews/add-config-composition-review-ingestion.md`
**Implemented:** 2026-03-12
**Commit:** `d533c4f`

---

## Summary

- **Items implemented:** 22 (16 "Implement Now" + 6 additional from follow-up list)
- **Tests passing:** 247 / 247
- **Files changed:** 9

---

## Implemented Findings

### Item #1 — `readJsonFile` I/O error fix

**File:** `src/commands/muster.js`

Wrapped the `readFile` call in its own `try/catch`. On `ENOENT` returns `null` silently. Any other I/O error (`EACCES`, etc.) is re-thrown. JSON parse errors warn (when `warnPrefix` is set) and return `null`. The `pathExists` pre-check in callers becomes defense-in-depth rather than load-bearing.

Added full JSDoc block documenting the null-return contract (item #8 companion).

---

### Item #2 — Shared object-utils extraction

**Files:** `src/lib/object-utils.js` (new), `src/lib/config-compiler.js`, `src/lib/vessel-permissions.js`

Created `src/lib/object-utils.js` exporting `FORBIDDEN_KEYS`, `isSafeKey`, `isPlainObject`, and `cloneValue` (with `maxDepth` parameter — see additional D). Removed duplicate definitions from both importer modules. `vessel-permissions.js` retains `clonePermissionValue` for its array-shallow-clone specialisation.

---

### Item #3 — Out-of-tree vessel behavior comment

**File:** `src/commands/muster.js:304` (in `composeVesselConfigs` loop)

Added a block comment before the compose loop explaining that out-of-tree vessels intentionally receive baseline-only generated configs — topology injection is skipped via the `inTreeNames.has(vessel.name)` guard, not by filtering the loop itself.

---

### Item #4 — Task 9.2 checkbox

**File:** `openspec/changes/add-config-composition/tasks.md:109`

Changed `[ ]` to `[x]` for task 9.2.

---

### Item #5 — Unit tests: `toClaudePathPattern`, proto-pollution, ask-level

**File:** `test/config-compiler.test.js`

Added 10 new tests:
- `toClaudePathPattern`: all 5 cases tested indirectly via `compileToClaude` (`./`, `../`, `/`, `**/`, bare glob)
- `mergeAgentsJson`: `__proto__` keys dropped, object prototype unmodified
- `mergeAgentsJson`: `constructor` and `prototype` keys dropped
- `compileToClaude`: `ask` level for read rules routes to ask array
- `compileToClaude`: `ask` level for edit rules routes Edit/Write/MultiEdit to ask array
- `toClaudeBashPattern`: embedded wildcard logs warning and skips rule (tests item #14 integration)

---

### Item #6 — `ensureDir` dryRun flag fix

**File:** `src/commands/muster.js:373`

Changed `ensureDir(vesselConfigDir, false)` to `ensureDir(vesselConfigDir, dryRun)`.

---

### Item #7 — JSDoc for `config-compiler.js` exported functions

**File:** `src/lib/config-compiler.js`

Added:
- Module-level `@module config-compiler` doc comment
- JSDoc for `mergeAgentsJson` (param, returns, merge semantics)
- JSDoc for `compileToOpencode` (param, returns, schema URL note)
- JSDoc for `compileToClaude` (param, returns, full translation rule list)
- JSDoc block for internal `toClaudeBashPattern` (supported contract, embedded-wildcard guard)

---

### Item #8 — JSDoc for `composeVesselConfigs` and helpers in `muster.js`

**File:** `src/commands/muster.js`

Added JSDoc to:
- `readJsonFile` — null-return contract, param/returns
- `resolveInTreeVessels` — param/returns
- `resolveCoupledPairs` — param/returns
- `composeVesselConfigs` — return shape, two disabled conditions, expected cargo keys (`opencode`, `claude_settings`), dryRun and rootManifestPath options

---

### Item #9 — `crew-provisioning.md` Ordering section update

**File:** `doc/guides/crew-provisioning.md`

Rewrote the "Ordering and Deep-Merge" section to distinguish:
- **Config composition mode (recommended):** fleet owns full pipeline; do not run external distribution scripts after muster
- **Legacy injection mode (fallback):** run baseline script before muster; muster deep-merges on top

---

### Item #10 — `crew-provisioning.md` Cross-Vessel Permissions intro update

**File:** `doc/guides/crew-provisioning.md`

Added a "Two operating modes" block after the intro paragraph describing config composition (recommended) vs. legacy injection (fallback), including how to enable composition mode (`crew.agents_md`).

---

### Item #11 — `agents.json` format reference in `crew-provisioning.md`

**File:** `doc/guides/crew-provisioning.md`

Added "Permission Baseline Format" subsection before "Read Access (Default)" with:
- Permission key table (`read`, `edit`, `bash`, `external_directory`) and accepted levels
- Example org-level `config/agents.json`
- Example vessel addon `apps/<vessel>/config/agents.json`
- Note on deep-merge semantics (addon wins on conflicts)

---

### Item #12 — `agents_md` crew repo root note in README

**File:** `README.md`

Added one sentence after the `config/agents.json` paragraph: `Fleet locates the crew repo root via the agents_md path in the fleet crew config — dirname(agents_md) is treated as the crew repo root for all composition paths.`

---

### Item #13 — Path-traversal guard for `vessel.name`

**File:** `src/commands/muster.js` (compose loop)

Added guard using `path.resolve` + `startsWith(appsRoot + path.sep)` for both `vesselConfigDir` and `addonPath`. Vessels whose names escape the `apps/` directory (e.g. `../../etc/cron.d`) are warned and skipped via `continue`. Uses `path.resolve` (not naive string concatenation) to handle relative-segment attacks.

**Deviation from agreed approach:** Guard is placed before reading the addon (on the resolved `addonPath`) rather than after computing `vesselConfigDir`, since both are derived from `vessel.name` simultaneously. Both paths are checked.

---

### Item #14 — `toClaudeBashPattern` embedded-wildcard warning

**File:** `src/lib/config-compiler.js`

After slicing the trailing `*`, checks whether the remaining prefix contains another `*`. If so, `console.warn` with pattern name and returns `null` to skip the rule. Added JSDoc documenting the supported input contract (trailing `*` only).

---

### Item #15 — `permissions_injected` → `topology_permissions_injected`

**Files:** `src/commands/muster.js`, `test/muster.test.js`

Renamed the summary key throughout: initial object literals, `mergeSummary`, the `[muster]` console.log line, the JSDoc param comment, and the two test assertions.

---

### Item #16 — Claude deny assertion in composition integration test

**File:** `test/muster.test.js`

Added assertions to the `'muster composes per-vessel assistant configs...'` test verifying that `dogwatchClaude.permissions.deny` includes `Edit(../core/**)` and `Write(../core/**)`, confirming topology deny entries are applied through the composition path.

---

### Additional A — Pre-compute `coupledNames` before compose loop

**Files:** `src/lib/vessel-permissions.js`, `src/commands/muster.js`

Exported `buildCoupledNames` from `vessel-permissions.js`. In `composeVesselConfigs`, call `buildCoupledNames(inTreeVessels, coupled)` once before the loop and pass the result as `precomputedCoupledNames` to each `computeVesselPermissionsForVessel` call. Eliminates O(N²) rebuild per vessel.

---

### Additional B — `warnPrefix` double-path cleanup

**File:** `src/commands/muster.js`

The `readJsonFile` caller for the base `config/agents.json` file had the filename `config/agents.json` embedded in the prefix text. Since the function appends `: ${filePath}` automatically, this caused the path to appear twice. Changed the prefix to `'[warn] invalid JSON in crew repo agents baseline; skipping config composition'`. Updated the affected test to match the new message.

---

### Additional C — Stale-file TODO comment

**File:** `src/commands/muster.js` (near file-write loop)

Added:
```js
// TODO: fleet muster --clean — removed vessels leave apps/<vessel>/config/ directories;
// consider a cleanup command to prune stale generated files.
```

---

### Additional D — `cloneValue` depth limit

**File:** `src/lib/object-utils.js`

Added `depth` and `maxDepth` (default 50) parameters to `cloneValue`. When `depth > maxDepth`, `console.warn` is called and `null` returned. The depth counter is threaded through all recursive calls.

---

### Additional E — Dry-run output uses relative paths

**File:** `src/commands/muster.js` (compose loop dry-run block)

In the `if (dryRun)` block inside the compose loop, replaced absolute `opencodePath`/`claudePath` with `path.relative(process.cwd(), opencodePath)` / `path.relative(process.cwd(), claudePath)`. Non-dry-run write paths are unchanged.

---

### Additional F — Single-vessel composition test

**File:** `test/muster.test.js`

Added test `'muster composes single-vessel fleet with baseline config but no cross-vessel permissions'` verifying:
- Baseline config is compiled correctly (read rules, bash rules present)
- `external_directory` is empty `{}`
- Topology `edit` section is empty `{}`
- No topology-style deny entries (paths matching `../<vessel>/**`) in Claude deny array

---

## Files Changed

| File | Type | Items |
|------|------|-------|
| `src/lib/object-utils.js` | New | #2, D |
| `src/lib/config-compiler.js` | Modified | #2, #7, #14 |
| `src/lib/vessel-permissions.js` | Modified | #2, A |
| `src/commands/muster.js` | Modified | #1, #3, #6, #8, #13, #14, #15, A, B, C, E |
| `test/config-compiler.test.js` | Modified | #5 |
| `test/muster.test.js` | Modified | #15, #16, B, F |
| `doc/guides/crew-provisioning.md` | Modified | #9, #10, #11 |
| `README.md` | Modified | #12 |
| `openspec/changes/add-config-composition/tasks.md` | Modified | #4 |

---

## Commit

```
d533c4f fix: address 22 code review findings from add-config-composition review
```

---

## Test Results

```
ℹ tests 247
ℹ suites 5
ℹ pass 247
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms ~2500
```

All 247 tests pass. 10 new tests added in `config-compiler.test.js`, 2 assertions added to existing muster integration test, 1 new muster test added.

---

## Deviations from Agreed Approach

1. **Item #13 (path-traversal guard):** Guard placed at top of loop before addon read (both paths checked immediately after being computed from `vessel.name`) rather than only after computing `vesselConfigDir`. The agreed approach said "after computing `vesselConfigDir`" — the implementation checks both `vesselConfigDir` and `addonPath` at the top of the loop, which is strictly more correct.

2. **Additional D (cloneValue depth limit):** The ingestion suggested passing depth through recursive calls in `mergeAgentsJson`. The depth limit was implemented in `cloneValue` directly (with `depth` and `maxDepth` parameters threaded through recursive calls), which is the natural place for it. `mergeAgentsJson` calls `cloneValue` which handles depth internally — no changes to `mergeAgentsJson` itself were needed.

3. **Item #15 test update:** Two test assertions (`summary.permissions_injected > 0` and `summary.permissions_injected === 0`) updated to `topology_permissions_injected` to match the renamed field.

4. **Additional F (single-vessel test):** Final assertion changed from `deny.length === 0` to a topology-specific filter (`/\.\.\/.+\/\*\*/.test(entry)`) because the baseline `agents.json` in the test contains `read: { '*.env': 'deny' }` which legitimately generates baseline deny entries. The test still correctly verifies that no topology-generated deny entries exist.
