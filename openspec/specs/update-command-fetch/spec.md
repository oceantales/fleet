# update-command-fetch Specification

## Purpose
TBD - created by archiving change ensure-update-fetches-all. Update Purpose after archive.
## Requirements
### Requirement: Update Command
The `fleet update` command MUST fetch remote references for every vessel present on disk before evaluating cleanliness so that later steps (including rebase eligibility or status reporting) operate on fresh refs.

#### Scenario: Fetch runs even for dirty vessels
- **GIVEN** a vessel exists locally but has unstaged changes
- **WHEN** `fleet update` runs
- **THEN** Fleet executes `git fetch origin` for that vessel
- **AND** only after the fetch does it inspect the working tree, skipping the rebase due to local changes while retaining the fetched refs

#### Scenario: Missing vessels still skip fetch
- **GIVEN** a vessel target directory is absent
- **WHEN** `fleet update` runs
- **THEN** Fleet reports the vessel as missing and does not attempt to fetch or rebase

