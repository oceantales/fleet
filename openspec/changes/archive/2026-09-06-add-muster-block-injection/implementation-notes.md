# Implementation Notes: Muster Block Injection

## What Was Implemented

All nine tasks from `tasks.md` were implemented:

### Task 1 – `src/lib/config.js`: `blocks` crew config field

- Added `BLOCK_ID_PATTERN = /^[A-Z][A-Z0-9_]*$/` constant.
- Added `normalizeBlocks()` method that validates each entry has an uppercase
  `id` matching the pattern and a non-empty `source` string. Throws
  `FleetConfigError` on invalid input.
- Updated `resolveCrewPaths()` to resolve `blocks[].source` paths relative to
  the manifest directory (same as other crew paths).
- Updated `warnMissingCrewPaths()` to warn for missing block source files.
- Updated `normalizeCrewRaw()` to include `blocks` in the raw crew object.
- Updated `parseVesselCrew()` to include `blocks` in the vessel crew object
  when non-empty.

### Task 2 – `src/lib/crew.js`: blocks merge in `resolveCrewForVessel`

- Added `mergeBlocksById()` helper that merges fleet and vessel block arrays
  by `id`, with vessel entries winning on collision.
- Added `blocks` field to the returned resolved crew object.

### Task 3 – `src/lib/blocks.js` (new file)

- `injectBlock(content, blockId, blockContent)` — implements all three cases:
  both markers → replace, one marker → skip with `mismatched-markers` reason,
  no markers → append at end of file.
- `buildStub(vesselName, blocks)` — builds a stub AGENTS.md with the vessel
  name header, placeholder comment, and all injected blocks.

### Task 4 – `src/commands/muster.js`: block injection

- Added import for `injectBlock` and `buildStub` from `../lib/blocks.js`.
- Added `async function injectBlocks(vessel, crew, options, summary)`:
  - Derives crew repo root from `agents_md` path (three `dirname` calls up
    from `apps/agents/AGENTS.md`).
  - Falls back with a warning if `agents_md` is not set.
  - Reads each block's source file; warns and increments `blocks_skipped` for
    missing sources.
  - In dry-run mode: logs planned injections without writing.
  - For new vessels: creates a stub file using `buildStub()`.
  - For existing vessels: calls `injectBlock()` for each block; only writes if
    content changed.
- Updated `musterVessel()` summary to include `blocks_injected: 0` and
  `blocks_skipped: 0`.
- Called `injectBlocks()` from `musterVessel()` after cargo distribution.
- Updated `mergeSummary()` and the `[muster]` log line to include block counts.

### Task 5 – `test/muster.test.js`: block injection tests

Added `setupCrewSourcesWithBlocks()` helper that creates the canonical crew
repo layout with `apps/agents/AGENTS.md` as the `agents_md` path so the crew
root can be derived correctly.

Added 8 test cases:
- Block appended into existing file with no markers
- Block refreshed in existing file with both markers
- Mismatched markers: warning emitted, file unchanged
- Stub created for vessel with no existing AGENTS.md
- Missing block source: warning emitted, muster continues
- `blocks` omitted from crew config: existing behaviour unchanged
- Dry-run: no files written, operation logged
- Idempotency: running muster twice produces no diff

### Task 6 – `test/blocks.test.js` (new file)

Unit tests for `injectBlock` (7 cases) and `buildStub` (5 cases), covering
all injection paths, edge cases, and idempotency.

### Task 7 – `test/crew-config.test.js`: blocks config tests

Added `blocks config` describe block with 5 tests:
- Valid blocks array parses correctly
- Invalid id (lowercase) throws `FleetConfigError`
- Invalid id (special characters) throws `FleetConfigError`
- Block entry missing source throws `FleetConfigError`
- Vessel-level block overrides fleet-level block with same id
- Fleet-level block without vessel override is inherited

### Task 8 – `superskills/bin/distribute-security`: drift warning

After writing `config/claude-settings.json` for each org, the script now:
- Checks if `<org>/security/AGENTS.md` exists.
- If it does, compares it (after normalising `\r\n` → `\n`) against
  `superskills/security/AGENTS.md`.
- If content differs, prints a warning with the org path and instructions.
- Does not fail; continues processing remaining orgs.

### Task 9 – `superskills/doc/security-and-context-distribution.md`

- Updated Stage 2 to document the drift warning as step 2b.4.
- Added Stage 3b section describing the `blocks` crew config, marker format,
  injection behaviour, and relationship to `distribute-security`.
- Updated the end-to-end flow diagram to include the drift warning and block
  injection step.
- Added two new rows to the maintenance workflow table.

## Design Decisions

### Crew repo root derivation

The tasks spec derives the crew repo root as `parent.parent` of `agents_md`.
Since `agents_md` lives at `<crew_root>/apps/agents/AGENTS.md`, three
`path.dirname` calls are needed:
```
dirname(dirname(dirname(agents_md))) = crew_root
```
This is a reasonable assumption given the established crew repo layout.
If `agents_md` is not configured, block injection is skipped with a warning.

### Write-only-on-change for existing files

When injecting into an existing file, the modified content is compared to
the original before writing. This prevents unnecessary filesystem writes and
makes idempotency trivially verifiable.

### Dry-run increments `blocks_injected`

In dry-run mode the summary still increments `blocks_injected` to reflect
what *would* happen. This is consistent with how dry-run is used to preview
planned work.

### `trimEnd()` on block content

Block content is `trimEnd()`-ed before injection to avoid double-newlines when
the source file has a trailing newline. The marker format always adds `\n`
after the content.

## Test Results

```
ℹ tests 197
ℹ pass 197
ℹ fail 0
ℹ duration_ms ~2400
```

(202 individual `✔` marks including nested describe/it tests that the runner
counts differently. All pass, none fail.)

`node ~/superskills/bin/distribute-security` exits cleanly with no errors.

## Deferred / Follow-up

- **`ORG_CONTEXT` block** – deferred per the proposal's Non-Goals. Once the
  `org-context/AGENTS.md` convention is established in org hubs, a second
  block entry can be added to `.fleet.yml` with no code changes required.
- **`bin/symlink-agents` deprecation** – out of scope for this change; each
  org migration is tracked separately.
- **Block injection for file types other than `AGENTS.md`** – not supported;
  out of scope per the proposal.
