## ADDED Requirements

### Requirement: Anchored Generated Ignore Rules

Every ignore rule Fleet derives from a path it created MUST be root-anchored with a leading
`/`, so it matches only the path Fleet wrote and never the same basename at another depth.
Fleet MUST escape gitignore metacharacters (`*`, `?`, `[`, `]`, `\`) and a trailing space in
derived paths.

Patterns supplied by the operator through `crew.excludes` MUST be written verbatim. They are
patterns by intent and MUST NOT be anchored or escaped.

#### Scenario: Root instruction file does not hide crew sources

- **GIVEN** muster symlinks `<vessel>/AGENTS.md`
- **WHEN** muster writes the vessel's ignore rules
- **THEN** the rule is `/AGENTS.md`
- **AND** a file at `apps/<vessel>/AGENTS.md` in the same repository is not ignored

#### Scenario: Manifest pattern passes through unchanged

- **GIVEN** `crew.excludes` contains `tmp/*.log`
- **WHEN** muster writes the vessel's ignore rules
- **THEN** the rule `tmp/*.log` appears verbatim, without a leading `/` and without escaping

### Requirement: Ignore Rule Stowage

Fleet MUST maintain its ignore rules as a single contiguous region delimited by
`# FLEET:STOWAGE:START` and `# FLEET:STOWAGE:END`. The region MUST be regenerated in full on
every muster run, so that a rule Fleet no longer needs stops being written without any removal
step. Content outside the markers MUST NOT be modified.

The region's destination is `crew.stowage`, which MUST accept `gitignore` (default), `exclude`,
or `none`, and MUST merge fleet→vessel with vessel values taking precedence, like every other
crew key. `gitignore` writes the region to `<vessel>/.gitignore`; `exclude` writes the identical
region to `<vessel>/.git/info/exclude`; `none` writes no rules. `fleet muster --no-stow` and
`fleet crew muster --no-stow` MUST force `exclude` for that run.

When the effective mode no longer targets a file that carries a region, Fleet MUST remove the
region from that file, leaving surrounding content intact.

The region MUST be deterministic: sorted, host-independent, and derived only from the manifest
and from files git tracks, so that every machine mustering the same fleet renders identical
bytes.

If a target file contains one marker without its pair, Fleet MUST report it and MUST NOT modify
the file.

Vessels whose target is not a git repository MUST be skipped, as today.

#### Scenario: Stale rule disappears without a removal step

- **GIVEN** a vessel whose region contains `/opencode.json` from an earlier run
- **AND** the cargo entry that produced it has been removed from the manifest
- **WHEN** muster runs
- **THEN** the regenerated region does not contain `/opencode.json`
- **AND** rules outside the markers are unchanged

#### Scenario: Region is idempotent

- **GIVEN** a vessel that has been mustered once
- **WHEN** muster runs again with an unchanged manifest
- **THEN** `<vessel>/.gitignore` is byte-identical to before the run

#### Scenario: Region is identical across hosts

- **GIVEN** two machines with different hostnames mustering the same fleet and the same commit
- **WHEN** muster runs on each
- **THEN** both render byte-identical region content

#### Scenario: Mode switch removes the region from the previous destination

- **GIVEN** a vessel mustered with `crew.stowage: gitignore`
- **WHEN** muster runs with `crew.stowage: exclude`
- **THEN** the region is absent from `<vessel>/.gitignore`
- **AND** the region is present in `<vessel>/.git/info/exclude`
- **AND** any hand-written content in `<vessel>/.gitignore` is preserved

#### Scenario: Hand-edited markers are refused

- **GIVEN** `<vessel>/.gitignore` contains `# FLEET:STOWAGE:START` with no matching end marker
- **WHEN** muster runs
- **THEN** Fleet reports the unpaired marker
- **AND** `<vessel>/.gitignore` is unchanged

### Requirement: Collection Subtree Rules

For each assistant directory it populates, Fleet MUST emit one rule per fleet-owned collection
directory — `agents`, `commands`, `skills`, `plugins` — rather than one rule per distributed
asset. A collection directory that Fleet did not populate MUST NOT produce a rule.

Fleet MUST NOT ignore an assistant directory wholesale; files beside the collection directories,
such as `.claude/settings.json`, are outside Fleet's ownership.

Subtree rules MUST glob the directory's contents (`/.claude/skills/*`) rather than the directory
itself, so that a later negation can re-include an entry.

For every entry inside a stowed collection directory that Fleet did not create and that git
tracks, Fleet MUST emit a negation rule so the entry stays visible to git. Negations MUST be
derived from tracked files only, never from a directory scan, so that an untracked local file
cannot change the region.

Paths Fleet writes outside the collection directories — root instruction files and cargo
targets — MUST be emitted as individual anchored rules.

#### Scenario: Assets collapse to one rule per collection

- **GIVEN** muster distributes 40 skills into `.claude/skills/`
- **WHEN** muster writes the region
- **THEN** the region contains `/.claude/skills/*`
- **AND** the region contains no rule naming an individual skill

#### Scenario: Committed native asset is re-included

- **GIVEN** `.claude/skills/deploy-runbook/` exists, was not created by Fleet, and is tracked
- **WHEN** muster writes the region
- **THEN** the region contains `!/.claude/skills/deploy-runbook/` after `/.claude/skills/*`

#### Scenario: Untracked native asset produces no rule

- **GIVEN** `.claude/skills/scratch/` exists, was not created by Fleet, and is untracked
- **WHEN** muster writes the region
- **THEN** the region contains no rule naming `scratch`

#### Scenario: Assistant settings file is not ignored

- **GIVEN** a vessel with `.claude/settings.json` that Fleet does not distribute
- **WHEN** muster writes the region
- **THEN** `.claude/settings.json` is not ignored

#### Scenario: Cargo target is emitted individually

- **GIVEN** a cargo entry whose target is `.claude/settings.local.json`
- **WHEN** muster writes the region
- **THEN** the region contains `/.claude/settings.local.json`

### Requirement: Hidden Path Reporting

After writing the region, Fleet MUST report every path the region hides that Fleet did not
create and that git does not track. The report MUST name the path and the command that keeps it
under version control.

#### Scenario: Untracked native asset is reported

- **GIVEN** `.claude/skills/scratch/` exists, was not created by Fleet, and is untracked
- **WHEN** muster runs
- **THEN** Fleet warns that `.claude/skills/scratch` is hidden by the stowage region and not
  tracked
- **AND** the warning names `git add -f .claude/skills/scratch`

#### Scenario: Nothing to report

- **GIVEN** a vessel whose stowed directories contain only Fleet-created entries
- **WHEN** muster runs
- **THEN** no hidden-path warning is emitted

### Requirement: Stowage Migration From Legacy Excludes

When the effective mode is `gitignore`, Fleet MUST remove unmarked lines from
`<vessel>/.git/info/exclude` that are byte-equal to a path Fleet emits for that vessel on the
current run. Every other line MUST be preserved, including lines a human added and lines Fleet
no longer recognises.

Precedence alone MUST NOT be relied on: a legacy unanchored line would continue to hide files
that the new region does not hide.

#### Scenario: Legacy unanchored line is pruned

- **GIVEN** `<vessel>/.git/info/exclude` contains the unmarked line `AGENTS.md` from an earlier
  Fleet version
- **AND** muster emits `/AGENTS.md` on this run
- **WHEN** muster runs in `gitignore` mode
- **THEN** the `AGENTS.md` line is removed from `.git/info/exclude`
- **AND** `apps/<vessel>/AGENTS.md` is no longer ignored

#### Scenario: Human-authored exclude line survives

- **GIVEN** `<vessel>/.git/info/exclude` contains `notes-to-self.md`
- **AND** Fleet emits no rule for that path
- **WHEN** muster runs in `gitignore` mode
- **THEN** `notes-to-self.md` is still present in `.git/info/exclude`

### Requirement: Stowage Dry Run

`--dry-run` MUST report the region Fleet would write, the legacy exclude lines it would prune,
and any hidden-path warnings, without modifying `.gitignore` or `.git/info/exclude`.

#### Scenario: Dry run reports without writing

- **GIVEN** a vessel with no stowage region yet
- **WHEN** `fleet muster <vessel> --dry-run` runs
- **THEN** Fleet prints the region it would write and the legacy lines it would prune
- **AND** `<vessel>/.gitignore` and `<vessel>/.git/info/exclude` are unchanged
