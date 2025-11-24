# push-command Specification

## Purpose
TBD - created by archiving change push-clean-ahead. Update Purpose after archive.
## Requirements
### Requirement: Push Command
Fleet MUST provide a `fleet push` command that inspects each configured vessel and pushes the vessel’s configured branch to `origin` only when the working tree is clean and the local branch tip is ahead of its remote counterpart.

#### Scenario: Push clean vessels that are ahead
- **GIVEN** a vessel exists locally on branch `feature/x`
- **AND** `git status` reports a clean working tree
- **AND** the local `feature/x` is ahead of `origin/feature/x`
- **WHEN** `fleet push` runs
- **THEN** Fleet executes `git push origin feature/x`
- **AND** reports success for that vessel

#### Scenario: Skip dirty vessels but fetch new refs
- **GIVEN** a vessel has local modifications
- **WHEN** `fleet push` runs
- **THEN** Fleet fetches from `origin` to refresh remote refs
- **AND** it skips pushing that vessel, explaining that local changes must be resolved first

#### Scenario: Skip vessels already in sync or missing
- **GIVEN** a vessel’s local branch matches `origin/<branch>`
- **WHEN** `fleet push` runs
- **THEN** Fleet reports that the vessel is already in sync and does not push
- **AND** if a vessel directory is missing entirely, Fleet reports it as missing without attempting to fetch or push

