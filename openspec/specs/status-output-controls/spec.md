# status-output-controls Specification

## Purpose
TBD - created by archiving change enhance-status-visibility. Update Purpose after archive.
## Requirements
### Requirement: Status Command
Fleet MUST summarize each vessel on a single line containing the vessel name, branch, and condensed git status. The command MUST support an `-a|--all` flag to show every vessel even when they are already clean and in sync.

#### Scenario: `--all` flag shows every vessel
- **GIVEN** a fleet with actionable and clean vessels
- **WHEN** the user runs `fleet status -a` or `fleet status --all`
- **THEN** Fleet prints a status line for every configured vessel regardless of cleanliness or sync state

