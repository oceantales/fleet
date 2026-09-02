## ADDED Requirements

### Requirement: Block Directives in Vessel Instruction Files

The versioned `apps/<vessel>/AGENTS.md` MUST be author-owned and MUST NOT contain
expanded block bodies. Authors MUST mark where a configured block belongs with a
single-line directive:

```markdown
<!-- FLEET:BLOCK COMMON -->
```

The directive identifier MUST match a configured block `id`. Fleet MUST NOT write to
the versioned instruction file during a normal muster run.

#### Scenario: Directive marks block placement

- **GIVEN** `apps/api/AGENTS.md` containing prose followed by
  `<!-- FLEET:BLOCK SECURITY -->`
- **AND** a configured block `SECURITY`
- **WHEN** `fleet crew muster` runs
- **THEN** the versioned `apps/api/AGENTS.md` is byte-identical to before the run

#### Scenario: Unknown directive identifier

- **GIVEN** `apps/api/AGENTS.md` containing `<!-- FLEET:BLOCK TYPO -->`
- **AND** no configured block with id `TYPO`
- **WHEN** `fleet crew muster` runs
- **THEN** Fleet warns that the directive names an unconfigured block
- **AND** the directive line is passed through to the rendered file unchanged

### Requirement: Always-Rendered Host Variant

Whenever a vessel's versioned instruction file exists, Fleet MUST render
`apps/<vessel>/AGENTS.<hostname>.md` on every muster run, regardless of whether any
host-specific block resolves for the current host. The rendered file MUST be a verbatim
copy of the versioned file in which each `<!-- FLEET:BLOCK <ID> -->` line is replaced by
the expanded block, delimited by `<!-- <ID>:START -->` and `<!-- <ID>:END -->`.

Fleet MUST add the `**/AGENTS.*.md` pattern to the crew repository's git exclude file so
rendered variants are never committed.

Fleet MUST symlink the rendered variant, and only the rendered variant, to
`<vessel>/AGENTS.md`.

A configured block that the versioned file places nowhere MUST be appended to the
rendered file and reported, so that a forgotten directive cannot silently drop security
guardrails from a vessel. A legacy expanded pair (see below) counts as a placement and
MUST suppress that append, so no block is ever rendered twice.

#### Scenario: Render produced with no host block configured

- **GIVEN** a vessel whose versioned instruction file carries `<!-- FLEET:BLOCK COMMON -->`
- **AND** no configured block resolves a source for the current host
- **WHEN** `fleet crew muster` runs
- **THEN** `apps/<vessel>/AGENTS.<hostname>.md` is written with COMMON expanded
- **AND** `<vessel>/AGENTS.md` is a symlink to that rendered file

#### Scenario: Render carries both common and host blocks

- **GIVEN** configured blocks `COMMON` and `HOSTS`, where `HOSTS` resolves
  `config/blocks/hosts/%host%.md` for the current host
- **AND** the versioned file carries a directive for each
- **WHEN** `fleet crew muster` runs
- **THEN** the rendered file contains both expanded bodies at the directive positions
- **AND** the versioned file still contains only the two directive lines

#### Scenario: Author prose preserved verbatim

- **GIVEN** a versioned file with vessel-specific prose before and after its directives
- **WHEN** `fleet crew muster` runs
- **THEN** the rendered file reproduces that prose byte-for-byte, with only the
  directive lines substituted

#### Scenario: Configured block with no directive is appended and reported

- **GIVEN** configured blocks `COMMON` and `SECURITY`
- **AND** a versioned file carrying a directive for `COMMON` only
- **WHEN** `fleet crew muster` runs
- **THEN** the rendered file contains COMMON at its directive position and SECURITY
  appended at the end
- **AND** Fleet reports that `SECURITY` had no directive

#### Scenario: Rendered variant excluded from version control

- **GIVEN** a crew repository receiving its first render
- **WHEN** `fleet crew muster` runs
- **THEN** `**/AGENTS.*.md` is present in the crew repository's git exclude file
- **AND** `git status` in the crew repository reports no new untracked file for the
  rendered variant

### Requirement: Legacy Expanded Blocks Are Reported, Not Rewritten

A versioned instruction file MAY still contain an expanded
`<!-- <ID>:START -->…<!-- <ID>:END -->` pair from before directives existed. Fleet MUST
warn that the pair should be replaced with a `<!-- FLEET:BLOCK <ID> -->` directive, and
MUST leave the pair exactly as written. Fleet MUST NOT refresh its body, empty it, strip
it, or reorder it, and MUST pass it through to the rendered file verbatim.

#### Scenario: Legacy pair suppresses the append for its block

- **GIVEN** a configured `SECURITY` block
- **AND** a versioned file that carries an expanded `SECURITY` pair and no directive
  for it — the state of every file written by the previous behaviour
- **WHEN** `fleet crew muster` runs
- **THEN** the rendered file contains exactly one `SECURITY` block
- **AND** it is the legacy body, not the configured block source

#### Scenario: Legacy pair left untouched

- **GIVEN** `apps/api/AGENTS.md` containing an expanded `<!-- SECURITY:START -->` pair
  whose body no longer matches the configured block source
- **WHEN** `fleet crew muster` runs
- **THEN** Fleet warns that the expanded `SECURITY` block should become a directive
- **AND** the versioned file is byte-identical to before the run
- **AND** the rendered file reproduces the stale body verbatim, and the configured
  block source does not replace it until an author swaps the pair for a directive

#### Scenario: Directive and legacy pair for the same block

- **GIVEN** a versioned file containing both `<!-- FLEET:BLOCK SECURITY -->` and a
  separate expanded `<!-- SECURITY:START -->` pair
- **WHEN** `fleet crew muster` runs
- **THEN** Fleet warns about the duplicate placement
- **AND** the directive is expanded and the legacy pair is passed through unchanged

### Requirement: Stub Creation Only on Fit-Out

Fleet MUST NOT create a vessel instruction file during a normal muster run. When the
versioned file is absent, Fleet MUST warn, render nothing, and create no symlink.

`fleet crew muster --fit-out` MUST create the missing file, and the created stub MUST
contain one `<!-- FLEET:BLOCK <ID> -->` directive per configured block rather than
expanded bodies.

#### Scenario: Missing file is not created by default

- **GIVEN** vessel `passwords` whose `apps/passwords/AGENTS.md` does not exist
- **WHEN** `fleet crew muster` runs
- **THEN** Fleet warns that the source is missing
- **AND** no file is created under `apps/passwords/`
- **AND** `passwords/AGENTS.md` receives no symlink

#### Scenario: Fit-out creates a directive-only stub

- **GIVEN** configured blocks `COMMON`, `SECURITY` and `HOSTS`
- **AND** vessel `passwords` whose `apps/passwords/AGENTS.md` does not exist
- **WHEN** `fleet crew muster --fit-out` runs
- **THEN** `apps/passwords/AGENTS.md` is created containing a directive for each of the
  three blocks and no expanded body
