# config-discovery-upwards Specification

## Purpose
TBD - created by archiving change discover-parent-manifest. Update Purpose after archive.
## Requirements
### Requirement: Fleet Configuration Discovery
The CLI MUST resolve the active fleet configuration by searching for `.fleet.yml` starting at the current working directory and walking up through parent directories until it finds one. If none of those directories contain `.fleet.yml`, it MUST load `$HOME/.config/fleet/fleet.yml` when present. The command MUST exit with a descriptive error when neither search yields a configuration.

#### Scenario: Walk up to nearest ancestor manifest
- **GIVEN** `.fleet.yml` exists in `/work/project/.fleet.yml`
- **AND** the user runs `fleet status` from `/work/project/apps/api`
- **WHEN** Fleet searches for configuration
- **THEN** it discovers `/work/project/.fleet.yml` (the closest ancestor) and loads it

#### Scenario: Prefer current directory manifest when present
- **GIVEN** `/work/project/.fleet.yml` exists
- **AND** `/work/project/apps/api/.fleet.yml` also exists
- **WHEN** `fleet status` runs from `/work/project/apps/api`
- **THEN** Fleet loads the manifest in the current directory rather than the ancestor

#### Scenario: Still fall back to home config when no ancestor manifest exists
- **GIVEN** no `.fleet.yml` exists between the working directory and filesystem root
- **AND** `$HOME/.config/fleet/fleet.yml` exists
- **WHEN** a Fleet command runs
- **THEN** the CLI loads configuration from the home config path

