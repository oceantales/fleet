## MODIFIED Requirements
### Requirement: Update Command
The `fleet update` command MUST fetch remote references for every boat present on disk before evaluating cleanliness so that later steps (including rebase eligibility or status reporting) operate on fresh refs.

#### Scenario: Fetch runs even for dirty boats
- **GIVEN** a boat exists locally but has unstaged changes
- **WHEN** `fleet update` runs
- **THEN** Fleet executes `git fetch origin` for that boat
- **AND** only after the fetch does it inspect the working tree, skipping the rebase due to local changes while retaining the fetched refs

#### Scenario: Missing boats still skip fetch
- **GIVEN** a boat target directory is absent
- **WHEN** `fleet update` runs
- **THEN** Fleet reports the boat as missing and does not attempt to fetch or rebase
