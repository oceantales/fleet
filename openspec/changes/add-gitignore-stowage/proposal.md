# Proposal: Stowage — A Fleet-Maintained Ignore Region

## Why

Muster's ignore rules hid files nobody meant to hide, and the failure was invisible until a
change needed committing.

`distributeSymlink()` emits an ignore rule for every symlink it creates, using
`path.relative(vessel.target, targetPath)` — an exact known path written as a gitignore
*pattern*. A slash-free pattern matches that basename at any depth, so the rule for the root
render `AGENTS.md` also hid `apps/<vessel>/AGENTS.md`, the per-vessel source overlays fleet
itself reads via `crew.agents_md`. They had never been committed. The rule for `opencode.json`
hid `config/opencode.json` and `apps/*/config/opencode.json` the same way, while its exact
sibling `config/claude-settings.json` stayed tracked purely because no rule happened to match
its name. Two halves of one generated pair ended up with opposite version-control status by
accident, and six stale duplicate overlays at `apps/<vessel>/apps/<vessel>/AGENTS.md` — a
defect in fleet's own output — stayed invisible to `git status` for the same reason.

Anchoring the patterns fixes those symptoms but not the two structural problems behind them.

**The rules are unprunable.** `addToGitExclude()` only ever appends, deduplicating on exact
string equality. Rename a vessel, drop an assistant, retarget a cargo entry, and the stale rule
survives forever. Nothing in fleet can remove it.

**The rules are invisible and machine-local.** `.git/info/exclude` is not cloned, not diffable,
and absent from every normal workflow. A wrong rule presents as "the file simply isn't there",
with no discoverable cause — the reviewer sees no rule because the rule is not in the tree. The
same repository behaves differently on a second machine, since that machine's exclude file holds
whatever its own last muster wrote. For a tool whose purpose is distributing consistent
configuration across a fleet, keeping part of that configuration machine-local works against
the goal.

Fleet already has the mechanism for the fix. It owns marked regions inside author-owned files
for AGENTS.md blocks; the same shape applies to `.gitignore`.

## What Changes

- **Anchor and escape generated rules.** Paths fleet emits become root-anchored (`/AGENTS.md`),
  with gitignore metacharacters escaped. Manifest `crew.excludes` entries stay verbatim — those
  are patterns by intent.
- **Introduce a fleet-owned stowage region**, delimited by `# FLEET:STOWAGE:START` /
  `# FLEET:STOWAGE:END`, rewritten in full on every muster. Rules outside the markers are never
  touched. Because the region is regenerated rather than appended to, stale rules disappear on
  their own.
- **BREAKING** The region is written to the vessel's **`.gitignore`** by default, making the
  rules visible, diffable, cloned, and reviewable.
- **Collapse per-asset rules to subtree rules.** Muster symlinks one file per agent and command
  and one link per skill and plugin directory, per assistant — hundreds of paths in a real fleet.
  Enumerating them in a committed file would impose exactly the bookkeeping burden fleet exists
  to remove. The four collection directories (`agents/`, `commands/`, `skills/`, `plugins/`)
  are wholly fleet-owned, so each becomes one rule. Assistant directories are *not* ignored
  wholesale: `.claude/settings.json` and cargo targets beside them are legitimately committed.
- **Support native assets without encouraging them.** Subtree rules glob directory *contents*
  (`/.claude/skills/*`) rather than the directory, so a negation can re-include an entry — git
  cannot re-include a file whose parent directory is excluded. Negations are emitted for entries
  git already tracks, which keeps the region a pure function of committed state and identical on
  every machine. The conventional shape remains one crew vessel carrying the crew and cargo for
  the whole fleet; per-vessel assets are permitted so as not to restrict the user, and the docs
  say so in those terms.
- **Report what the region hides.** After writing, muster warns for every path the region hides
  that fleet did not create and git does not track, naming the `git add -f` that keeps it. This
  turns the original failure class — silently hidden files — from invisible into loud.
- **Add `crew.stowage: gitignore | exclude | none`** (default `gitignore`), merged fleet→vessel
  with vessel precedence, plus `--no-stow` to force `exclude` for a single run. In `exclude`
  mode the identical region is written to `.git/info/exclude`, so pruning and idempotence hold
  in both modes.
- **Migrate on first run.** In `gitignore` mode, unmarked lines in `.git/info/exclude` that
  byte-equal a path fleet emits for that vessel now are removed. Every other line is left alone.
  Precedence alone is not enough: the legacy *unanchored* lines would keep hiding
  `apps/*/AGENTS.md`, and a negation cannot rescue a file under an excluded directory.

Supersedes the **Git Exclude Management** requirement from `add-muster-command`.

## Impact

- Affected specs: `fleet`
- Affected code:
  - `src/lib/stowage.js` — new; rule-set construction and region rendering
  - `src/lib/blocks.js` — extract a marker-agnostic region core from `injectBlock()`/`stripBlock()`
  - `src/lib/config.js` — `normalizeStowage()` beside `normalizeExcludes()`
  - `src/lib/crew.js` — carry `stowage` through `resolveCrewForVessel()`
  - `src/commands/muster.js` — collect-then-write pass replacing `addToGitExclude()`
  - `src/cli.js` — `--no-stow` and help text
  - `README.md`, `doc/guides/crew-provisioning.md` — document `stowage` and the so-far
    undocumented `excludes`, plus the crew-vessel convention
- Vessels gain a `.gitignore` region on their next muster, and their `.git/info/exclude` loses
  the legacy fleet lines. Fleets that would rather keep ignore rules out of the tree set
  `crew.stowage: exclude`.
