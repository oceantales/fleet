# Vessel Read Permissions

## ADDED Requirements

### Requirement: Auto-generate external_directory allows for all fleet vessels

During `fleet crew muster`, muster SHALL compute relative paths between all
vessel targets in the resolved manifest and inject `external_directory` allow
entries into the cargo source `config/opencode.json`. Each vessel in the
manifest SHALL receive an entry of the form `"../<name>/**": "allow"` (where
the relative path is computed from vessel targets, not assumed).

#### Scenario: Two sibling vessels under the same parent directory

- **GIVEN** a fleet manifest with vessels `core` (target: `apps/core`) and
  `dogwatch` (target: `apps/dogwatch`)
- **WHEN** `fleet crew muster` runs
- **THEN** `config/opencode.json` contains
  `"external_directory": {"../core/**": "allow", "../dogwatch/**": "allow"}`

#### Scenario: Self-reference is excluded

- **GIVEN** a fleet manifest with vessels `core` and `dogwatch`
- **WHEN** muster computes entries for vessel `core`
- **THEN** no entry for `../core/**` pointing to itself is emitted
  (self-referential entries are harmless but unnecessary; either including or
  excluding them is acceptable)

#### Scenario: Vessel with non-standard relative path

- **GIVEN** a fleet manifest with vessel `architecture` (target: `.`) and
  vessel `core` (target: `apps/core`)
- **WHEN** muster computes relative paths
- **THEN** the entry for `architecture` from `core`'s perspective is
  `"../../**": "allow"` (or the correct computed relative path)

### Requirement: Generate read-only edit denies for non-coupled vessels

Muster SHALL inject `edit: deny` entries for every vessel that is NOT in a
`crew.coupled` pair. This makes non-coupled sibling vessels read-only:
accessible via `external_directory` but not editable.

#### Scenario: Non-coupled vessel gets edit deny

- **GIVEN** a fleet with vessels `core`, `ci`, `dogwatch` and
  `coupled: [[core, dogwatch]]`
- **WHEN** muster generates permission entries
- **THEN** `config/opencode.json` contains `"edit": {"../ci/**": "deny"}`
- **AND** does NOT contain `"edit": {"../core/**": "deny"}` or
  `"edit": {"../dogwatch/**": "deny"}`

#### Scenario: No coupled pairs means all siblings are read-only

- **GIVEN** a fleet with vessels `core`, `ci`, `dogwatch` and no `coupled` key
- **WHEN** muster generates permission entries
- **THEN** `config/opencode.json` contains edit deny entries for ALL sibling
  vessel paths

### Requirement: Generate Claude-format permission entries

Muster SHALL translate vessel permission entries into Claude's array-based
format and union-merge them into the cargo source `config/claude-settings.json`.

#### Scenario: Read-only vessel in Claude format

- **GIVEN** vessel `ci` is not coupled
- **WHEN** muster generates Claude entries
- **THEN** `config/claude-settings.json` contains `Read(../ci/**)` in the
  `allow` array
- **AND** contains `Edit(../ci/**)`, `Write(../ci/**)`,
  `MultiEdit(../ci/**)` in the `deny` array

#### Scenario: Coupled vessel in Claude format

- **GIVEN** vessel `core` is in a coupled pair
- **WHEN** muster generates Claude entries
- **THEN** `config/claude-settings.json` contains `Read(../core/**)` in the
  `allow` array
- **AND** contains `Edit(../core/**)`, `Write(../core/**)`,
  `MultiEdit(../core/**)` in the `allow` array

### Requirement: Deep-merge preserves existing entries

Muster SHALL deep-merge vessel permission entries into the cargo source files
without removing existing entries written by `distribute-security` or
hand-written by the operator.

#### Scenario: Security baseline entries are preserved

- **GIVEN** `config/opencode.json` contains
  `"external_directory": {"*": "deny", "~/.config/opencode/skills/**": "allow"}`
  from the security baseline
- **WHEN** muster adds vessel entries
- **THEN** the baseline entries remain unchanged
- **AND** vessel entries are added alongside them

#### Scenario: Idempotent on repeated runs

- **GIVEN** muster has already injected vessel permissions
- **WHEN** muster runs again with the same manifest
- **THEN** `config/opencode.json` content is identical (no duplicate keys,
  no changed values)

### Requirement: Dry-run support

When `--dry-run` is passed, muster SHALL log planned permission changes
without modifying any cargo source files.

#### Scenario: Dry-run logs planned changes

- **GIVEN** `--dry-run` is passed to `fleet crew muster`
- **WHEN** muster computes vessel permissions
- **THEN** planned `external_directory` and `edit` entries are logged
- **AND** `config/opencode.json` and `config/claude-settings.json` are not
  modified
