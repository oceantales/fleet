## ADDED Requirements
### Requirement: Vessel Command Backlog Bridge
Fleet SHALL provide `fleet vessel [vessel] backlog ...` to run the upstream `backlog` CLI inside a vessel’s working directory without manually `cd`‑ing. The command MUST:
- Resolve the vessel via explicit argument or by auto-detecting the current working directory when it belongs to a known vessel target.
- Spawn the `backlog` binary bundled from the `backlog.md` package with every argument that follows the literal `backlog` token.
- Execute the subprocess from the vessel’s `target` path, streaming stdout/stderr through Fleet and propagating the exit code.
- Exit with an error when the vessel cannot be resolved or the working tree is missing on disk.

#### Scenario: Run backlog inside explicit vessel
- **GIVEN** a manifest defines vessel `api` with `target: /work/api`
- **AND** `/work/api` exists with backlog configuration
- **WHEN** the user runs `fleet vessel api backlog tasks list --plain`
- **THEN** Fleet executes `backlog tasks list --plain` with CWD `/work/api`, streams the output, and exits with the same status code as the backlog process

#### Scenario: Auto-detect vessel from current directory
- **GIVEN** the user’s shell is inside `/work/web`, the target of vessel `web`
- **WHEN** the user runs `fleet vessel backlog tasks list --plain -s To Do`
- **THEN** Fleet resolves `web` automatically, runs the backlog command from `/work/web`, and prints the backlog output

#### Scenario: Error when vessel missing on disk
- **GIVEN** vessel `docs` is defined but its target directory does not exist
- **WHEN** the user runs `fleet vessel docs backlog tasks list`
- **THEN** Fleet reports that the vessel directory is missing and exits non-zero without invoking backlog
