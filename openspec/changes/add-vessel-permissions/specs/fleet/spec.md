# Fleet (Delta)

## MODIFIED Requirements

### Requirement: Fleet Manifest Schema

The Fleet manifest MUST define vessels (the Fleet term for individual git
repositories) under a top-level `vessels` array. Each vessel MUST provide a
unique `name`, a `remote` git URL, and a `target` directory where the
repository will live on disk. Vessels MAY provide `description` text and MAY
specify a `branch` name, which defaults to `main` when omitted.

The manifest MAY declare a `crew` block at the fleet level. The `crew` block
MAY contain a `coupled` field: an array of 2-element arrays, where each inner
array names two vessels that form a bidirectional write-access pair. Each name
MUST reference a vessel defined in the same manifest (or its includes).
Invalid formats MUST raise a `FleetConfigError`.

#### Scenario: Default branch when omitted

- **GIVEN** a vessel entry provides `name` and `remote`
- **AND** omits `branch`
- **WHEN** Fleet loads the configuration
- **THEN** the vessel uses the branch `main`

#### Scenario: Reject invalid entries

- **GIVEN** a vessel entry is missing `name`, `remote`, or `target`
- **WHEN** Fleet loads the configuration
- **THEN** the CLI rejects the manifest with a validation error describing
  the missing fields

#### Scenario: Resolve relative target paths

- **GIVEN** a manifest defines a vessel with `target: repos/ocean-app`
- **WHEN** Fleet loads the configuration from `/work/fleet.yml`
- **THEN** the vessel target resolves to `/work/repos/ocean-app`

#### Scenario: Parse coupled field in crew block

- **GIVEN** a manifest with `crew: { coupled: [[core, dogwatch]] }`
- **WHEN** Fleet loads the configuration
- **THEN** the coupled pairs are available on the resolved crew object
