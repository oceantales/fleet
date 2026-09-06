# Tasks: Stowage — A Fleet-Maintained Ignore Region

## 1. Marker region core

**File:** `src/lib/blocks.js`

- [x] 1.1 Extract the replace-between-markers logic from `injectBlock()` into a
      marker-agnostic `upsertRegion(content, { start, end }, body)` returning
      `{ content, status: 'injected'|'appended'|'skipped', reason? }`. Keep the
      unpaired-marker refusal (`status: 'skipped'`, `reason: 'mismatched-markers'`).
- [x] 1.2 Extract the same way from `stripBlock()` into `removeRegion(content, { start, end })`.
- [x] 1.3 Reimplement `injectBlock()` and `stripBlock()` as callers that supply the
      `<!-- ID:START -->` / `<!-- ID:END -->` markers. Their signatures and behaviour must not
      change — `test/muster.test.js` and the AGENTS.md render depend on them.

## 2. Rule-set construction

**File:** `src/lib/stowage.js` (new)

- [x] 2.1 `STOWAGE_MARKERS = { start: '# FLEET:STOWAGE:START — managed by fleet crew muster; do not edit', end: '# FLEET:STOWAGE:END' }`.
- [x] 2.2 `escapeIgnorePath(relPath)` — escape `\`, `*`, `?`, `[`, `]` and a trailing space;
      return the path with a leading `/`.
- [x] 2.3 `COLLECTION_DIRS = ['agents', 'commands', 'skills', 'plugins']`. Classify a
      distributed target as a collection member when its path is
      `.{assistant}/{collection}/…`; everything else is an explicit path.
- [x] 2.4 `buildStowageRules({ targets, trackedEntries, excludes })` — pure, no I/O. Returns the
      ordered rule lines: explicit anchored paths (root files, then cargo targets), then per
      assistant each populated collection as `/{dir}/*` followed by `!` negations for tracked
      non-fleet entries, then verbatim `excludes`. Each group sorted so output is deterministic.
      *Deviation:* `excludes` keep their declared order rather than being sorted — sorting would
      break an operator's own `foo/*` + `!foo/keep` pairing. Manifest order is already
      deterministic, so the requirement it serves still holds.
- [x] 2.5 `renderStowageRegion(rules)` — join into the region body.

## 3. Configuration

**Files:** `src/lib/config.js`, `src/lib/crew.js`

- [x] 3.1 `normalizeStowage(value, contextLabel)` beside `normalizeExcludes()` — accept
      `gitignore` | `exclude` | `none`, default `gitignore`, throw `FleetConfigError` otherwise.
- [x] 3.2 Wire `stowage` into `normalizeCrewRaw()` and the raw-crew copy that carries `excludes`.
- [x] 3.3 Carry `stowage` through `resolveCrewForVessel()` with vessel precedence.

## 4. Muster integration

**File:** `src/commands/muster.js`

- [x] 4.1 Collect distributed targets instead of writing rules inline: `distributeSymlink()`
      records `path.relative(vessel.target, targetPath)` into a per-vessel set and no longer
      calls `addToGitExclude()`. Keep the `result.reason !== 'protected'` condition.
- [x] 4.2 Query tracked entries for each stowed collection directory via
      `runGit(['ls-files', '-z', '--', <dir>], { cwd: vessel.target })` (`src/lib/git.js:69`).
- [x] 4.3 New `writeStowage(vessel, crew, targets, dryRun)` running after all distribution for a
      vessel: build rules, render the region, upsert into the destination for the effective mode,
      remove the region from the other destination, skip non-git vessels.
- [x] 4.4 Migration prune: in `gitignore` mode, drop unmarked `.git/info/exclude` lines
      byte-equal to a path emitted this run (compare against both the anchored and the legacy
      unanchored form). Preserve every other line.
- [x] 4.5 Hidden-path report: for each stowed collection directory, warn for entries that are
      neither fleet-created nor tracked, naming `git add -f <path>`.
- [x] 4.6 Apply the same region treatment to the crew-repo rule at line 1425 — `**/AGENTS.*.md`
      belongs in the crew vessel's region rather than being appended separately.
- [x] 4.7 Remove `addToGitExclude()` and `normalizeExcludeContent()` once nothing calls them,
      or reduce them to the migration prune's helpers. Both removed.
- [x] 4.8 Extend `--dry-run` output to print the planned region, the planned prunes, and the
      hidden-path warnings.

## 5. CLI

**File:** `src/cli.js`

- [x] 5.1 Parse `--no-stow` for `muster` and `crew muster`; force mode `exclude` for the run.
- [x] 5.2 Add `--no-stow` to both help blocks (lines 240-249 and 296-305) and reword the
      `--dry-run` line, which currently says "symlink and exclude changes".

## 6. Tests

**File:** `test/muster.test.js` (plus a new `test/stowage.test.js` for the pure builder)

- [x] 6.1 Unit-test `buildStowageRules()` directly: anchoring, metacharacter escaping, subtree
      collapsing, negation ordering, verbatim `excludes`, deterministic sort.
- [x] 6.2 Rewrite the two existing exclude tests (lines 557, 581) against the region.
- [x] 6.3 Region idempotence: two musters leave `.gitignore` byte-identical.
- [x] 6.4 Determinism: build rules for two different hostnames, assert identical bytes.
- [x] 6.5 Tracked native asset yields a negation; untracked one does not and is warned about.
- [x] 6.6 Stale rule vanishes when the manifest entry is removed.
- [x] 6.7 Legacy unanchored exclude line is pruned; a human-authored line survives.
- [x] 6.8 Mode switch removes the region from the previous destination and preserves
      hand-written `.gitignore` content.
- [x] 6.9 `--no-stow` writes to `.git/info/exclude`; `none` writes nothing.
- [x] 6.10 Unpaired marker in `.gitignore` is reported and the file is left unchanged.
- [x] 6.11 Non-git vessel is skipped without error.

## 7. Documentation

- [x] 7.1 `README.md` crew schema — document `stowage` and the so-far undocumented `excludes`,
      with the rendered region as an example.
- [x] 7.2 `doc/guides/crew-provisioning.md` — how the region is maintained, the crew-vessel
      convention, and native assets as a supported exception requiring `git add -f`.
- [x] 7.3 `CHANGELOG.md` — breaking entry: ignore rules move to `.gitignore` by default.
- [x] 7.4 Delete `tmp/fleet-gitignore-vs-exclude.md` once the change is applied.

## 8. Verification

- [x] 8.1 `npm test`.
- [x] 8.2 `openspec validate add-gitignore-stowage --strict`.
- [x] 8.3 `fleet muster <vessel> --dry-run` against the real `agents` crew repo; confirm the
      planned region and the planned prunes.
- [x] 8.4 Real run; confirm `apps/<vessel>/AGENTS.md` and the six stale
      `apps/<vessel>/apps/<vessel>/AGENTS.md` duplicates become visible to `git status`. The
      compiled configs (`config/opencode.json`, `apps/*/config/*.json`) also become visible —
      do not commit them; `add-generated-config-stowage` ignores them deliberately.
      *Verified against the live `~/bh` fleet* (8 vessels, templated `crew.agents_md`): all nine
      `apps/<vessel>/AGENTS.md` overlays are tracked and `git status` is clean, every vessel
      carries the region in `.gitignore`, and no stale duplicates exist. The legacy prune left
      every `.git/info/exclude` holding git's default template and nothing else.
- [x] 8.5 Second run leaves `.gitignore` byte-identical. *Verified on the live fleet:* a real
      second muster left all eight vessel `.gitignore` checksums unchanged. Also covered by 6.3.
- [x] 8.6 Drop the now-unnecessary `!/apps/*/AGENTS.md` negation from `agents/.gitignore`.
      *Done by the crew repo's owner in `~/bh/agents`,* together with every hand-written rule the
      region now supersedes: `/AGENTS.md`, `**/AGENTS.*.md`, `/opencode.json`,
      `/.claude/settings.local.json`, the four `/.{assistant}/skills/` directory rules, and the
      two comment blocks describing fleet's old unanchored `.git/info/exclude` rule. The
      directory-form skills rules mattered: git cannot re-include a file whose parent directory
      is excluded, so they would have made the region's negations inert.
      Only the rules fleet does not emit were kept — `/config/opencode.json`,
      `/config/claude-settings.json`, `/apps/*/config/` (all three are
      `add-generated-config-stowage`'s territory) and `/tmp/`.
      Verified afterwards on the real repo: `git check-ignore` reports `apps/<vessel>/AGENTS.md`
      visible while `/AGENTS.md` and `apps/<vessel>/AGENTS.<host>.md` stay ignored, and a further
      muster left `.gitignore` byte-identical.
