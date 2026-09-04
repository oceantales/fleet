# Design: Stowage

## Context

Three emitters write ignore rules today, and they are not equivalent:

| Emitter | Source | Shape today | Correct shape |
|---|---|---|---|
| `distributeSymlink()` → `addToGitExclude()` (`muster.js:1036`) | `path.relative(vessel.target, targetPath)` for every symlink | exact path emitted as an unanchored pattern | anchored, and collapsed to subtree rules |
| `crew.excludes` (`config.js:598`, applied `muster.js:1630`) | manifest, verbatim | pattern | pattern, unchanged |
| crew-repo render rule (`muster.js:1425`) | literal `**/AGENTS.*.md` | deliberately recursive | unchanged, moved into the region |

Only the first is wrong. The bug is a category error — a path emitted where a pattern is read —
and it is fleet's own output, not a manifest authoring mistake.

The volume matters as much as the shape. Per vessel, muster creates
`.{assistant}/agents/<name>.md` and `.{assistant}/commands/<name>.md` per asset, plus one link
per skill and plugin directory, across every configured assistant. A real fleet produces
hundreds of paths. That is fine in a file nobody reads; it is not fine in a committed one.

## Goals / Non-Goals

- Goals: rules that are visible, prunable, identical on every machine, and proportionate in
  size; a loud signal whenever fleet hides something it does not own; an opt-out for fleets that
  want ignore rules out of the tree.
- Non-Goals: changing what muster symlinks; deleting the stale
  `apps/<vessel>/apps/<vessel>/AGENTS.md` duplicates (this change only makes them visible);
  auto-migrating hand-written `.gitignore` content outside the markers.

## Decisions

**The region, not the file, is the primary fix.**
Moving to `.gitignore` buys visibility. Owning a *region* buys idempotence: it is regenerated
in full each run, so a rule fleet no longer needs simply stops being written. Append-only
`addToGitExclude()` can never achieve that in either file. This is why `exclude` mode keeps the
region rather than reverting to the old appender — the modes differ only in destination.

**Subtree granularity, with contents-globbing.**
`agents/`, `commands/`, `skills/` and `plugins/` under an assistant directory are wholly
fleet-owned, so one rule each replaces N per-asset rules. The assistant directory itself is not,
so `.claude/` is never ignored wholesale — `.claude/settings.json` and cargo targets such as
`.claude/settings.local.json` live there and are legitimately committed. Rules glob contents
(`/.claude/skills/*`) rather than the directory (`/.claude/skills/`) because git cannot
re-include a file whose parent directory is excluded; globbing contents leaves the directory
itself un-excluded and keeps negation available.

**Negations come from tracked files, not a directory scan.**
A scan would emit a negation for an untracked local-only asset, so two machines would render
different regions and a committed file would churn on every muster. `git ls-files` makes the
region a pure function of committed state, so every machine renders identical bytes. The cost
is that a brand-new native asset is hidden until someone runs `git add -f` once; the hidden-path
report names that command. The friction is deliberate — see below.

Git applies ignore rules only to untracked files, so a negation for a tracked entry changes
nothing about `git status`. It is emitted anyway: it documents the exception in the file where
someone would look for it, keeps `git check-ignore` and `git status --ignored` honest, and
protects the entry from `git clean -X`.

**Native assets are supported, not encouraged.**
The conventional shape is one crew vessel carrying the crew and cargo for the whole fleet.
Per-vessel assets sitting beside mustered ones cut against that, so fleet permits them rather
than restricting the user, and says exactly that in the docs. The `git add -f` step and the
warning together make the exception explicit at the moment someone takes it.

**Muster reports what the region hides.**
Coarse rules can hide a file nobody meant to hide — the original complaint, one level up. After
writing the region, muster lists every path it hides that fleet did not create and git does not
track:

```
[warn] api: .claude/skills/deploy-runbook is hidden by fleet's stowage region and not tracked.
       Crew assets conventionally live in the crew vessel. To keep it here: git add -f .claude/skills/deploy-runbook
```

This is what makes coarse rules safe, and it is cheap: fleet already knows its own symlink set.

**Determinism is a requirement, not a nicety.**
A committed region that differs between machines produces commit ping-pong. The region is
therefore sorted, host-independent, and derived only from the manifest plus tracked files.
Nothing host-derived may enter it — note that the render rule `**/AGENTS.*.md` is host-agnostic
even though the file it hides is not.

**Migration prunes rather than relying on precedence.**
`.gitignore` does outrank `.git/info/exclude`, but the legacy unanchored lines would keep
hiding `apps/*/AGENTS.md`, and no negation can rescue a file under an excluded directory. So in
`gitignore` mode, muster removes unmarked exclude lines that byte-equal a path it emits for that
vessel now. The match is exact and conservative: anything a human added stays.

**Unpaired markers are refused, not repaired.**
`injectBlock()` already refuses to modify content with one marker and not the other. The region
inherits that, so a hand-edited `.gitignore` is reported rather than silently rewritten.

## Rendered shape

```gitignore
# FLEET:STOWAGE:START — managed by fleet crew muster; do not edit
/AGENTS.md
/CLAUDE.md
/opencode.json
/.claude/settings.local.json
/.claude/agents/*
/.claude/commands/*
/.claude/skills/*
!/.claude/skills/deploy-runbook/
/.opencode/agents/*
/.opencode/commands/*
/.opencode/skills/*
# FLEET:STOWAGE:END
```

Explicit anchored paths first (root instruction files, then cargo targets), then subtree rules
grouped by assistant with their negations, then verbatim `crew.excludes`. Each group sorted.

## Risks / Trade-offs

- **Fleet writes a file the project owns.** Mitigated by the marked region, by `crew.stowage`,
  and by `--no-stow`. This is a real departure from the direction of `cf5e873`, which stopped
  muster writing author-owned `AGENTS.md` — the difference is that the region is bounded and
  the whole point of these rules is to be shared.
- **Vessels shared with people who do not use fleet** inherit `/AGENTS.md` in `.gitignore`, so a
  collaborator writing their own would find it ignored. The hidden-path report catches this for
  anyone running muster; for anyone not running muster, `crew.stowage: exclude` is the answer.
- **`git add -f` friction** for native assets. Accepted, per the convention above.

## Migration

1. First muster in `gitignore` mode writes the region and prunes matching legacy exclude lines.
2. Previously hidden files appear in `git status`: `apps/<vessel>/AGENTS.md`, the stale
   `apps/<vessel>/apps/<vessel>/AGENTS.md` duplicates, and the compiled configs
   `config/opencode.json` and `apps/<vessel>/config/*.json`. Committing or deleting the
   overlays is an author decision. The compiled configs should **not** be committed — they are
   build output of `config/agents.json` and partly machine-specific; a follow-up change adds
   them to the crew vessel's region deliberately. Until then they are visible-but-uncommitted,
   which is the correct interim state: better a visible artifact than a silently hidden source.
3. `agents/.gitignore` can drop its `!/apps/*/AGENTS.md` negation, which existed only to defeat
   the unanchored rule.
