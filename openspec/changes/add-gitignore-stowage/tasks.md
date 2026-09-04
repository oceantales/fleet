# Tasks: Stowage — A Fleet-Maintained Ignore Region

## 1. Marker region core

**File:** `src/lib/blocks.js`

- [ ] 1.1 Extract the replace-between-markers logic from `injectBlock()` into a
      marker-agnostic `upsertRegion(content, { start, end }, body)` returning
      `{ content, status: 'injected'|'appended'|'skipped', reason? }`. Keep the
      unpaired-marker refusal (`status: 'skipped'`, `reason: 'mismatched-markers'`).
- [ ] 1.2 Extract the same way from `stripBlock()` into `removeRegion(content, { start, end })`.
- [ ] 1.3 Reimplement `injectBlock()` and `stripBlock()` as callers that supply the
      `<!-- ID:START -->` / `<!-- ID:END -->` markers. Their signatures and behaviour must not
      change — `test/muster.test.js` and the AGENTS.md render depend on them.

## 2. Rule-set construction

**File:** `src/lib/stowage.js` (new)

- [ ] 2.1 `STOWAGE_MARKERS = { start: '# FLEET:STOWAGE:START — managed by fleet crew muster; do not edit', end: '# FLEET:STOWAGE:END' }`.
- [ ] 2.2 `escapeIgnorePath(relPath)` — escape `\`, `*`, `?`, `[`, `]` and a trailing space;
      return the path with a leading `/`.
- [ ] 2.3 `COLLECTION_DIRS = ['agents', 'commands', 'skills', 'plugins']`. Classify a
      distributed target as a collection member when its path is
      `.{assistant}/{collection}/…`; everything else is an explicit path.
- [ ] 2.4 `buildStowageRules({ targets, trackedEntries, excludes })` — pure, no I/O. Returns the
      ordered rule lines: explicit anchored paths (root files, then cargo targets), then per
      assistant each populated collection as `/{dir}/*` followed by `!` negations for tracked
      non-fleet entries, then verbatim `excludes`. Each group sorted so output is deterministic.
- [ ] 2.5 `renderStowageRegion(rules)` — join into the region body.

## 3. Configuration

**Files:** `src/lib/config.js`, `src/lib/crew.js`

- [ ] 3.1 `normalizeStowage(value, contextLabel)` beside `normalizeExcludes()` — accept
      `gitignore` | `exclude` | `none`, default `gitignore`, throw `FleetConfigError` otherwise.
- [ ] 3.2 Wire `stowage` into `normalizeCrewRaw()` and the raw-crew copy that carries `excludes`.
- [ ] 3.3 Carry `stowage` through `resolveCrewForVessel()` with vessel precedence.

## 4. Muster integration

**File:** `src/commands/muster.js`

- [ ] 4.1 Collect distributed targets instead of writing rules inline: `distributeSymlink()`
      records `path.relative(vessel.target, targetPath)` into a per-vessel set and no longer
      calls `addToGitExclude()`. Keep the `result.reason !== 'protected'` condition.
- [ ] 4.2 Query tracked entries for each stowed collection directory via
      `runGit(['ls-files', '-z', '--', <dir>], { cwd: vessel.target })` (`src/lib/git.js:69`).
- [ ] 4.3 New `writeStowage(vessel, crew, targets, dryRun)` running after all distribution for a
      vessel: build rules, render the region, upsert into the destination for the effective mode,
      remove the region from the other destination, skip non-git vessels.
- [ ] 4.4 Migration prune: in `gitignore` mode, drop unmarked `.git/info/exclude` lines
      byte-equal to a path emitted this run (compare against both the anchored and the legacy
      unanchored form). Preserve every other line.
- [ ] 4.5 Hidden-path report: for each stowed collection directory, warn for entries that are
      neither fleet-created nor tracked, naming `git add -f <path>`.
- [ ] 4.6 Apply the same region treatment to the crew-repo rule at line 1425 — `**/AGENTS.*.md`
      belongs in the crew vessel's region rather than being appended separately.
- [ ] 4.7 Remove `addToGitExclude()` and `normalizeExcludeContent()` once nothing calls them,
      or reduce them to the migration prune's helpers.
- [ ] 4.8 Extend `--dry-run` output to print the planned region, the planned prunes, and the
      hidden-path warnings.

## 5. CLI

**File:** `src/cli.js`

- [ ] 5.1 Parse `--no-stow` for `muster` and `crew muster`; force mode `exclude` for the run.
- [ ] 5.2 Add `--no-stow` to both help blocks (lines 240-249 and 296-305) and reword the
      `--dry-run` line, which currently says "symlink and exclude changes".

## 6. Tests

**File:** `test/muster.test.js` (plus a new `test/stowage.test.js` for the pure builder)

- [ ] 6.1 Unit-test `buildStowageRules()` directly: anchoring, metacharacter escaping, subtree
      collapsing, negation ordering, verbatim `excludes`, deterministic sort.
- [ ] 6.2 Rewrite the two existing exclude tests (lines 557, 581) against the region.
- [ ] 6.3 Region idempotence: two musters leave `.gitignore` byte-identical.
- [ ] 6.4 Determinism: build rules for two different hostnames, assert identical bytes.
- [ ] 6.5 Tracked native asset yields a negation; untracked one does not and is warned about.
- [ ] 6.6 Stale rule vanishes when the manifest entry is removed.
- [ ] 6.7 Legacy unanchored exclude line is pruned; a human-authored line survives.
- [ ] 6.8 Mode switch removes the region from the previous destination and preserves
      hand-written `.gitignore` content.
- [ ] 6.9 `--no-stow` writes to `.git/info/exclude`; `none` writes nothing.
- [ ] 6.10 Unpaired marker in `.gitignore` is reported and the file is left unchanged.
- [ ] 6.11 Non-git vessel is skipped without error.

## 7. Documentation

- [ ] 7.1 `README.md` crew schema — document `stowage` and the so-far undocumented `excludes`,
      with the rendered region as an example.
- [ ] 7.2 `doc/guides/crew-provisioning.md` — how the region is maintained, the crew-vessel
      convention, and native assets as a supported exception requiring `git add -f`.
- [ ] 7.3 `CHANGELOG.md` — breaking entry: ignore rules move to `.gitignore` by default.
- [ ] 7.4 Delete `tmp/fleet-gitignore-vs-exclude.md` once the change is applied.

## 8. Verification

- [ ] 8.1 `npm test`.
- [ ] 8.2 `openspec validate add-gitignore-stowage --strict`.
- [ ] 8.3 `fleet muster <vessel> --dry-run` against the real `agents` crew repo; confirm the
      planned region and the planned prunes.
- [ ] 8.4 Real run; confirm `apps/<vessel>/AGENTS.md` and the six stale
      `apps/<vessel>/apps/<vessel>/AGENTS.md` duplicates become visible to `git status`. The
      compiled configs (`config/opencode.json`, `apps/*/config/*.json`) also become visible —
      do not commit them; `add-generated-config-stowage` ignores them deliberately.
- [ ] 8.5 Second run leaves `.gitignore` byte-identical.
- [ ] 8.6 Drop the now-unnecessary `!/apps/*/AGENTS.md` negation from `agents/.gitignore`.
