# Tasks: Block Directives and an Always-Rendered Host Variant

## 1. Directive helpers

**File:** `src/lib/blocks.js`

- [x] 1.1 Add `DIRECTIVE_PATTERN` matching a whole line of the form
      `<!-- FLEET:BLOCK <ID> -->`, with the same `[A-Z0-9_-]` id shape the block config
      already accepts.
- [x] 1.2 Add `findDirectives(content)` returning the block ids in document order.
- [x] 1.3 Add `findExpandedBlocks(content)` returning the ids of legacy
      `<!-- <ID>:START -->…<!-- <ID>:END -->` pairs, for the migration warning.
- [x] 1.4 Add `renderBlocks(content, blocks)` returning
      `{ content, expanded[], unknown[], missing[], legacy[], duplicated[] }` —
      substitutes each known directive line with
      `<!-- ID:START -->\n<body>\n<!-- ID:END -->`, leaves unknown directives in place,
      appends configured blocks the file places nowhere. A legacy expanded pair counts
      as a placement, so it suppresses the append rather than rendering the block twice.
- [x] 1.5 Change `buildStub(vesselName, blocks)` to emit one directive per block instead
      of expanded bodies.
- [x] 1.6 Keep `injectBlock()` and `stripBlock()` exported — still used against rendered
      files and by tests.

## 2. Muster render pass

**File:** `src/commands/muster.js`

- [x] 2.1 Rewrite `injectBlocks()` as a render pass: read the versioned file, call
      `renderBlocks()`, write `AGENTS.<hostname>.md`. Remove the write path to the
      versioned file entirely.
- [x] 2.2 Delete the host-block stripping migration block (the `stripBlock()` loop that
      rewrites the versioned file).
- [x] 2.3 Delete the stale-host-file cleanup branch — the render is now unconditional,
      so there is no "no host blocks configured" case that leaves a stale file.
- [x] 2.4 Drop the common/host block partition; both kinds render through one path in
      configured order, with the synthesized `FLEET` block included.
- [x] 2.5 Keep the vessel-specific host block discovery from
      `apps/<vessel>/config/blocks/hosts/<hostname>.md`.
- [x] 2.6 Remove the stub creation in `injectBlocksIntoFile()`; when the versioned file
      is absent, warn and return without rendering. Delete `injectBlocksIntoFile()` if
      nothing else uses it.
- [x] 2.7 Make `useHostFile` unconditional — always symlink the render when it exists.
- [x] 2.8 Keep `addToGitExclude(crewRepoRoot, '**/AGENTS.*.md')`.
- [x] 2.9 Report per vessel: expanded ids, unknown directives, blocks appended without a
      directive, legacy pairs, and directive-plus-legacy duplicates.
- [x] 2.10 Update the `blocks_injected` / `blocks_skipped` summary counters to match the
      render model.

## 3. Tests

**Files:** `test/blocks.test.js`, `test/muster.test.js`

- [x] 3.1 `renderBlocks()` substitutes a directive in place and preserves surrounding
      prose byte-for-byte.
- [x] 3.2 Unknown directive is left in place and reported.
- [x] 3.3 Configured block with no directive is appended and reported; a legacy pair
      suppresses that append so the block never renders twice.
- [x] 3.4 Legacy expanded pair passes through verbatim and is reported.
- [x] 3.5 Directive plus legacy pair for the same block reports a duplicate.
- [x] 3.6 `buildStub()` emits directives, not bodies.
- [x] 3.7 Muster leaves the versioned file byte-identical across two consecutive runs.
- [x] 3.8 Render produced when no host block resolves; vessel symlinks to it.
- [x] 3.9 Render carries common and host blocks together.
- [x] 3.10 Missing versioned file: warn, no render, no symlink, nothing created.
- [x] 3.11 `--fit-out` creates a directive-only stub.
- [x] 3.12 `**/AGENTS.*.md` present in the crew repo git exclude.
- [x] 3.13 Update the existing host-block tests, which currently assert that the
      versioned file contains expanded common bodies.

## 4. Documentation

**File:** `doc/guides/crew-provisioning.md`

- [x] 4.1 Rewrite the block injection section around directives and the render.
- [x] 4.2 Document the three-file model (author-owned / rendered / symlink) as a table.
- [x] 4.3 Document the migration from expanded pairs to directives.

## 5. Close task-25

- [x] 5.1 Confirm no default-path stub creation remains; the only `buildStub()` caller is
      `ensureVesselAgentsMdSource()` behind `--fit-out`.
- [x] 5.2 Mark `task-25` done in Backlog.

## 6. Verification

- [x] 6.1 `npm test` passes.
- [x] 6.2 Dry-run then a real muster against a live crew repo; confirm every
      `apps/*/AGENTS.md` is byte-identical across the run by comparing checksums before
      and after (those files may be untracked, so `git status` alone cannot show it).
- [x] 6.3 Every vessel's `AGENTS.md` symlink resolves and carries the security body.
- [x] 6.4 Migrate a crew repo's vessels to directives; the legacy-pair and
      missing-directive warnings appear on the pre-migration runs, and afterwards
      muster reports no warnings, renders each block in the author's chosen order, and
      reports `in sync` on re-run.
- [x] 6.5 Verify the legacy-pair warnings against a repo whose vessels are all still on
      expanded pairs.
