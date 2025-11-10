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
The `fleet status` command MUST summarize each boat on a single line containing the boat name, the checked-out branch, and the condensed git status (clean/dirty with counts of staged and unstaged changes) by inspecting the boat’s `target` directory. Repositories that are missing at their target MUST be flagged distinctly.

#### Scenario: Report clean repository
- **GIVEN** `/repos/ocean-app` is on branch `main` with no local changes
- **WHEN** `fleet status` runs
- **THEN** the output line for `ocean-app` notes `main` and indicates the boat is clean

- **GIVEN** `/repos/ocean-app` has unstaged changes on branch `feature/x`
- **WHEN** `fleet status` runs
- **THEN** the output line includes `feature/x` and indicates there are unstaged changes

- **GIVEN** a boat `ocean-app` is listed in the manifest but `/repos/ocean-app` does not exist
- **WHEN** `fleet status` runs
- **THEN** the output line flags the boat as missing or unchecked out

### Requirement: Update Command
The `fleet update` command MUST iterate over each checked-out boat at its `target` directory, ensure the working tree is clean, and rebase the configured branch onto its remote counterpart. Boats with local changes MUST be skipped and surfaced with a warning in the summary. Missing boats MUST be reported without attempting to clone. When the rebase cannot proceed cleanly, Fleet MUST abort the rebase and instruct the user to resolve conflicts.

- **GIVEN** `/repos/ocean-app` is on branch `main` with no local changes
- **WHEN** `fleet update` runs
- **THEN** Fleet fetches from `origin` and rebases `main` onto `origin/main`

- **GIVEN** `/repos/ocean-app` has unstaged changes
- **WHEN** `fleet update` runs
- **THEN** Fleet skips rebasing that boat and prints a warning that local changes must be resolved first

- **GIVEN** a boat `ocean-app` is listed but `/repos/ocean-app` is not cloned
- **WHEN** `fleet update` runs
- **THEN** Fleet notes that the boat is missing and continues processing remaining boats without error

#### Scenario: Abort on rebase conflicts
- **GIVEN** `/repos/ocean-app` encounters conflicts while rebasing onto `origin/main`
- **WHEN** `fleet update` runs
- **THEN** Fleet aborts the rebase and informs the user to resolve conflicts manually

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

