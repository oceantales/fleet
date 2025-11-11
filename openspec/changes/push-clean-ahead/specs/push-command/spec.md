## ADDED Requirements
### Requirement: Push Command
Fleet MUST provide a `fleet push` command that inspects each configured boat and pushes the boat’s configured branch to `origin` only when the working tree is clean and the local branch tip is ahead of its remote counterpart.

#### Scenario: Push clean boats that are ahead
- **GIVEN** a boat exists locally on branch `feature/x`
- **AND** `git status` reports a clean working tree
- **AND** the local `feature/x` is ahead of `origin/feature/x`
- **WHEN** `fleet push` runs
- **THEN** Fleet executes `git push origin feature/x`
- **AND** reports success for that boat

#### Scenario: Skip dirty boats but fetch new refs
- **GIVEN** a boat has local modifications
- **WHEN** `fleet push` runs
- **THEN** Fleet fetches from `origin` to refresh remote refs
- **AND** it skips pushing that boat, explaining that local changes must be resolved first

#### Scenario: Skip boats already in sync or missing
- **GIVEN** a boat’s local branch matches `origin/<branch>`
- **WHEN** `fleet push` runs
- **THEN** Fleet reports that the boat is already in sync and does not push
- **AND** if a boat directory is missing entirely, Fleet reports it as missing without attempting to fetch or push
