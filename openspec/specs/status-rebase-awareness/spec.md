# status-rebase-awareness Specification

## Purpose
TBD - created by archiving change enhance-status-visibility. Update Purpose after archive.
## Requirements
### Requirement: Status Command
Fleet MUST summarize each vessel on a single line containing the vessel name, the checked-out branch, and condensed git status. When requested, it MUST highlight vessels whose current branch is not rebased on `origin/main`.

#### Scenario: Rebase indicator opt-in
- **GIVEN** the user runs `fleet status --show-rebase`
- **WHEN** Fleet inspects a vessel that has a local branch whose HEAD is not a descendant of `origin/main` (per `git merge-base --is-ancestor origin/main HEAD`)
- **THEN** the status line includes an explicit `needs rebase` note (or similar) styled with the same yellow attention color used for other warnings
- **AND** vessels whose HEAD already contains `origin/main` produce no rebase note

#### Scenario: Graceful handling when origin/main is missing
- **GIVEN** a repo without a fetched `origin/main`
- **WHEN** `fleet status --show-rebase` runs
- **THEN** Fleet reports that the rebase baseline is unknown for that vessel (red/error state) but still prints the rest of the status line

