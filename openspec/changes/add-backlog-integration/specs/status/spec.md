## ADDED Requirements
### Requirement: Backlog Summaries
The `fleet status` command MUST integrate backlog summaries sourced from the `backlog` CLI.

- Flags: add `--backlog` to force backlog rendering and `--no-backlog` to suppress it. When both are absent, Fleet SHALL read `FLEET_STATUS_BACKLOG`, treating the string `true` (case-insensitive) as enabled and defaulting to disabled when the variable is unset or any other value.
- When backlog rendering is enabled, Fleet MUST run `backlog tasks list --plain` inside each vessel with a working tree on disk and print the command’s raw output (or `No tasks found.`) indented beneath that vessel’s status line.
- Regardless of whether backlog rendering is enabled, Fleet MUST compute totals of `To Do` and `In Progress` tasks per vessel and append any non-zero counts to the vessel summary line (e.g., `, 2 To Do, 1 In Progress`). Counts of zero MUST be omitted entirely.
- Totals SHALL interpret backlog output statuses literally (case-sensitive match on `To Do` or `In Progress`) and ignore other states.
- Failures to execute backlog SHALL mark the affected vessel with a single warning line but MUST NOT abort `fleet status` as long as git inspection succeeds.

#### Scenario: Env default enables backlog rendering
- **GIVEN** `FLEET_STATUS_BACKLOG=true` and vessels `app` and `docs` each have backlog tasks
- **WHEN** the user runs `fleet status`
- **THEN** the output prints each vessel line followed by the stdout from `backlog tasks list --plain` for that vessel

#### Scenario: Flag suppresses backlog but retains counts
- **GIVEN** `FLEET_STATUS_BACKLOG=true`
- **AND** vessel `app` has two `To Do` tasks and one `In Progress` task
- **WHEN** the user runs `fleet status --no-backlog`
- **THEN** no backlog block is printed under `app`, yet the vessel line ends with `, 2 To Do, 1 In Progress`

#### Scenario: Backlog disabled by default until explicitly requested
- **GIVEN** no `FLEET_STATUS_BACKLOG` variable is set
- **WHEN** the user runs `fleet status`
- **THEN** backlog sections are omitted until the user passes `--backlog`

#### Scenario: Warn when backlog command fails
- **GIVEN** vessel `web` lacks the `backlog` binary or its invocation exits non-zero
- **WHEN** the user runs `fleet status --backlog`
- **THEN** Fleet prints a warning under the `web` entry explaining backlog failed and continues processing remaining vessels
