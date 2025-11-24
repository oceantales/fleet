## MODIFIED Requirements
### Requirement: Status Command
Fleet MUST summarize each vessel on a single line containing the vessel name, the checked-out branch, and the condensed git status. The command MUST support opt-in formatting and filtering controls that prioritize vessels needing attention.

#### Scenario: Default output filters to actionable vessels
- **GIVEN** `fleet status` runs without `-v|--verbose`
- **WHEN** Fleet inspects each vessel
- **THEN** it only prints vessels that are missing, dirty (staged or unstaged changes), or whose local branch tip differs from its tracked `origin/<branch>` commit (ahead or behind)
- **AND** clean, in-sync vessels are omitted unless verbose output is requested

#### Scenario: Verbose flag shows every vessel
- **GIVEN** a fleet with both actionable and clean vessels
- **WHEN** the user executes `fleet status -v` or `fleet status --verbose`
- **THEN** Fleet prints a status line for every configured vessel regardless of cleanliness or sync state

#### Scenario: Status lines format repo names in bold with color-coded states
- **GIVEN** Fleet emits any status line
- **THEN** the vessel name is wrapped in ANSI bold escape sequences when stdout is a TTY
- **AND** Fleet uses green text for "clean", yellow for "dirty"/"needs attention", red for errors/missing vessels, and cyan for informational branch metadata, falling back to unstyled text when `NO_COLOR` is set or stdout is not a TTY
- **AND** the palette MUST avoid hard-coded background assumptions so text remains legible on light or dark terminals
