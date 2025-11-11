## MODIFIED Requirements
### Requirement: Status Command
Fleet MUST summarize each boat on a single line containing the boat name, branch, and condensed git status. The command MUST support an `-a|--all` flag to show every boat even when they are already clean and in sync.

#### Scenario: `--all` flag shows every boat
- **GIVEN** a fleet with actionable and clean boats
- **WHEN** the user runs `fleet status -a` or `fleet status --all`
- **THEN** Fleet prints a status line for every configured boat regardless of cleanliness or sync state
