## MODIFIED Requirements
### Requirement: Status Command
Fleet MUST summarize each boat on a single line containing the boat name, the checked-out branch, and condensed git status. When requested, it MUST highlight boats whose current branch is not rebased on `origin/main`.

#### Scenario: Rebase indicator opt-in
- **GIVEN** the user runs `fleet status --show-rebase`
- **WHEN** Fleet inspects a boat that has a local branch whose HEAD is not a descendant of `origin/main` (per `git merge-base --is-ancestor origin/main HEAD`)
- **THEN** the status line includes an explicit `needs rebase` note (or similar) styled with the same yellow attention color used for other warnings
- **AND** boats whose HEAD already contains `origin/main` produce no rebase note

#### Scenario: Graceful handling when origin/main is missing
- **GIVEN** a repo without a fetched `origin/main`
- **WHEN** `fleet status --show-rebase` runs
- **THEN** Fleet reports that the rebase baseline is unknown for that boat (red/error state) but still prints the rest of the status line
