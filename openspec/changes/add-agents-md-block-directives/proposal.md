# Proposal: Block Directives and an Always-Rendered Host Variant

## Why

Every `apps/{vessel}/AGENTS.md` in a crew repository currently carries fully expanded
copies of every configured block. The same ~3.3 KB of COMMON, SECURITY and FLEET text is
duplicated into every vessel file in every crew repo, and muster rewrites those committed
files on each run to keep them in sync. That is what made a recent silent 5.7 KB → 3.8 KB
rewrite of six versioned files possible: the block bodies are fleet-owned content living
in author-owned files.

Host-specific blocks already avoid this. They are stripped from the versioned file and
injected into a separate `apps/{vessel}/AGENTS.<hostname>.md`, which is git-excluded and
symlinked into the vessel root. Extending that split to *all* blocks removes the
duplication, makes the versioned file purely author-owned, and leaves one generated
artifact per host as the only thing fleet writes.

## What Changes

- Introduce a single-line block directive, `<!-- FLEET:BLOCK <ID> -->`, placed by the
  author in `apps/{vessel}/AGENTS.md` to mark where a block belongs.
- Render `apps/{vessel}/AGENTS.<hostname>.md` on every muster run whenever the versioned
  file exists — not only when a host block resolves. The rendered file is a verbatim copy
  of the versioned file with each directive replaced by the expanded
  `<!-- ID:START -->` / body / `<!-- ID:END -->` block.
- Always symlink the rendered variant into the vessel root. `AGENTS.<hostname>.md` now
  means "rendered for this host" rather than "carries host-specific content".
- **BREAKING** Muster no longer writes `apps/{vessel}/AGENTS.md`. Legacy expanded
  `<!-- ID:START -->…<!-- ID:END -->` pairs found there are reported and passed through
  to the render untouched; they are never refreshed, emptied, or stripped. Replacing a
  pair with a directive is an author edit.
- Emit directives instead of expanded blocks from `buildStub()`, so `--fit-out` produces
  a directive-only file.
- Closes `task-25`: the only default-path stub creation is the `buildStub()` call inside
  `injectBlocksIntoFile()`, which disappears once muster stops writing the versioned
  file. Stub creation then survives only behind `--fit-out`.

## Impact

- Affected specs: `fleet`
- Affected code:
  - `src/lib/blocks.js` — directive parsing and rendering alongside `injectBlock()`,
    `stripBlock()`, `buildStub()`
  - `src/commands/muster.js` — `injectBlocks()` becomes a render pass; the host-block
    stripping migration, the stale-host-file cleanup, and the seed-from-`AGENTS.md`
    step all collapse into it; `useHostFile` becomes unconditional
  - `doc/guides/crew-provisioning.md` — block injection section
  - Existing crew repos — authors replace expanded pairs with directives at their own
    pace, guided by the warning
