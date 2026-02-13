## MODIFIED Requirements

### Requirement: Vessel Name Uniqueness

Vessel names MUST be unique within the manifest file that defines them. Cross-manifest duplicate names (the same name in different included manifests) MUST be allowed. When duplicate names exist across manifests, Fleet MUST use qualified names (`<manifest-name>/<vessel-name>`) for disambiguation.

The manifest name for qualification is derived from:
1. The `name` field on the include entry (e.g., `- path: f/.fleet.yml, name: f` yields qualifier `f`).
2. If no name is provided, the directory name containing the manifest (e.g., `hr/.fleet.yml` yields qualifier `hr`).
3. The root manifest has no qualifier prefix; its vessels are always unqualified.

#### Scenario: Cross-manifest duplicates allowed

- **GIVEN** sub-fleet `f/.fleet.yml` defines vessel `agents`
- **AND** sub-fleet `hr/.fleet.yml` defines vessel `agents`
- **WHEN** Fleet loads the root manifest that includes both
- **THEN** the configuration loads successfully with both vessels accessible as `f/agents` and `hr/agents`

#### Scenario: Within-manifest duplicates still rejected

- **GIVEN** a single `.fleet.yml` defines two vessels both named `agents`
- **WHEN** Fleet loads the configuration
- **THEN** Fleet throws a duplicate name error

#### Scenario: Root manifest vessels are unqualified

- **GIVEN** the root manifest defines vessel `core`
- **AND** sub-fleet `platform` also defines vessel `core`
- **WHEN** Fleet loads the configuration
- **THEN** the root vessel is `core` and the sub-fleet vessel is `platform/core`

### Requirement: Qualified Name Resolution

All Fleet commands that accept a vessel name argument MUST support qualified names in the format `<qualifier>/<vessel-name>`. When an unqualified name is provided:

- If exactly one vessel matches across all manifests, it resolves to that vessel.
- If multiple vessels match (ambiguous), Fleet MUST print an error listing the qualified options and exit.

Qualified names MUST be accepted by: `fleet status`, `fleet crew muster`, `fleet checkout`, `fleet vessel ... flag`, `fleet vessel ... backlog`, `fleet abandon`.

#### Scenario: Unqualified name resolves when unambiguous

- **GIVEN** only one vessel named `web` exists across all manifests
- **WHEN** `fleet status web` runs
- **THEN** status scopes to that vessel

#### Scenario: Unqualified name errors when ambiguous

- **GIVEN** vessel `agents` exists in sub-fleets `f` and `hr`
- **WHEN** `fleet status agents` runs
- **THEN** Fleet prints: "Ambiguous vessel name 'agents'. Did you mean: f/agents, hr/agents?"

#### Scenario: Qualified name resolves

- **GIVEN** vessel `agents` exists in sub-fleets `f` and `hr`
- **WHEN** `fleet status f/agents` runs
- **THEN** status scopes to the `f` sub-fleet's `agents` vessel

#### Scenario: Unknown qualified name errors

- **GIVEN** no sub-fleet named `ops` exists
- **WHEN** `fleet status ops/agents` runs
- **THEN** Fleet prints an error about unknown qualifier `ops`

### Requirement: Status Display with Qualified Names

`fleet status` MUST display qualified vessel names when duplicate names exist across sub-fleets. When all names are globally unique, display MUST remain unchanged (no qualifiers shown). In `--deep` mode, the sub-fleet grouping already provides context, so vessel names within groups MAY remain unqualified.

#### Scenario: Status shows qualified names for duplicates

- **GIVEN** vessel `agents` in sub-fleets `f` and `hr`, and vessel `web` only in `f`
- **WHEN** `fleet status -a` runs
- **THEN** the output shows `f/agents`, `hr/agents`, and `web` (no qualifier needed for web)

#### Scenario: Status unchanged when no duplicates

- **GIVEN** all vessels have globally unique names
- **WHEN** `fleet status` runs
- **THEN** output is identical to current behavior (no qualifiers)

### Requirement: Config Loader Scoped Uniqueness

The `FleetConfigLoader` MUST change its duplicate detection from global rejection to manifest-scoped validation:

- Within a single manifest file, duplicate vessel names MUST be rejected (error).
- Across different manifest files (via includes), duplicate vessel names MUST be allowed.
- Each vessel MUST store its qualifier (derived from the include entry's name or directory).
- The `vesselMap` MAY contain multiple vessels with the same base name, keyed by qualified name when duplicates exist.

#### Scenario: Config loader stores qualifier

- **GIVEN** sub-fleet included as `- path: platform/.fleet.yml, name: platform`
- **AND** the sub-fleet defines vessel `api`
- **WHEN** Fleet loads the configuration
- **THEN** the vessel has qualifier `platform` and is resolvable as `platform/api`

#### Scenario: Backward compatible with unique names

- **GIVEN** all vessels across all manifests have unique names
- **WHEN** Fleet loads the configuration
- **THEN** the config result is identical to current behavior (no qualifiers needed, all commands work with unqualified names)

### Requirement: Crew Muster with Qualified Names

`fleet crew muster` MUST accept qualified vessel names for scoping. When scoping to a sub-fleet by name, all vessels in that sub-fleet are mustered. When scoping to a qualified vessel name, only that specific vessel is mustered.

#### Scenario: Muster scoped by qualified vessel name

- **GIVEN** vessel `agents` exists in sub-fleets `f` and `hr`
- **WHEN** `fleet crew muster f/agents` runs
- **THEN** only the `f` sub-fleet's `agents` vessel is mustered

#### Scenario: Muster scoped by sub-fleet name

- **GIVEN** sub-fleet `f` contains vessels `agents` and `api`
- **WHEN** `fleet crew muster f` runs
- **THEN** both `agents` and `api` in sub-fleet `f` are mustered
