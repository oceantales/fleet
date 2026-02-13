## ADDED Requirements

### Requirement: Crew Namespace

Fleet SHALL provide a `fleet crew` command namespace that groups all crew management operations. `fleet crew` without a subcommand MUST print a help listing of available crew subcommands. The namespace MUST support at minimum: `init` and `muster`.

#### Scenario: Crew help listing

- **GIVEN** the user runs `fleet crew` without any subcommand
- **WHEN** the command executes
- **THEN** Fleet prints a help listing showing available crew subcommands (init, muster) with brief descriptions

#### Scenario: Crew help flag

- **GIVEN** the user runs `fleet crew --help`
- **WHEN** the command executes
- **THEN** Fleet prints the same help listing as running `fleet crew` without arguments

### Requirement: Crew Init Command

`fleet crew init` SHALL scaffold a new agents vessel with a conventional directory layout, initialize a git repository, acquire the vessel into the fleet manifest, and wire `crew:` configuration pointing to the new vessel's directories.

The default vessel name MUST be `agents`. The default target path MUST be a sibling directory to the manifest file's directory (e.g., if the manifest is at `/work/.fleet.yml`, the target is `/work/agents/`).

The command MUST accept:
- `--name <name>` to override the default vessel name
- `--target <path>` to override the default target path

The command MUST refuse to proceed if the target directory already exists, printing an error message.

#### Scenario: Init agents vessel with defaults

- **GIVEN** a fleet manifest at `/work/.fleet.yml` with two vessels `api` and `web`
- **AND** no `/work/agents/` directory exists
- **WHEN** `fleet crew init` runs
- **THEN** Fleet creates `/work/agents/` with the scaffold, inits git, acquires vessel `agents` into the manifest, and wires `crew:` config

#### Scenario: Init with custom name and target

- **GIVEN** a fleet manifest at `/work/.fleet.yml`
- **WHEN** `fleet crew init --name ops-agents --target ~/repos/ops-agents` runs
- **THEN** Fleet creates the scaffold at `~/repos/ops-agents/`, acquires vessel `ops-agents`, and wires crew config accordingly

#### Scenario: Refuse overwrite on existing directory

- **GIVEN** `/work/agents/` already exists
- **WHEN** `fleet crew init` runs
- **THEN** Fleet prints an error indicating the target directory already exists and exits without making changes

### Requirement: Scaffold Directory Layout

The scaffold MUST create the following directory structure within the agents vessel:

```
agents/           # Fleet-wide agent definitions
commands/         # Fleet-wide command definitions
skills/           # Fleet-wide skill directories
AGENTS.md         # Root instruction file (template)
CLAUDE.md         # Claude-specific instruction file (template)
apps/
  <vessel-1>/
    agents/       # Vessel-specific agent overrides
    commands/     # Vessel-specific command overrides
    skills/       # Vessel-specific skill overrides
  <vessel-2>/
    agents/
    commands/
    skills/
  ...
```

Where `<vessel-N>` entries are created for each existing vessel in the fleet at the time of init. Each leaf directory (agents/, commands/, skills/ under apps/) MUST contain a `.gitkeep` file.

#### Scenario: Scaffold for fleet with two vessels

- **GIVEN** the fleet has vessels `api` and `web`
- **WHEN** `fleet crew init` runs
- **THEN** the scaffold contains `apps/api/agents/`, `apps/api/commands/`, `apps/api/skills/`, `apps/web/agents/`, `apps/web/commands/`, `apps/web/skills/` each with `.gitkeep`

#### Scenario: Scaffold for fleet with no vessels

- **GIVEN** the fleet has no vessels (empty manifest or only includes)
- **WHEN** `fleet crew init` runs
- **THEN** the scaffold contains only fleet-wide dirs (`agents/`, `commands/`, `skills/`) and `apps/` is empty or contains only a README

### Requirement: Starter Templates

The scaffold MUST include starter template files that document the conventions and provide examples:

- `AGENTS.md` -- a commented template explaining what this file is, how it's distributed by `fleet crew muster`, and basic instructions structure.
- `CLAUDE.md` -- a minimal template with a placeholder section.
- `skills/example/SKILL.md` -- a sample skill showing the expected SKILL.md format with description, trigger phrases, and a reference section.
- `commands/example.md` -- a sample command showing the expected frontmatter and prompt structure.
- `agents/example.md` -- a sample universal agent showing the expected frontmatter (description, mode, model, tools) and prompt.
- `agents/example.opencode.md` -- a sample assistant-suffixed agent demonstrating the routing convention.

Templates MUST include comments explaining the naming convention (e.g., `<name>.<assistant>.md` for assistant-specific agents).

