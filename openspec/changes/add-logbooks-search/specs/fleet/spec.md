## ADDED Requirements

### Requirement: Logbooks Search Command

Fleet SHALL provide `fleet logbooks search <pattern> [vessel|sub-fleet]` to search content across logbook directories defined in the crew configuration. The search MUST use `rg` (ripgrep) when available on the system PATH, falling back to `grep -r` when `rg` is not found. Results MUST include the vessel name, relative file path within the vessel, line number, and matching content.

When a scope argument is provided, the search MUST be limited to that vessel or sub-fleet using the same resolution logic as `fleet status` scoping. When no scope is given, the search spans all vessels.

#### Scenario: Search across all vessels

- **GIVEN** a fleet with logbooks configured as `[doc/research, doc/reviews]`
- **AND** vessel `api` has `doc/research/auth-patterns.md` containing "OAuth2 token rotation"
- **AND** vessel `web` has `doc/reviews/pr-42.md` containing "OAuth2 integration review"
- **WHEN** `fleet logbooks search "OAuth2"` runs
- **THEN** both matching lines are printed with their vessel name, file path, and line number

#### Scenario: Search scoped to single vessel

- **GIVEN** the same fleet as above
- **WHEN** `fleet logbooks search "OAuth2" api` runs
- **THEN** only matches from vessel `api` are printed

#### Scenario: Search with no matches

- **GIVEN** a fleet with logbooks configured
- **WHEN** `fleet logbooks search "nonexistent-term"` runs
- **THEN** Fleet prints a message indicating no matches were found and exits with code 0

#### Scenario: Skip missing vessels

- **GIVEN** vessel `api` is listed but not checked out
- **WHEN** `fleet logbooks search "pattern"` runs
- **THEN** Fleet notes that `api` is skipped (not checked out) and continues searching other vessels

#### Scenario: Skip missing logbook directories

- **GIVEN** vessel `web` is checked out but `doc/research/` does not exist
- **WHEN** `fleet logbooks search "pattern"` runs
- **THEN** Fleet silently skips the missing directory and searches other existing logbook dirs

#### Scenario: Fallback to grep when rg unavailable

- **GIVEN** `rg` is not on the system PATH
- **WHEN** `fleet logbooks search "pattern"` runs
- **THEN** Fleet uses `grep -rn` to perform the search with equivalent output formatting

### Requirement: Logbooks List Subcommand

Fleet SHALL provide `fleet logbooks [vessel|sub-fleet]` (without `search`) to list all resolved logbook directories across the fleet. Each entry MUST show the vessel name, the logbook path relative to the vessel root, and whether the directory exists on disk.

#### Scenario: List logbooks across fleet

- **GIVEN** fleet-level logbooks define `[doc/research, doc/reviews]`
- **AND** vessel `api` has `doc/research/` existing but `doc/reviews/` not yet created
- **WHEN** `fleet logbooks` runs
- **THEN** Fleet lists all logbook entries per vessel with existence indicators

#### Scenario: List logbooks for single vessel

- **GIVEN** vessel `api` has fleet logbooks plus vessel-level `[doc/worklogs]`
- **WHEN** `fleet logbooks api` runs
- **THEN** Fleet lists `doc/research`, `doc/reviews`, and `doc/worklogs` for vessel `api`

### Requirement: Status Crew Flag

`fleet status` SHALL accept a `--crew` flag. When provided, the status output MUST include crew distribution state for each vessel. The crew status MUST indicate:

- Whether crew is configured for the vessel (from fleet-level or vessel-level `crew` config).
- The distribution state: `mustered` (symlinks present and correct), `stale` (symlinks present but pointing to wrong source or missing expected links), or `not mustered` (no crew symlinks found).
- The number of configured logbook directories and how many exist on disk.
- The number of configured assistants for the vessel.

Crew status information MUST integrate with existing status formatting: bold vessel names, color-coded state labels, and `NO_COLOR`/non-TTY fallbacks.

#### Scenario: Status with crew flag shows distribution state

- **GIVEN** fleet has crew configured and vessel `api` has been mustered
- **WHEN** `fleet status --crew` runs
- **THEN** vessel `api`'s status line includes crew state `mustered`, assistant count, and logbook count

#### Scenario: Status with crew flag shows stale state

- **GIVEN** vessel `api` was mustered but crew sources have changed (broken or wrong symlinks)
- **WHEN** `fleet status --crew` runs
- **THEN** vessel `api`'s status line indicates crew state `stale`

#### Scenario: Status with crew flag shows not-mustered state

- **GIVEN** fleet has crew configured but vessel `api` has never been mustered
- **WHEN** `fleet status --crew` runs
- **THEN** vessel `api`'s status line indicates crew state `not mustered`

#### Scenario: Default status without crew flag unchanged

- **GIVEN** fleet has crew configured
- **WHEN** `fleet status` runs without `--crew`
- **THEN** output is identical to pre-crew behavior (no crew information shown)

## MODIFIED Requirements

### Requirement: Status Command

The `fleet status` command MUST summarize each vessel on a single line with the vessel name, branch, and condensed git status. By default it SHOULD show only actionable vessels (missing, dirty, or out of sync with their remote) and offer formatting/filtering controls that surface more detail when requested. When `--crew` is provided, each vessel line MUST additionally include crew distribution state, assistant count, and logbook information.

#### Scenario: Default output filters to actionable vessels
- **GIVEN** some vessels are clean and in sync while others are dirty or diverged
- **WHEN** `fleet status` runs without flags
- **THEN** only missing, dirty, or out-of-sync vessels are printed

#### Scenario: `--all` flag shows every vessel
- **GIVEN** a fleet with actionable and clean vessels
- **WHEN** the user runs `fleet status -a`
- **THEN** every vessel is printed regardless of cleanliness or sync state

#### Scenario: `--crew` flag adds crew information
- **GIVEN** a fleet with crew configured and vessels in various muster states
- **WHEN** the user runs `fleet status --crew`
- **THEN** each vessel line includes crew state (mustered/stale/not mustered), assistant count, and logbook count alongside git status
