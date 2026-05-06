# Fleet (Delta)

## MODIFIED Requirements

### Requirement: Fleet Manifest Schema

The Fleet manifest MUST define vessels (the Fleet term for individual git
repositories) under a top-level `vessels` array. Each vessel MUST provide a
unique `name` and a `remote` git URL. Each vessel MAY provide a `target`
directory where the repository will live on disk; when omitted, Fleet MUST
default the target to a folder named like the vessel in the directory
containing the `.fleet.yml` that defined it. Vessels MAY provide `description`
text and MAY specify a `branch` name, which defaults to `main` when omitted.

The manifest MAY declare a `crew` block at the fleet level. The `crew` block
MAY contain a `coupled` field: an array of arrays, where each inner array
contains two or more vessel names. A 2-element array defines a single
bidirectional write-access pair. An array of N elements (N >= 3) defines a
group — all N*(N-1)/2 pairs are generated internally. Each vessel name
MUST reference a vessel defined in the same manifest (or its includes).
Invalid formats MUST raise a `FleetConfigError`.

#### Scenario: Default branch when omitted

- **GIVEN** a vessel entry provides `name` and `remote`
- **AND** omits `branch`
- **WHEN** Fleet loads the configuration
- **THEN** the vessel uses the branch `main`

#### Scenario: Reject invalid entries

- **GIVEN** a vessel entry is missing `name` or `remote`
- **WHEN** Fleet loads the configuration
- **THEN** the CLI rejects the manifest with a validation error describing
  the missing fields

#### Scenario: Default target when omitted

- **GIVEN** a manifest at `/work/.fleet.yml` defines a vessel with
  `name: ocean-app`
- **AND** omits `target`
- **WHEN** Fleet loads the configuration
- **THEN** the vessel target resolves to `/work/ocean-app`

#### Scenario: Resolve relative target paths

- **GIVEN** a manifest defines a vessel with `target: repos/ocean-app`
- **WHEN** Fleet loads the configuration from `/work/fleet.yml`
- **THEN** the vessel target resolves to `/work/repos/ocean-app`

#### Scenario: Parse coupled pairs in crew block

- **GIVEN** a manifest with `crew: { coupled: [[core, dogwatch]] }`
- **WHEN** Fleet loads the configuration
- **THEN** the coupled pairs are available on the resolved crew object

#### Scenario: Parse coupled groups in crew block

- **GIVEN** a manifest with `crew: { coupled: [[core, dogwatch, lanyard]] }`
- **WHEN** Fleet loads the configuration
- **THEN** the group is expanded to pairs `[[core, dogwatch], [core, lanyard], [dogwatch, lanyard]]` on the resolved crew object
