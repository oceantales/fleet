## ADDED Requirements

### Requirement: Muster Command

Fleet SHALL provide `fleet muster [vessel|sub-fleet]` to distribute crew files into vessel workspaces via symlinks. Muster reads the crew configuration from the loaded manifest, resolves fleet-level and vessel-level crew sources, and creates relative symlinks in each vessel's workspace. Muster MUST be idempotent: running it multiple times produces identical results.

When a vessel or sub-fleet name is provided, muster MUST scope to that target using the same resolution logic as `fleet status` scoping. When no scope is given, muster operates on all vessels.

#### Scenario: Muster all vessels

- **GIVEN** a fleet with crew configuration and three checked-out vessels
- **WHEN** `fleet muster` runs without scope
- **THEN** crew files are distributed to all three vessels

#### Scenario: Muster single vessel

- **GIVEN** a fleet with crew configuration and vessel `api`
- **WHEN** `fleet muster api` runs
- **THEN** crew files are distributed only to vessel `api`

#### Scenario: Muster sub-fleet

- **GIVEN** a fleet that includes sub-fleet `platform` containing vessels `api` and `web`
- **WHEN** `fleet muster platform` runs
- **THEN** crew files are distributed to vessels `api` and `web` only

#### Scenario: Skip missing vessels

- **GIVEN** a vessel `api` is listed but not yet checked out
- **WHEN** `fleet muster` runs
- **THEN** muster skips `api` with a note and continues with other vessels

### Requirement: Symlink Creation for Agent Files

Muster MUST create symlinks for agent files in the appropriate assistant directories within each vessel workspace. Agent files named `<name>.<assistant>.md` MUST be symlinked only to `.{assistant}/agents/<name>.md`. Agent files named `<name>.md` (no assistant suffix) MUST be symlinked to `agents/<name>.md` in every configured assistant's directory.

Symlinks MUST use relative paths from the target location to the source for portability. Muster MUST create assistant directories (`.claude/`, `.opencode/agents/`, etc.) as needed.

#### Scenario: Route assistant-suffixed agent

- **GIVEN** crew agents directory contains `reviewer.opencode.md`
- **AND** vessel `api` has assistants `[claude, opencode, codex, gemini]`
- **WHEN** `fleet muster api` runs
- **THEN** a symlink is created at `<api_target>/.opencode/agents/reviewer.md` pointing to the source
- **AND** no symlinks for `reviewer.md` are created in `.claude/`, `.codex/`, or `.gemini/`

#### Scenario: Route universal agent

- **GIVEN** crew agents directory contains `coder.md`
- **AND** vessel `api` has assistants `[claude, opencode]`
- **WHEN** `fleet muster api` runs
- **THEN** symlinks are created at `<api_target>/.claude/agents/coder.md` and `<api_target>/.opencode/agents/coder.md`

#### Scenario: Vessel-level agent overrides fleet-level

- **GIVEN** fleet-level crew has `agents/reviewer.md`
- **AND** vessel `api` crew has `apps/api/agents/reviewer.md`
- **WHEN** `fleet muster api` runs
- **THEN** the symlink points to the vessel-level source (vessel wins)

### Requirement: Symlink Creation for Commands and Skills

Muster MUST create symlinks for command files and skill directories in all configured assistant directories. Commands MUST be symlinked individually as files. Skills MUST be symlinked as directories (each skill is a subdirectory).

#### Scenario: Distribute commands to all assistants

- **GIVEN** crew commands directory contains `check-style.md`
- **AND** vessel `api` has assistants `[claude, opencode]`
- **WHEN** `fleet muster api` runs
- **THEN** symlinks are created at `<api_target>/.claude/commands/check-style.md` and `<api_target>/.opencode/commands/check-style.md`

#### Scenario: Distribute skills as directory symlinks

- **GIVEN** crew skills directory contains subdirectory `review/` with `SKILL.md` and `references/`
- **AND** vessel `api` has assistants `[claude, opencode]`
- **WHEN** `fleet muster api` runs
- **THEN** directory symlinks are created at `<api_target>/.claude/skills/review` and `<api_target>/.opencode/skills/review`

### Requirement: Root Instruction File Distribution

Muster MUST symlink `agents_md` and `claude_md` sources to AGENTS.md and CLAUDE.md respectively in each vessel's root directory.

#### Scenario: Distribute AGENTS.md to vessel root

- **GIVEN** crew defines `agents_md: shared/AGENTS.md`
- **AND** vessel `api` has target `/work/apps/api`
- **WHEN** `fleet muster api` runs
- **THEN** a symlink is created at `/work/apps/api/AGENTS.md` pointing to the source

#### Scenario: Vessel-level root file overrides fleet-level

- **GIVEN** fleet-level crew defines `agents_md: shared/AGENTS.md`
- **AND** vessel `api` crew defines `agents_md: apps/api/AGENTS.md`
- **WHEN** `fleet muster api` runs
- **THEN** the symlink at `/work/apps/api/AGENTS.md` points to the vessel-level source

### Requirement: Cargo Distribution

Muster MUST symlink cargo directories to vessel root directories. Each cargo entry's logical name becomes the directory name in the vessel root.

#### Scenario: Distribute cargo to vessel root

- **GIVEN** crew cargo defines `openspec: apps/api/openspec/`
- **AND** vessel `api` has target `/work/apps/api`
- **WHEN** `fleet muster api` runs
- **THEN** a symlink is created at `/work/apps/api/openspec` pointing to the source directory

