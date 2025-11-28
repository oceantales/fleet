## MODIFIED Requirements
### Requirement: Acquire Command
The `fleet acquire` command SHALL add a vessel to the nearest Fleet manifest or, when invoked with `--fleet <path>`, SHALL include another Fleet manifest as a sub-fleet entry.

#### Scenario: Include a sub-fleet by path
- **GIVEN** a `.fleet.yml` exists at `/work/platform/.fleet.yml`
- **WHEN** the user runs `fleet acquire --fleet /work/platform`
- **THEN** Fleet appends `/work/platform/.fleet.yml` to the nearest manifest's `includes` array (resolving the path relative to that manifest when not absolute)
- **AND** writes nothing to `vessels`

#### Scenario: Include a named sub-fleet
- **GIVEN** a `.fleet.yml` exists at `/work/platform/.fleet.yml`
- **WHEN** the user runs `fleet acquire --fleet /work/platform --name platform`
- **THEN** Fleet appends an include entry with `path: /work/platform/.fleet.yml` and `name: platform` to the nearest manifest

#### Scenario: Auto-detect manifest arguments
- **GIVEN** a `.fleet.yml` file path is passed directly to `fleet acquire`
- **WHEN** the user runs `fleet acquire /work/platform/.fleet.yml --name platform`
- **THEN** Fleet treats the argument as `--fleet /work/platform/.fleet.yml` and includes the sub-fleet with that name

#### Scenario: Reject duplicate include
- **GIVEN** the nearest manifest already includes `/work/platform/.fleet.yml`
- **WHEN** the user runs `fleet acquire --fleet /work/platform/.fleet.yml`
- **THEN** Fleet aborts with a clear error that the sub-fleet is already included

#### Scenario: Error when sub-fleet missing
- **GIVEN** no `.fleet.yml` exists at or inside `/work/missing`
- **WHEN** the user runs `fleet acquire --fleet /work/missing`
- **THEN** Fleet exits with an error explaining the sub-fleet manifest could not be found

#### Scenario: Preserve vessel acquisition
- **GIVEN** the user runs `fleet acquire git@github.com:org/api.git`
- **WHEN** the command executes successfully without `--fleet`
- **THEN** behavior matches the existing vessel acquisition scenarios (derive name, add to `vessels`, enforce duplicate rules)
