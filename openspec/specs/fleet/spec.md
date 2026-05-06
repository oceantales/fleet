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
The Fleet manifest MUST define vessels (the Fleet term for individual git repositories) under a top-level `vessels` array. Each vessel MUST provide a unique `name` and a `remote` git URL. Each vessel MAY provide a `target` directory where the repository will live on disk; when omitted, Fleet MUST default the target to a folder named like the vessel in the directory containing the `.fleet.yml` that defined it. Vessels MAY provide `description` text and MAY specify a `branch` name, which defaults to `main` when omitted.

#### Scenario: Default branch when omitted
- **GIVEN** a vessel entry provides `name` and `remote`
- **AND** omits `branch`
- **WHEN** Fleet loads the configuration
- **THEN** the vessel uses the branch `main`

#### Scenario: Reject invalid entries
- **GIVEN** a vessel entry is missing `name` or `remote`
- **WHEN** Fleet loads the configuration
- **THEN** the CLI rejects the manifest with a validation error describing the missing fields

#### Scenario: Default target when omitted
- **GIVEN** a manifest at `/work/.fleet.yml` defines a vessel with `name: ocean-app`
- **AND** omits `target`
- **WHEN** Fleet loads the configuration
- **THEN** the vessel target resolves to `/work/ocean-app`

#### Scenario: Resolve relative target paths
- **GIVEN** a manifest defines a vessel with `target: repos/ocean-app`
- **WHEN** Fleet loads the configuration from `/work/fleet.yml`
- **THEN** the vessel target resolves to `/work/repos/ocean-app`

### Requirement: Fleet Manifest Includes
A manifest MAY declare other manifests under a top-level `includes` array. Each include MUST be a path to another YAML file. Paths MUST resolve relative to the including file unless they are absolute. Included manifests MUST be merged depth-first so that vessels defined in later files extend the fleet. Name collisions MUST be rejected with a helpful error. Includes SHOULD support layering context-specific fleets (for example, a personal manifest that includes a work manifest shared by a team). When a local `.fleet.yml` is present, Fleet MUST NOT automatically load the home manifest unless explicitly included.

#### Scenario: Merge included manifests
- **GIVEN** `~/.config/fleet/fleet.yml` includes `~/work/team/fleet.yml`
- **AND** both files define distinct vessel names
- **WHEN** Fleet loads the configuration
- **THEN** the resulting fleet contains vessels from both files

#### Scenario: Detect duplicate vessel names
- **GIVEN** a manifest includes another manifest where both define a vessel with the same `name`
- **WHEN** Fleet loads the configuration
- **THEN** Fleet raises an error indicating the duplicate name and the include that introduced it

#### Scenario: Local manifest does not inherit home manifest implicitly
- **GIVEN** the working directory contains `.fleet.yml`
- **AND** `$HOME/.config/fleet/fleet.yml` defines additional vessels but is not listed in `includes`
- **WHEN** Fleet loads the configuration
- **THEN** only vessels from the local manifest (and its explicit includes) are present

### Requirement: Checkout Command
The `fleet checkout` command MUST clone every configured vessel whose repository directory does not yet exist at the vessel’s `target` path. Clone operations MUST honor absolute targets and resolve relative targets against the manifest that defined the vessel. Existing clones MUST be left untouched.

#### Scenario: Clone missing vessels
- **GIVEN** a vessel named `ocean-app` with remote `git@github.com:oceantales/ocean-app.git` and target `/repos/ocean-app`
- **AND** no folder `/repos/ocean-app` exists
- **WHEN** `fleet checkout` runs
- **THEN** Fleet executes `git clone git@github.com:oceantales/ocean-app.git /repos/ocean-app`

#### Scenario: Skip existing vessels
- **GIVEN** a vessel named `ocean-app` already cloned at its target path
- **WHEN** `fleet checkout` runs
- **THEN** Fleet skips cloning and notes that the vessel already exists

