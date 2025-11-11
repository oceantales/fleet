# fleet Specification

## Purpose
TBD - created by archiving change add-fleet-cli. Update Purpose after archive.
## Requirements
### Requirement: Fleet CLI Distribution
Fleet MUST be published as an installable npm package named `@oceantales/fleet` that exposes a `fleet` executable when installed globally via `npm i -g`. The package MUST declare the binary entry point and remain lightweight by keeping install-time dependencies minimal.

#### Scenario: Global installation provides fleet executable
- **GIVEN** a user runs `npm i -g @oceantales/fleet`
- **WHEN** the installation completes successfully
- **THEN** the `fleet` command is available on the PATH and executes the Fleet CLI

### Requirement: Fleet Configuration Discovery
The CLI MUST resolve the active fleet configuration by searching for `.fleet.yml` starting at the current working directory and walking up through parent directories until it finds one. If none are found, it MUST load the file at `$HOME/.config/fleet/fleet.yml` when it exists, otherwise exit with a descriptive error.

#### Scenario: Walk up to ancestor manifest
- **GIVEN** `.fleet.yml` exists in `/work/project/.fleet.yml`
- **AND** the user runs `fleet` from `/work/project/apps/api`
- **WHEN** Fleet searches for configuration
- **THEN** it discovers `/work/project/.fleet.yml` and loads it

#### Scenario: Prefer current directory manifest when present
- **GIVEN** `/work/project/.fleet.yml` exists
- **AND** `/work/project/apps/api/.fleet.yml` also exists
- **WHEN** Fleet runs from `/work/project/apps/api`
- **THEN** it loads the manifest in that directory rather than the ancestor

#### Scenario: Fallback to home config
- **GIVEN** no `.fleet.yml` exists between the working directory and filesystem root
- **AND** `$HOME/.config/fleet/fleet.yml` exists
- **WHEN** a Fleet command executes
- **THEN** the CLI loads configuration from the home config path

#### Scenario: Error when no configuration found
- **GIVEN** neither the directory walk nor the home config locate a manifest
- **WHEN** a Fleet command executes
- **THEN** the CLI exits with a non-zero code explaining how to create `.fleet.yml`

### Requirement: Fleet Manifest Schema
The Fleet manifest MUST define boats (the Fleet term for individual git repositories) under a top-level `boats` array. Each boat MUST provide a unique `name`, a `remote` git URL, and a `target` directory where the repository will live on disk. Boats MAY provide `description` text and MAY specify a `branch` name, which defaults to `main` when omitted.

#### Scenario: Default branch when omitted
- **GIVEN** a boat entry provides `name` and `remote`
- **AND** omits `branch`
- **WHEN** Fleet loads the configuration
- **THEN** the boat uses the branch `main`

#### Scenario: Reject invalid entries
- **GIVEN** a boat entry is missing `name`, `remote`, or `target`
- **WHEN** Fleet loads the configuration
- **THEN** the CLI rejects the manifest with a validation error describing the missing fields

#### Scenario: Resolve relative target paths
- **GIVEN** a manifest defines a boat with `target: repos/ocean-app`
- **WHEN** Fleet loads the configuration from `/work/fleet.yml`
- **THEN** the boat target resolves to `/work/repos/ocean-app`

### Requirement: Fleet Manifest Includes
A manifest MAY declare other manifests under a top-level `includes` array. Each include MUST be a path to another YAML file. Paths MUST resolve relative to the including file unless they are absolute. Included manifests MUST be merged depth-first so that boats defined in later files extend the fleet. Name collisions MUST be rejected with a helpful error. Includes SHOULD support layering context-specific fleets (for example, a personal manifest that includes a work manifest shared by a team). When a local `.fleet.yml` is present, Fleet MUST NOT automatically load the home manifest unless explicitly included.

#### Scenario: Merge included manifests
- **GIVEN** `~/.config/fleet/fleet.yml` includes `~/work/team/fleet.yml`
- **AND** both files define distinct boat names
- **WHEN** Fleet loads the configuration
- **THEN** the resulting fleet contains boats from both files

#### Scenario: Detect duplicate boat names
- **GIVEN** a manifest includes another manifest where both define a boat with the same `name`
- **WHEN** Fleet loads the configuration
- **THEN** Fleet raises an error indicating the duplicate name and the include that introduced it

#### Scenario: Local manifest does not inherit home manifest implicitly
- **GIVEN** the working directory contains `.fleet.yml`
- **AND** `$HOME/.config/fleet/fleet.yml` defines additional boats but is not listed in `includes`
- **WHEN** Fleet loads the configuration
- **THEN** only boats from the local manifest (and its explicit includes) are present

### Requirement: Checkout Command
The `fleet checkout` command MUST clone every configured boat whose repository directory does not yet exist at the boat’s `target` path. Clone operations MUST honor absolute targets and resolve relative targets against the manifest that defined the boat. Existing clones MUST be left untouched.

