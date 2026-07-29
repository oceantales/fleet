## MODIFIED Requirements

### Requirement: Status Command
Fleet MUST summarize each visible vessel on a single line containing the vessel name, branch, and condensed git status. The command MUST support an `-a|--all` flag to show every visible vessel even when already clean and in sync. Vessels configured with `shadow: true` MUST remain excluded under `--all` unless `--with-shadow` is also supplied or the shadow vessel is explicitly named as the positional target.

#### Scenario: `--all` flag shows every ordinary vessel
- **GIVEN** a fleet with actionable and clean ordinary vessels plus a shadow vessel
- **WHEN** the user runs `fleet status -a` or `fleet status --all`
- **THEN** Fleet prints a status line for every ordinary vessel regardless of cleanliness or sync state and does not print the shadow vessel

#### Scenario: `--all` with `--with-shadow` shows every configured vessel
- **GIVEN** a fleet with ordinary and shadow vessels
- **WHEN** the user runs `fleet status --all --with-shadow`
- **THEN** Fleet prints a status line for every configured vessel regardless of cleanliness, sync state, or shadow classification