#### Scenario: Templates are valid markdown

- **GIVEN** `fleet crew init` has run
- **WHEN** examining the created template files
- **THEN** each template is valid markdown with YAML frontmatter where applicable and instructional comments

### Requirement: Git Initialization

`fleet crew init` MUST run `git init` in the new agents vessel directory and create an initial commit containing the full scaffold. The commit message MUST identify the scaffold as generated by Fleet.

#### Scenario: Git repo initialized with scaffold commit

- **GIVEN** `fleet crew init` has run successfully
- **WHEN** examining the created directory
- **THEN** it is a valid git repository with at least one commit containing all scaffold files

### Requirement: Manifest Acquisition and Crew Wiring

After scaffolding, `fleet crew init` MUST:

1. Add the new vessel to the fleet manifest using the same mechanism as `fleet acquire` (append to `vessels:` list).
2. Add or update the top-level `crew:` block in the manifest to reference the vessel's fleet-wide directories.
3. For each existing vessel in the manifest, add a vessel-level `crew:` block referencing the corresponding `apps/<vessel>/` directories in the agents vessel.

The manifest MUST be syntactically valid YAML after modification.

#### Scenario: Manifest updated with crew config

- **GIVEN** a fleet with vessel `api` at target `/work/apps/api`
- **AND** `fleet crew init` creates agents vessel at `/work/agents`
- **WHEN** init completes
- **THEN** the manifest contains:
  - A vessel entry for `agents` with remote pending (local path) and target `/work/agents`
  - A top-level `crew:` block with `agents: agents/agents/`, `commands: agents/commands/`, `skills: agents/skills/`, `agents_md: agents/AGENTS.md`, `claude_md: agents/CLAUDE.md`
  - Vessel `api` has `crew:` with `agents: agents/apps/api/agents/`, `commands: agents/apps/api/commands/`, `skills: agents/apps/api/skills/`

#### Scenario: Manifest already has crew config

- **GIVEN** the manifest already contains a `crew:` block
- **WHEN** `fleet crew init` runs
- **THEN** Fleet merges the new crew paths into the existing config (does not overwrite existing entries) and warns about any conflicts

### Requirement: Crew Muster Migration

`fleet muster` MUST be migrated to `fleet crew muster` as the canonical form. `fleet muster` MUST be retained as a backward-compatible alias that routes to the same implementation. Both forms MUST accept identical arguments and flags (`--dry-run`, scope argument).

#### Scenario: fleet crew muster works

- **GIVEN** a fleet with crew configured
- **WHEN** `fleet crew muster` runs
- **THEN** crew files are distributed identically to the former `fleet muster` behavior

#### Scenario: fleet muster alias still works

- **GIVEN** a fleet with crew configured
- **WHEN** `fleet muster` runs
- **THEN** behavior is identical to `fleet crew muster`

#### Scenario: fleet crew muster --dry-run

- **GIVEN** a fleet with crew configured
- **WHEN** `fleet crew muster --dry-run` runs
- **THEN** planned operations are shown without filesystem changes, identical to former `fleet muster --dry-run`

## MODIFIED Requirements

### Requirement: Muster Command

Fleet SHALL provide `fleet crew muster [vessel|sub-fleet]` to distribute crew files into vessel workspaces via symlinks. `fleet muster [vessel|sub-fleet]` SHALL be retained as a backward-compatible alias. Muster reads the crew configuration from the loaded manifest, resolves fleet-level and vessel-level crew sources, and creates relative symlinks in each vessel's workspace. Muster MUST be idempotent.

#### Scenario: Muster all vessels via crew namespace
- **GIVEN** a fleet with crew configuration and three checked-out vessels
- **WHEN** `fleet crew muster` runs without scope
- **THEN** crew files are distributed to all three vessels

#### Scenario: Muster via legacy alias
- **GIVEN** a fleet with crew configuration
- **WHEN** `fleet muster` runs
- **THEN** behavior is identical to `fleet crew muster`

### Requirement: CLI Help

The `fleet` top-level help MUST list `crew` as a command namespace with a brief description. The `fleet crew` help MUST list available subcommands (init, muster). The `fleet muster` alias SHOULD note that it is an alias for `fleet crew muster`.

#### Scenario: Top-level help shows crew namespace
- **GIVEN** the user runs `fleet` or `fleet help`
- **WHEN** the help is displayed
- **THEN** `crew` appears in the command list with description "Manage coding assistant crew (init, muster)"

#### Scenario: Crew help lists subcommands
- **GIVEN** the user runs `fleet crew`
- **WHEN** the help is displayed
- **THEN** subcommands `init` and `muster` are listed with descriptions