#### Scenario: Clone missing boats
- **GIVEN** a boat named `ocean-app` with remote `git@github.com:oceantales/ocean-app.git` and target `/repos/ocean-app`
- **AND** no folder `/repos/ocean-app` exists
- **WHEN** `fleet checkout` runs
- **THEN** Fleet executes `git clone git@github.com:oceantales/ocean-app.git /repos/ocean-app`

#### Scenario: Skip existing boats
- **GIVEN** a boat named `ocean-app` already cloned at its target path
- **WHEN** `fleet checkout` runs
- **THEN** Fleet skips cloning and notes that the boat already exists

### Requirement: Status Command
The `fleet status` command MUST summarize each boat on a single line with the boat name, branch, and condensed git status. By default it SHOULD show only actionable boats (missing, dirty, or out of sync with their remote) and offer formatting/filtering controls that surface more detail when requested.

#### Scenario: Default output filters to actionable boats
- **GIVEN** some boats are clean and in sync while others are dirty or diverged
- **WHEN** `fleet status` runs without flags
- **THEN** only missing, dirty, or out-of-sync boats are printed

#### Scenario: `--all` flag shows every boat
- **GIVEN** a fleet with actionable and clean boats
- **WHEN** the user runs `fleet status -a`
- **THEN** every boat is printed regardless of cleanliness or sync state

#### Scenario: Status lines highlight formatting details
- **GIVEN** Fleet prints any status line
- **THEN** the boat name is bolded and state labels are color-coded (with `NO_COLOR`/non-TTY fallbacks)
- **AND** missing boats are clearly labeled even when filtered output would otherwise hide them

#### Scenario: Optional rebase indicator
- **GIVEN** the user runs `fleet status --show-rebase`
- **WHEN** a boat’s branch is not a descendant of `origin/main`
- **THEN** the status line notes that a rebase is needed; otherwise no note is shown

### Requirement: Update Command
The `fleet update` command MUST iterate over each checked-out boat at its `target` directory, fetch `origin` to refresh remote refs, ensure the working tree is clean, and rebase the configured branch onto its remote counterpart. Boats with local changes MUST be skipped and surfaced with a warning in the summary. Missing boats MUST be reported without attempting to clone. When the rebase cannot proceed cleanly, Fleet MUST abort the rebase and instruct the user to resolve conflicts.

- **GIVEN** `/repos/ocean-app` is on branch `main` with no local changes
- **WHEN** `fleet update` runs
- **THEN** Fleet fetches from `origin` and rebases `main` onto `origin/main`

- **GIVEN** `/repos/ocean-app` has unstaged changes
- **WHEN** `fleet update` runs
- **THEN** Fleet fetches from `origin`, then skips rebasing that boat and prints a warning that local changes must be resolved first

- **GIVEN** a boat `ocean-app` is listed but `/repos/ocean-app` is not cloned
- **WHEN** `fleet update` runs
- **THEN** Fleet notes that the boat is missing and continues processing remaining boats without error

#### Scenario: Abort on rebase conflicts
- **GIVEN** `/repos/ocean-app` encounters conflicts while rebasing onto `origin/main`
- **WHEN** `fleet update` runs
- **THEN** Fleet aborts the rebase and informs the user to resolve conflicts manually

### Requirement: Push Command
The `fleet push` command MUST inspect each boat, fetch `origin`, and push the boat’s configured branch only when the working tree is clean and the branch is ahead of its tracked remote.

#### Scenario: Push clean boats that are ahead
- **GIVEN** a boat’s branch has local commits that are ahead of `origin/<branch>`
- **WHEN** `fleet push` runs
- **THEN** Fleet executes `git push origin <branch>` for that boat and reports success

#### Scenario: Skip dirty or missing boats
- **GIVEN** a boat has local modifications or is missing entirely
- **WHEN** `fleet push` runs
- **THEN** Fleet fetches (if the repo exists) and skips pushing that boat with an explanatory warning, or reports the boat as missing

#### Scenario: Skip boats already in sync
- **GIVEN** a boat’s branch matches its remote counterpart
- **WHEN** `fleet push` runs
- **THEN** Fleet reports that the boat is already in sync and does not push

### Requirement: Init Command
The `fleet init` command MUST create a commented `.fleet.yml` manifest stub in the current working directory when no manifest exists. The stub MUST include guidance comments for `includes`, `boats`, `name`, `remote`, `target`, and optional fields. The command MUST refuse to overwrite an existing manifest and instead print a warning.

#### Scenario: Scaffold new manifest
- **GIVEN** the working directory has no `.fleet.yml`
- **WHEN** `fleet init` runs
- **THEN** Fleet writes `.fleet.yml` with a commented template that documents includes, boats, origin remote, target directory, and optional branch/description

#### Scenario: Do not overwrite existing manifest
- **GIVEN** the working directory already contains `.fleet.yml`
- **WHEN** `fleet init` runs
- **THEN** Fleet leaves the file untouched and prints a warning that initialization was skipped
