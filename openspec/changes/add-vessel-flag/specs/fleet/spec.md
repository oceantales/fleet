## ADDED Requirements

### Requirement: Vessel Flag Command

Fleet SHALL provide `fleet vessel [<name>] flag <remote-url> [--push]` to assign a remote origin to a vessel. The command MUST:

1. Resolve the target vessel by name or auto-detect from cwd (consistent with `fleet vessel backlog` behavior).
2. Verify the vessel's target directory exists and is a git repository.
3. Set the git remote origin in the vessel's repository: `git remote add origin <url>` if no origin exists, or `git remote set-url origin <url>` if origin already exists.
4. Update the vessel's `remote:` field in the fleet manifest to the new URL.
5. When `--push` is provided, run `git push -u origin <current-branch>` after setting the remote.

#### Scenario: Flag vessel by name

- **GIVEN** a fleet with vessel `agents` at target `/work/agents` with `remote: local` in the manifest
- **AND** the vessel is a git repository with no origin remote
- **WHEN** `fleet vessel agents flag git@github.com:org/agents.git` runs
- **THEN** git remote origin is set to `git@github.com:org/agents.git`
- **AND** the manifest's `remote:` for vessel `agents` is updated to `git@github.com:org/agents.git`

#### Scenario: Flag vessel auto-detected from cwd

- **GIVEN** the user's cwd is inside vessel `agents` at `/work/agents/skills/`
- **WHEN** `fleet vessel flag git@github.com:org/agents.git` runs
- **THEN** the vessel `agents` is detected from cwd and flagged

#### Scenario: Flag with --push

- **GIVEN** vessel `agents` has been flagged with a remote
- **AND** the vessel has unpushed commits on branch `main`
- **WHEN** `fleet vessel agents flag git@github.com:org/agents.git --push` runs
- **THEN** the remote is set, manifest is updated, and `git push -u origin main` is executed

#### Scenario: Update existing origin remote

- **GIVEN** vessel `agents` already has `origin` set to `git@old-host:org/agents.git`
- **WHEN** `fleet vessel agents flag git@github.com:org/agents.git` runs
- **THEN** the git remote origin is updated via `set-url` (not erroring on "already exists")
- **AND** the manifest is updated

#### Scenario: Warn on non-placeholder remote override

- **GIVEN** vessel `api` has `remote: git@github.com:org/api.git` in the manifest (not `local`)
- **WHEN** `fleet vessel api flag git@github.com:other-org/api.git` runs
- **THEN** Fleet emits a warning that the existing remote is being overridden
- **AND** the remote is updated in both git and the manifest

### Requirement: Vessel Flag Validation

The flag command MUST validate preconditions before making changes:

- The vessel's target directory MUST exist on disk.
- The target directory MUST be a git repository (contains `.git`).
- The provided remote URL MUST be a non-empty string.

If any validation fails, the command MUST print an error and exit without modifying git or the manifest.

#### Scenario: Error on missing vessel target

- **GIVEN** vessel `agents` has target `/work/agents` which does not exist
- **WHEN** `fleet vessel agents flag git@github.com:org/agents.git` runs
- **THEN** Fleet prints an error about the missing target directory and exits

#### Scenario: Error on non-git directory

- **GIVEN** vessel `docs` target exists but is not a git repository
- **WHEN** `fleet vessel docs flag git@github.com:org/docs.git` runs
- **THEN** Fleet prints an error about the directory not being a git repo and exits

#### Scenario: Error on empty remote URL

- **GIVEN** the user runs `fleet vessel agents flag` without a URL
- **WHEN** the command parses arguments
- **THEN** Fleet prints usage help and exits

### Requirement: Manifest Remote Update

The flag command MUST update the `remote:` field of the matching vessel entry in the fleet manifest. The manifest MUST remain valid YAML after modification. Only the `remote:` value for the target vessel is changed; all other content (including comments, other vessels, crew config) MUST be preserved.

#### Scenario: Update remote in manifest

- **GIVEN** the manifest contains vessel `agents` with `remote: local`
- **WHEN** `fleet vessel agents flag git@github.com:org/agents.git` runs
- **THEN** the manifest's `agents` vessel entry has `remote: git@github.com:org/agents.git`
- **AND** all other manifest content is unchanged

#### Scenario: Manifest with crew config preserved

- **GIVEN** the manifest has crew config, includes, and multiple vessels
- **WHEN** a vessel's remote is flagged
- **THEN** only the target vessel's `remote:` value changes; crew config, includes, and other vessels are unmodified

### Requirement: Push Integration

When `--push` is provided, the flag command MUST run `git push -u origin <current-branch>` in the vessel's target directory after successfully setting the remote. Push failures MUST be reported with the git error output but MUST NOT roll back the remote or manifest changes (the remote assignment is still valid even if the first push fails).

#### Scenario: Push succeeds

- **GIVEN** vessel `agents` is flagged with a remote and has commits on branch `main`
- **WHEN** `fleet vessel agents flag <url> --push` runs
- **THEN** the push succeeds and Fleet reports the push result

#### Scenario: Push fails

- **GIVEN** vessel `agents` is flagged with a remote URL that doesn't accept pushes
- **WHEN** `fleet vessel agents flag <url> --push` runs
- **THEN** the remote is set, the manifest is updated, but the push failure is reported
- **AND** Fleet exits with a non-zero code

## MODIFIED Requirements

### Requirement: Vessel Command Namespace

The `fleet vessel` command namespace MUST support `backlog` and `flag` subcommands. The vessel name argument is optional for both; when omitted, the vessel is auto-detected from the current working directory.

#### Scenario: Vessel flag subcommand recognized

- **GIVEN** the user runs `fleet vessel agents flag <url>`
- **WHEN** the CLI parses the command
- **THEN** the `flag` subcommand is dispatched with vessel name `agents` and the URL argument

#### Scenario: Vessel auto-detection for flag

- **GIVEN** the user's cwd is inside a vessel's target directory
- **WHEN** `fleet vessel flag <url>` runs
- **THEN** the vessel is auto-detected and flagged

### Requirement: CLI Help

The `fleet vessel` help MUST list both `backlog` and `flag` subcommands. `fleet vessel flag --help` MUST print usage for the flag command.

#### Scenario: Vessel help lists flag

- **GIVEN** the user runs `fleet help vessel`
- **WHEN** the help is displayed
- **THEN** both `backlog` and `flag` subcommands are listed with descriptions
