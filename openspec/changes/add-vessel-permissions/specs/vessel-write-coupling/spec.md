# Vessel Write Coupling

## ADDED Requirements

### Requirement: Coupled field in crew config

The fleet manifest SHALL support an optional `coupled` field inside the
`crew` block. The value MUST be an array of 2-element arrays, where each
inner array contains two vessel names that form a bidirectional write-access
pair.

#### Scenario: Valid coupled declaration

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

#### Scenario: Coupled pair references unknown vessel

- **GIVEN** a `.fleet.yml` with `coupled: [[core, nonexistent]]`
- **AND** no vessel named `nonexistent` exists in the manifest
- **WHEN** fleet loads the configuration
- **THEN** fleet emits a warning:
  `[warn] coupled pair references unknown vessel "nonexistent"`
- **AND** the pair is skipped (muster continues)

#### Scenario: Coupled pair with invalid format

- **GIVEN** a `.fleet.yml` with `coupled: [[core]]` (only one element)
- **WHEN** fleet loads the configuration
- **THEN** fleet raises a `FleetConfigError` indicating each coupled entry
  must be a 2-element array

#### Scenario: Coupled pair with duplicate entries

- **GIVEN** a `.fleet.yml` with `coupled: [[core, core]]`
- **WHEN** fleet loads the configuration
- **THEN** fleet raises a `FleetConfigError` indicating paired vessels must
  be distinct

### Requirement: Vessel-level crew can extend coupled pairs

A vessel's `crew` block MAY declare additional `coupled` pairs. Vessel-level
coupled pairs SHALL be merged with fleet-level coupled pairs (union of all
pairs, deduplicated).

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