### Requirement: Git Exclude Management

Muster MUST add all created symlink paths to `.git/info/exclude` in each vessel's git repository. Paths MUST be added as exact lines relative to the vessel root. Duplicate entries MUST NOT be created. The `.git/info/exclude` file and its parent directory MUST be created if they do not exist.

#### Scenario: Auto-exclude symlinked files

- **GIVEN** muster creates a symlink at `<vessel>/.opencode/agents/reviewer.md`
- **WHEN** the symlink is successfully created
- **THEN** the line `.opencode/agents/reviewer.md` is appended to `<vessel>/.git/info/exclude` (if not already present)

#### Scenario: Skip non-git vessels

- **GIVEN** a vessel target directory exists but has no `.git` directory
- **WHEN** muster runs for that vessel
- **THEN** symlinks are created but git exclude management is skipped

### Requirement: Broken Symlink Cleanup

Before creating new symlinks, muster MUST scan each target assistant directory (`.claude/`, `.opencode/`, etc.) and vessel root for broken symlinks and remove them. This prevents stale links from accumulating when crew sources are reorganized.

#### Scenario: Remove broken symlinks before muster

- **GIVEN** vessel `api` has `.opencode/agents/old-agent.md` as a broken symlink
- **WHEN** `fleet muster api` runs
- **THEN** the broken symlink is removed before new symlinks are created

### Requirement: Existing File Protection

Muster MUST NOT overwrite existing regular files or directories at target paths. If a target path exists as a regular file or directory (not a symlink), muster MUST emit a warning and skip that target. If a target path is a symlink pointing to a different source, muster MUST update it to the correct source.

#### Scenario: Skip existing regular file

- **GIVEN** vessel `api` has a regular file at `.opencode/agents/reviewer.md`
- **WHEN** muster attempts to create a symlink at that path
- **THEN** muster prints a warning and does not modify the file

#### Scenario: Update stale symlink

- **GIVEN** vessel `api` has a symlink at `.opencode/agents/reviewer.md` pointing to an old source
- **WHEN** muster runs with a crew config pointing to a new source
- **THEN** the symlink is updated to point to the new source

### Requirement: Dry Run Mode

`fleet muster --dry-run` MUST show all planned operations (symlink creation, broken link removal, git exclude additions) without making any changes to the filesystem.

#### Scenario: Dry run output

- **GIVEN** crew is configured for vessel `api`
- **WHEN** `fleet muster api --dry-run` runs
- **THEN** Fleet prints each planned symlink (source -> target), each broken link to be removed, and each git exclude entry to be added, without creating, removing, or modifying anything

### Requirement: Muster Integration with Checkout and Acquire

`fleet checkout` SHALL accept a `--muster` flag. When provided, Fleet MUST run muster for each vessel immediately after it is cloned. `fleet acquire` SHALL accept `--checkout --muster` flags. When both are provided, Fleet MUST clone the newly acquired vessel and then muster crew into it.

#### Scenario: Checkout with muster

- **GIVEN** a fleet with crew configuration and vessel `api` not yet cloned
- **WHEN** `fleet checkout --muster` runs
- **THEN** Fleet clones `api` and then musters crew into it

#### Scenario: Acquire with checkout and muster

- **GIVEN** a fleet with crew configuration
- **WHEN** `fleet acquire git@github.com:org/api.git --checkout --muster` runs
- **THEN** Fleet adds the vessel to the manifest, clones it, and musters crew into it

## MODIFIED Requirements

### Requirement: Checkout Command

The `fleet checkout` command MUST clone every configured vessel whose repository directory does not yet exist at the vessel's `target` path. Clone operations MUST honor absolute targets and resolve relative targets against the manifest that defined the vessel. Existing clones MUST be left untouched. When the `--muster` flag is provided, Fleet MUST run crew distribution for each vessel after cloning.

#### Scenario: Clone missing vessels
- **GIVEN** a vessel named `ocean-app` with remote `git@github.com:oceantales/ocean-app.git` and target `/repos/ocean-app`
- **AND** no folder `/repos/ocean-app` exists
- **WHEN** `fleet checkout` runs
- **THEN** Fleet executes `git clone git@github.com:oceantales/ocean-app.git /repos/ocean-app`

#### Scenario: Skip existing vessels
- **GIVEN** a vessel named `ocean-app` already cloned at its target path
- **WHEN** `fleet checkout` runs
- **THEN** Fleet skips cloning and notes that the vessel already exists

#### Scenario: Checkout with muster flag
- **GIVEN** a vessel named `ocean-app` not yet cloned and fleet has crew configuration
- **WHEN** `fleet checkout --muster` runs
- **THEN** Fleet clones the vessel and then distributes crew files into it

### Requirement: Acquire Command

The `fleet acquire` command SHALL add a vessel to the nearest Fleet manifest or, when invoked with `--fleet <path>`, SHALL include another Fleet manifest as a sub-fleet entry. When `--checkout` and `--muster` flags are both provided, Fleet SHALL clone the vessel and distribute crew files after adding it to the manifest.

#### Scenario: Acquire with checkout and muster
- **GIVEN** the user runs `fleet acquire git@github.com:org/api.git --checkout --muster`
- **WHEN** the command executes successfully
- **THEN** Fleet adds the vessel, clones it at the derived target, and distributes crew files into the clone
