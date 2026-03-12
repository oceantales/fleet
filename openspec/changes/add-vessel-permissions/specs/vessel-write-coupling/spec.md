# Vessel Write Coupling

## ADDED Requirements

### Requirement: Coupled field in crew config

The fleet manifest SHALL support an optional `coupled` field inside the
`crew` block. The value MUST be an array of arrays, where each inner array
contains two or more vessel names. A 2-element array defines a single
bidirectional write-access pair. An array of N elements (N >= 3) defines a
**group** — all N*(N-1)/2 pairs are generated, meaning every vessel in the
group can write to every other vessel in the group.

#### Scenario: Valid coupled pair declaration

- **GIVEN** a `.fleet.yml` with:
  ```yaml
  crew:
    coupled:
      - [core, dogwatch]
      - [core, lanyard]
  ```
- **WHEN** fleet loads the configuration
- **THEN** the coupled pairs are parsed as
  `[["core", "dogwatch"], ["core", "lanyard"]]`

#### Scenario: Valid coupled group declaration

- **GIVEN** a `.fleet.yml` with:
  ```yaml
  crew:
    coupled:
      - [core, api, web]
  ```
- **WHEN** fleet loads the configuration
- **THEN** the group is expanded into pairs:
  `[["core", "api"], ["core", "web"], ["api", "web"]]`

#### Scenario: Coupled entry references unknown vessel

- **GIVEN** a `.fleet.yml` with `coupled: [[core, nonexistent]]`
- **AND** no vessel named `nonexistent` exists in the manifest
- **WHEN** fleet loads the configuration
- **THEN** fleet emits a warning:
  `[warn] coupled pair references unknown vessel "nonexistent"`
- **AND** the pair is skipped (muster continues)

#### Scenario: Coupled entry with fewer than 2 elements

- **GIVEN** a `.fleet.yml` with `coupled: [[core]]` (only one element)
- **WHEN** fleet loads the configuration
- **THEN** fleet raises a `FleetConfigError` indicating each coupled entry
  must contain at least 2 vessel names

#### Scenario: Coupled entry with duplicate vessel names

- **GIVEN** a `.fleet.yml` with `coupled: [[core, api, core]]`
- **WHEN** fleet loads the configuration
- **THEN** fleet raises a `FleetConfigError` indicating the entry contains
  a duplicate vessel name

### Requirement: Vessel-level crew can extend coupled entries

A vessel's `crew` block MAY declare additional `coupled` entries (pairs or
groups). Vessel-level entries are expanded to pairs and merged with
fleet-level pairs (union of all pairs, deduplicated by sorted pair).

#### Scenario: Vessel adds coupling not in fleet-level crew

- **GIVEN** fleet-level `crew.coupled: [[core, dogwatch]]`
- **AND** vessel `ci` has `crew.coupled: [[ci, hawser-server]]`
- **WHEN** muster resolves crew for vessel `ci`
- **THEN** the effective coupled set includes both `[core, dogwatch]` and
  `[ci, hawser-server]`

### Requirement: Coupled field is optional

When `crew.coupled` is absent, muster SHALL treat all vessels as non-coupled
(all sibling paths get edit deny, making them read-only).

#### Scenario: No coupled field present

- **GIVEN** a `.fleet.yml` with no `coupled` key in `crew`
- **WHEN** muster generates permission entries
- **THEN** all sibling vessel paths get `edit: deny` entries
- **AND** no `FleetConfigError` is raised