### Requirement: Status Command
The `fleet status` command MUST summarize each vessel on a single line with the vessel name, branch, and condensed git status. By default it SHOULD show only actionable vessels (missing, dirty, or out of sync with their remote) and offer formatting/filtering controls that surface more detail when requested.

#### Scenario: Default output filters to actionable vessels
- **GIVEN** some vessels are clean and in sync while others are dirty or diverged
- **WHEN** `fleet status` runs without flags
- **THEN** only missing, dirty, or out-of-sync vessels are printed

#### Scenario: `--all` flag shows every vessel
- **GIVEN** a fleet with actionable and clean vessels
- **WHEN** the user runs `fleet status -a`
- **THEN** every vessel is printed regardless of cleanliness or sync state

#### Scenario: Status lines highlight formatting details
- **GIVEN** Fleet prints any status line
- **THEN** the vessel name is bolded and state labels are color-coded (with `NO_COLOR`/non-TTY fallbacks)
- **AND** missing vessels are clearly labeled even when filtered output would otherwise hide them

#### Scenario: Optional rebase indicator
- **GIVEN** the user runs `fleet status --show-rebase`
- **WHEN** a vessel’s branch is not a descendant of `origin/main`
- **THEN** the status line notes that a rebase is needed; otherwise no note is shown

### Requirement: Update Command
The `fleet update` command MUST iterate over each checked-out vessel at its `target` directory, fetch `origin` to refresh remote refs, ensure the working tree is clean, and rebase the configured branch onto its remote counterpart. Vessels with local changes MUST be skipped and surfaced with a warning in the summary. Missing vessels MUST be reported without attempting to clone. When the rebase cannot proceed cleanly, Fleet MUST abort the rebase and instruct the user to resolve conflicts.

- **GIVEN** `/repos/ocean-app` is on branch `main` with no local changes
- **WHEN** `fleet update` runs
- **THEN** Fleet fetches from `origin` and rebases `main` onto `origin/main`

- **GIVEN** `/repos/ocean-app` has unstaged changes
- **WHEN** `fleet update` runs
- **THEN** Fleet fetches from `origin`, then skips rebasing that vessel and prints a warning that local changes must be resolved first

- **GIVEN** a vessel `ocean-app` is listed but `/repos/ocean-app` is not cloned
- **WHEN** `fleet update` runs
- **THEN** Fleet notes that the vessel is missing and continues processing remaining vessels without error

#### Scenario: Abort on rebase conflicts
- **GIVEN** `/repos/ocean-app` encounters conflicts while rebasing onto `origin/main`
- **WHEN** `fleet update` runs
- **THEN** Fleet aborts the rebase and informs the user to resolve conflicts manually

### Requirement: Push Command
The `fleet push` command MUST inspect each vessel, fetch `origin`, and push the vessel’s configured branch only when the working tree is clean and the branch is ahead of its tracked remote.

#### Scenario: Push clean vessels that are ahead
- **GIVEN** a vessel’s branch has local commits that are ahead of `origin/<branch>`
- **WHEN** `fleet push` runs
- **THEN** Fleet executes `git push origin <branch>` for that vessel and reports success

#### Scenario: Skip dirty or missing vessels
- **GIVEN** a vessel has local modifications or is missing entirely
- **WHEN** `fleet push` runs
- **THEN** Fleet fetches (if the repo exists) and skips pushing that vessel with an explanatory warning, or reports the vessel as missing

#### Scenario: Skip vessels already in sync
- **GIVEN** a vessel’s branch matches its remote counterpart
- **WHEN** `fleet push` runs
- **THEN** Fleet reports that the vessel is already in sync and does not push

### Requirement: Init Command
The `fleet init` command MUST create a commented `.fleet.yml` manifest stub in the current working directory when no manifest exists. The stub MUST include guidance comments for `includes`, `vessels`, `name`, `remote`, `target`, and optional fields. The command MUST refuse to overwrite an existing manifest and instead print a warning.

#### Scenario: Scaffold new manifest
- **GIVEN** the working directory has no `.fleet.yml`
- **WHEN** `fleet init` runs
- **THEN** Fleet writes `.fleet.yml` with a commented template that documents includes, vessels, origin remote, target directory, and optional branch/description

