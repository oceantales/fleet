## ADDED Requirements

### Requirement: Vessel Placeholder in Crew Instruction Paths

Fleet-level `crew.agents_md` and `crew.claude_md` MUST support `{vessel}` as a
complete path segment. Fleet MUST substitute the vessel name for `{vessel}` when
resolving crew for each vessel, so that one fleet-level declaration serves every
vessel and no vessel entry needs to repeat the pattern.

The placeholder MUST be a complete path segment. Partial-segment forms
(`AGENTS-{vessel}.md`), traversal (`..`), and other wildcard characters MUST be
rejected with a configuration error, matching the validation already applied to
`crew.writable_paths`.

A vessel-level `crew.agents_md` MUST continue to take precedence over the fleet-level
declaration and MUST NOT be templated, since the vessel is already known.

#### Scenario: Fleet-level template serves every vessel

- **GIVEN** a manifest with `crew: { agents_md: agents/apps/{vessel}/AGENTS.md }` and
  vessels `core` and `dogwatch`, neither declaring `crew.agents_md`
- **WHEN** Fleet resolves crew for each vessel
- **THEN** vessel `core` resolves to `<manifest-dir>/agents/apps/core/AGENTS.md`
- **AND** vessel `dogwatch` resolves to `<manifest-dir>/agents/apps/dogwatch/AGENTS.md`

#### Scenario: Vessel-level value overrides the template

- **GIVEN** fleet-level `crew: { agents_md: agents/apps/{vessel}/AGENTS.md }`
- **AND** vessel `legacy` declares `crew: { agents_md: docs/legacy-agents.md }`
- **WHEN** Fleet resolves crew for vessel `legacy`
- **THEN** the resolved path is `<manifest-dir>/docs/legacy-agents.md`

#### Scenario: Placeholder rejected outside a complete path segment

- **GIVEN** a manifest with `crew: { agents_md: agents/apps/AGENTS-{vessel}.md }`
- **WHEN** Fleet loads the configuration
- **THEN** Fleet raises a configuration error stating that `{vessel}` must be a
  complete path segment

### Requirement: Crew Root Derivation Independent of `agents_md`

Fleet MUST derive the crew repository root from the configured crew source paths —
the `agents`, `commands`, or `skills` directory conventions, or a `config/` cargo
source — and MUST NOT derive it from `crew.agents_md`. A templated `agents_md` does not
identify a single directory, and a per-vessel `agents_md` points inside
`apps/<vessel>/`, two segments below the root.

Every consumer of the crew root MUST use this derivation, including block rendering,
the fleet topology block, config composition, and `--fit-out` stub creation.

#### Scenario: Crew root derived when `agents_md` is unset

- **GIVEN** a manifest with `crew: { agents: agents/agents/ }` and no `agents_md`
- **WHEN** Fleet derives the crew repository root
- **THEN** the root resolves to `<manifest-dir>/agents`

#### Scenario: Per-vessel `agents_md` does not become the crew root

- **GIVEN** vessel `strategie` declares `crew: { agents_md: agents/apps/strategie/AGENTS.md }`
- **AND** the manifest declares no fleet-level `agents_md`
- **WHEN** Fleet derives paths for block rendering
- **THEN** the crew root is `<manifest-dir>/agents`, not
  `<manifest-dir>/agents/apps/strategie`
- **AND** no `apps/strategie/apps/strategie/` path is created

#### Scenario: Config composition enabled without `agents_md`

- **GIVEN** a manifest with `crew: { agents: agents/agents/ }`, no `agents_md`, and a
  `config/agents.json` baseline in the crew repository
- **WHEN** `fleet crew muster` runs
- **THEN** config composition is enabled and compiles per-vessel assistant configs

#### Scenario: Fit-out works without `agents_md`

- **GIVEN** a manifest with no fleet-level `agents_md` and a vessel whose
  `apps/<vessel>/AGENTS.md` is missing
- **WHEN** `fleet crew muster --fit-out` runs
- **THEN** Fleet creates the missing `apps/<vessel>/AGENTS.md` stub

### Requirement: Mandatory Per-Vessel Instruction File

Fleet MUST treat the per-vessel instruction file as mandatory and vessel-specific.
Every vessel, including the crew vessel itself, MUST default to
`<crew-root>/apps/<vessel>/AGENTS.md` when no `crew.agents_md` is configured for it.

Fleet MUST NOT distribute one shared instruction file to multiple vessel roots. When a
fleet-level `agents_md` contains no `{vessel}` placeholder, Fleet MUST warn that the
value is obsolete and MUST ignore it.

When a vessel's instruction file is absent, Fleet MUST warn and skip that vessel's
instruction symlink. Creating the file remains available through
`fleet crew muster --fit-out`.

#### Scenario: Crew vessel gets its own instruction file

- **GIVEN** a manifest whose crew root is `<manifest-dir>/agents` and whose vessel
  `agents` targets that same directory
- **AND** vessel `agents` declares no `crew.agents_md`
- **WHEN** Fleet resolves crew for vessel `agents`
- **THEN** the resolved path is `<manifest-dir>/agents/apps/agents/AGENTS.md`

#### Scenario: Non-templated fleet-level value reported as obsolete

- **GIVEN** a manifest with `crew: { agents_md: agents/AGENTS.md }` and vessels that
  declare no `crew.agents_md`
- **WHEN** `fleet crew muster` runs
- **THEN** Fleet warns that the non-templated `agents_md` is obsolete
- **AND** no vessel root receives a symlink to `agents/AGENTS.md`

#### Scenario: Missing instruction file warns instead of falling back

- **GIVEN** vessel `passwords` whose `apps/passwords/AGENTS.md` does not exist
- **WHEN** `fleet crew muster` runs
- **THEN** Fleet warns that the source is missing
- **AND** `passwords/AGENTS.md` receives no symlink
