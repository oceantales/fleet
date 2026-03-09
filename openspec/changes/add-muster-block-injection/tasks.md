# Tasks: Muster Block Injection into Vessel AGENTS.md Files

## 1. Extend crew config parser with `blocks` field

**File:** `src/lib/config.js`

- Add `blocks` as an optional array field to the fleet-level and vessel-level
  crew config schema.
- Each entry is an object `{ id: string, source: string }`.
  - `id` must match `/^[A-Z][A-Z0-9_]*$/`; reject invalid ids with
    `FleetConfigError`.
  - `source` is a relative or `~/`-prefixed path resolved the same way as
    other crew paths.
- Merge behaviour (fleet-level vs vessel-level): vessel blocks take precedence
  by `id` (same merge-by-key pattern as skills).
- Add `normalizeBlocks()` helper following the existing `normalizeCrewPathList`
  pattern.
- Warn (do not throw) if a resolved `source` path does not exist — consistent
  with `warnMissingCrewPaths`.

## 2. Extend crew resolution with blocks

**File:** `src/lib/crew.js`

- Add `blocks` to `resolveCrewForVessel()`: merge fleet and vessel blocks by
  `id`; vessel entry wins on collision.
- Export the merged `blocks` array on the resolved crew object.

## 3. Implement block injection helper

**File:** `src/lib/blocks.js` (new file)

Exports:

```js
// Inject (or refresh) a single block into content string.
// Returns { content: string, status: 'injected'|'appended'|'skipped', reason?: string }
export function injectBlock(content, blockId, blockContent)

// Build the stub AGENTS.md content for a new vessel.
export function buildStub(vesselName, blocks)
    // blocks: Array<{ id, content }>
```

Injection rules (per proposal):
- Both markers present → replace content between them.
- One marker missing → return `{ status: 'skipped', reason: 'mismatched-markers' }`.
- No markers → append block at end of file.

Marker format:
```
<!-- <ID>:START -->
<content>
<!-- <ID>:END -->
```

Stub format:
```markdown
# Agent Instructions for `<vesselName>`

<!-- Add vessel-specific instructions here. -->

<!-- <ID>:START -->
<content>
<!-- <ID>:END -->
```

## 4. Add block injection to muster

**File:** `src/commands/muster.js`

- Add `async function injectBlocks(vessel, crew, options, summary)`:
  - Target path: `path.join(<crew_repo_root>, 'apps', vessel.name, 'AGENTS.md')`
    where `<crew_repo_root>` is derived from the `agents_md` path (its
    parent's parent — `agents_md` lives at `apps/agents/AGENTS.md` within the
    crew repo). Fall back to skipping with a warning if `agents_md` is not set.
  - For each block in `crew.blocks`:
    - Read the source file content.
    - If the target file does not exist: create it using `buildStub()`.
    - Otherwise: call `injectBlock()` for each block in sequence.
    - Write the file only if content changed (avoid unnecessary writes).
    - Update `summary.blocks_injected` / `summary.blocks_skipped`.
  - In `--dry-run` mode: log planned injections, do not write.
- Call `injectBlocks()` from `musterVessel()` after symlink distribution.
- Add `blocks_injected: 0, blocks_skipped: 0` to the summary object.
- Update the summary log line to include block counts.

## 5. Extend muster tests

**File:** `test/muster.test.js`

Add test cases for:
- Block injected into existing file that has no markers (appended).
- Block refreshed in existing file that has both markers.
- Mismatched markers: warning emitted, file unchanged.
- Stub file created for vessel with no existing `apps/<vessel>/AGENTS.md`.
- Missing block source: warning emitted, muster continues.
- `blocks` omitted from crew config: existing behaviour unchanged.
- `--dry-run`: no files written, operations logged.
- Idempotency: running muster twice produces no diff.

## 6. Add unit tests for blocks helper

**File:** `test/blocks.test.js` (new file)

- `injectBlock`: all three path cases (both markers, one missing, no markers).
- Marker content with trailing newlines handled consistently.
- `buildStub`: output includes vessel name, placeholder comment, and all
  injected blocks.

## 7. Extend crew config tests

**File:** `test/crew-config.test.js`

- Valid `blocks` array parses correctly.
- Invalid `id` (lowercase, special chars) throws `FleetConfigError`.
- Missing `source` throws `FleetConfigError`.
- Vessel-level block overrides fleet-level block with same `id`.
- Fleet-level block without vessel override is inherited.

## 8. Add drift warning to `distribute-security`

**File:** `superskills/bin/distribute-security` (Node.js script)

After writing `config/opencode.json` and `config/claude-settings.json` for
each org:

- Check if `<org>/security/AGENTS.md` exists.
- If it exists, read both it and `superskills/security/AGENTS.md`.
- If content differs (strict string equality after normalising line endings),
  print:
  ```
  [distribute-security] warn: org-agents/<org>/security/AGENTS.md differs from superskills baseline.
    Review and sync manually, or update the baseline.
  ```
- Do not fail; continue processing remaining orgs.

## 9. Update documentation

**File:** `doc/security-and-context-distribution.md` in superskills

- Update Stage 2 (distribute-security) to document the new drift warning.
- Add a new Stage 3b section describing the `blocks` crew config and how fleet
  injects blocks into `apps/<vessel>/AGENTS.md` files.
- Update the end-to-end flow diagram to include the block injection step.
- Update the maintenance workflow table with the new "update block source →
  run `fleet crew muster`" action.