#### Scenario: Do not overwrite existing manifest
- **GIVEN** the working directory already contains `.fleet.yml`
- **WHEN** `fleet init` runs
- **THEN** Fleet leaves the file untouched and prints a warning that initialization was skipped

### Requirement: Abandon Command
Fleet SHALL provide `fleet abandon <vessel>` to remove a vessel from the nearest manifest.

- Mode selection:
  - Default is **adrift**: remove the vessel entry from the manifest; leave the local directory intact.
  - `--adrift` flag enforces the default.
  - `--scuttle` flag removes the vessel entry and deletes the local target directory.
- Confirmation:
  - When `--scuttle` is used without `-y|--yes`, Fleet MUST prompt for confirmation before deletion.
  - When `-y|--yes` is provided, Fleet SHALL delete without prompting.
- Errors:
  - If the vessel name is not found, Fleet MUST exit with a clear error listing known vessels.
  - If deletion fails, Fleet MUST report the error but still remove the manifest entry.
- Output:
  - On success, print whether the vessel was set adrift or scuttled (and whether deletion was skipped due to confirmation denial).

#### Scenario: Set vessel adrift (manifest only)
- **GIVEN** a manifest containing vessel `api` and its working directory exists
- **WHEN** the user runs `fleet abandon api --adrift`
- **THEN** Fleet removes `api` from the manifest without deleting the working directory and prints a confirmation message

#### Scenario: Scuttle with confirmation
- **GIVEN** vessel `api` exists in the manifest and on disk
- **WHEN** the user runs `fleet abandon api --scuttle -y`
- **THEN** Fleet removes `api` from the manifest, deletes the working directory, and prints that the vessel was scuttled without prompting

### Requirement: Acquire Command
The `fleet acquire` command SHALL add a vessel to the nearest Fleet manifest or, when invoked with `--fleet <path>`, SHALL include another Fleet manifest as a sub-fleet entry.

#### Scenario: Include a sub-fleet by path
- **GIVEN** a `.fleet.yml` exists at `/work/platform/.fleet.yml`
- **WHEN** the user runs `fleet acquire --fleet /work/platform`
- **THEN** Fleet appends `/work/platform/.fleet.yml` to the nearest manifest's `includes` array (resolving the path relative to that manifest when not absolute)
- **AND** writes nothing to `vessels`

#### Scenario: Include a named sub-fleet
- **GIVEN** a `.fleet.yml` exists at `/work/platform/.fleet.yml`
- **WHEN** the user runs `fleet acquire --fleet /work/platform --name platform`
- **THEN** Fleet appends an include entry with `path: /work/platform/.fleet.yml` and `name: platform` to the nearest manifest

#### Scenario: Auto-detect manifest arguments
- **GIVEN** a `.fleet.yml` file path is passed directly to `fleet acquire`
- **WHEN** the user runs `fleet acquire /work/platform/.fleet.yml --name platform`
- **THEN** Fleet treats the argument as `--fleet /work/platform/.fleet.yml` and includes the sub-fleet with the provided name

#### Scenario: Reject duplicate include
- **GIVEN** the nearest manifest already includes `/work/platform/.fleet.yml`
- **WHEN** the user runs `fleet acquire --fleet /work/platform/.fleet.yml`
- **THEN** Fleet aborts with a clear error that the sub-fleet is already included

#### Scenario: Error when sub-fleet missing
- **GIVEN** no `.fleet.yml` exists at or inside `/work/missing`
- **WHEN** the user runs `fleet acquire --fleet /work/missing`
- **THEN** Fleet exits with an error explaining the sub-fleet manifest could not be found

#### Scenario: Preserve vessel acquisition
- **GIVEN** the user runs `fleet acquire git@github.com:org/api.git`
- **WHEN** the command executes successfully without `--fleet`
- **THEN** behavior matches the existing vessel acquisition scenarios (derive name, add to `vessels`, enforce duplicate rules)
