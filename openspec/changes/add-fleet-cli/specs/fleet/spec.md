## ADDED Requirements
### Requirement: Fleet CLI Distribution
Fleet MUST be published as an installable npm package named `@oceantales/fleet` that exposes a `fleet` executable when installed globally via `npm i -g`. The package MUST declare the binary entry point and remain lightweight by keeping install-time dependencies minimal.

#### Scenario: Global installation provides fleet executable
- **GIVEN** a user runs `npm i -g @oceantales/fleet`
- **WHEN** the installation completes successfully
- **THEN** the `fleet` command is available on the PATH and executes the Fleet CLI

### Requirement: Fleet Configuration Discovery
The CLI MUST resolve the active fleet configuration by searching the current working directory for `.fleet.yml`; if absent, it MUST load the file at `$HOME/.config/fleet/fleet.yml` when it exists. The command MUST exit with a descriptive error when neither location provides a configuration.

#### Scenario: Use local .fleet.yml when present
- **GIVEN** the working directory contains `.fleet.yml`
- **WHEN** any Fleet command executes
- **THEN** the CLI loads configuration from that file only

#### Scenario: Fallback to home config
- **GIVEN** the working directory has no `.fleet.yml`
- **AND** `$HOME/.config/fleet/fleet.yml` exists
- **WHEN** a Fleet command executes
- **THEN** the CLI loads configuration from the home config path

#### Scenario: Error when no configuration found
- **GIVEN** neither the working directory nor `$HOME/.config/fleet/fleet.yml` exist
- **WHEN** a Fleet command executes
- **THEN** the CLI exits with a non-zero code and explains that no Fleet config could be located

### Requirement: Fleet Manifest Schema
The Fleet manifest MUST define boats (the Fleet term for individual git repositories) under a top-level `boats` array. Each boat MUST provide a unique `name` and a `remote` git URL. Boats MAY provide `description` text and MAY specify a `branch` name, which defaults to `main` when omitted.

#### Scenario: Default branch when omitted
- **GIVEN** a boat entry provides `name` and `remote`
- **AND** omits `branch`
- **WHEN** Fleet loads the configuration
- **THEN** the boat uses the branch `main`

#### Scenario: Reject invalid entries
- **GIVEN** a boat entry is missing `name` or `remote`
- **WHEN** Fleet loads the configuration
- **THEN** the CLI rejects the manifest with a validation error describing the missing fields

### Requirement: Fleet Manifest Includes
A manifest MAY declare other manifests under a top-level `includes` array. Each include MUST be a path to another YAML file. Paths MUST resolve relative to the including file unless they are absolute. Included manifests MUST be merged depth-first so that boats defined in later files extend the fleet. Name collisions MUST be rejected with a helpful error. Includes SHOULD support layering context-specific fleets (for example, a personal manifest that includes a work manifest shared by a team).

#### Scenario: Merge included manifests
- **GIVEN** `~/.config/fleet/fleet.yml` includes `~/work/team/fleet.yml`
- **AND** both files define distinct boat names
- **WHEN** Fleet loads the configuration
- **THEN** the resulting fleet contains boats from both files

#### Scenario: Detect duplicate boat names
- **GIVEN** a manifest includes another manifest where both define a boat with the same `name`
- **WHEN** Fleet loads the configuration
- **THEN** Fleet raises an error indicating the duplicate name and the include that introduced it

### Requirement: Checkout Command
The `fleet checkout` command MUST clone every configured boat whose repository directory does not yet exist beneath the target workspace. The default workspace MUST be the current working directory, and the directory name MUST match the boat `name`. Existing clones MUST be left untouched.

#### Scenario: Clone missing boats
- **GIVEN** a boat named `ocean-app` with remote `git@github.com:oceantales/ocean-app.git`
- **AND** no folder `./ocean-app` exists
- **WHEN** `fleet checkout` runs
- **THEN** Fleet executes `git clone git@github.com:oceantales/ocean-app.git ocean-app`

#### Scenario: Skip existing boats
- **GIVEN** a boat named `ocean-app` already cloned at `./ocean-app`
- **WHEN** `fleet checkout` runs
- **THEN** Fleet skips cloning and notes that the boat already exists

### Requirement: Status Command
The `fleet status` command MUST summarize each boat on a single line containing the boat name, the checked-out branch, and the condensed git status (clean/dirty with counts of staged and unstaged changes). Repositories that are missing MUST be flagged distinctly.

#### Scenario: Report clean repository
- **GIVEN** `./ocean-app` is on branch `main` with no local changes
- **WHEN** `fleet status` runs
- **THEN** the output line for `ocean-app` notes `main` and indicates the boat is clean

#### Scenario: Highlight dirty repository
- **GIVEN** `./ocean-app` has unstaged changes on branch `feature/x`
- **WHEN** `fleet status` runs
- **THEN** the output line includes `feature/x` and indicates there are unstaged changes

#### Scenario: Identify missing repository
- **GIVEN** a boat `ocean-app` is listed in the manifest but `./ocean-app` does not exist
- **WHEN** `fleet status` runs
- **THEN** the output line flags the boat as missing or unchecked out

### Requirement: Update Command
The `fleet update` command MUST iterate over each checked-out boat, ensure the working tree is clean, and rebase the configured branch onto its remote counterpart. Boats with local changes MUST be skipped and surfaced with a warning in the summary. Missing boats MUST be reported without attempting to clone.

#### Scenario: Rebase clean repository
- **GIVEN** `./ocean-app` is on branch `main` with no local changes
- **WHEN** `fleet update` runs
- **THEN** Fleet fetches from `origin` and rebases `main` onto `origin/main`

#### Scenario: Warn when local changes detected
- **GIVEN** `./ocean-app` has unstaged changes
- **WHEN** `fleet update` runs
- **THEN** Fleet skips rebasing that boat and prints a warning that local changes must be resolved first

#### Scenario: Report missing repository
- **GIVEN** a boat `ocean-app` is listed but not cloned
- **WHEN** `fleet update` runs
- **THEN** Fleet notes that the boat is missing and continues processing remaining boats without error
