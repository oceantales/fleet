## ADDED Requirements

### Requirement: Crew Configuration Schema

The Fleet manifest MAY declare a top-level `crew` key to configure coding assistant provisioning. The `crew` block MUST support the following sub-keys, all optional:

- `assistants` -- array of coding assistant identifiers (e.g., `claude`, `opencode`, `codex`, `gemini`). Defaults to `[claude, opencode, codex, gemini]` when omitted.
- `agents` -- path (or array of paths) to directories containing agent definition files (`.md`).
- `commands` -- path (or array of paths) to directories containing command definition files (`.md`).
- `skills` -- path (or array of paths) to directories containing skill directories (each skill is a subdirectory).
- `agents_md` -- path to an AGENTS.md file to be distributed to vessel roots.
- `claude_md` -- path to a CLAUDE.md file to be distributed to vessel roots.
- `cargo` -- mapping of named directories to be symlinked into vessel roots (e.g., `openspec`, `backlog`).
- `logbooks` -- array of relative directory paths designating agentic storage locations for search.

Paths MUST resolve relative to the manifest file's directory when relative, or as-is when absolute. Tilde (`~/`) expansion MUST be applied consistent with existing target path handling.

#### Scenario: Fleet-level crew with all keys

- **GIVEN** a `.fleet.yml` with:
  ```yaml
  crew:
    assistants: [claude, opencode]
    agents: agents/
    commands: commands/
    skills: skills/
    agents_md: AGENTS.md
    claude_md: CLAUDE.md
    cargo:
      openspec: openspec/
      backlog: backlog/
    logbooks:
      - doc/research
      - doc/reviews
  ```
- **WHEN** Fleet loads the configuration
- **THEN** the crew config is parsed with all keys resolved to absolute paths relative to the manifest directory

#### Scenario: Default assistants when omitted

- **GIVEN** a `.fleet.yml` with `crew:` that omits `assistants`
- **WHEN** Fleet loads the configuration
- **THEN** the assistants list defaults to `[claude, opencode, codex, gemini]`

#### Scenario: Crew with array of source directories

- **GIVEN** a `.fleet.yml` with:
  ```yaml
  crew:
    skills:
      - skills/
      - vendor/skills/
  ```
- **WHEN** Fleet loads the configuration
- **THEN** both skill directories are included as sources, resolved relative to the manifest

### Requirement: Vessel-Level Crew Configuration

Each vessel entry MAY declare its own `crew` block with the same sub-keys as the fleet-level `crew`. Vessel-level crew sources MUST be merged with fleet-level crew sources. When both levels define the same resource (matched by filename for agents/commands, by directory name for skills), the vessel-level definition MUST take precedence.

Vessels MAY declare `assistants` to restrict which coding assistants receive crew files. The vessel-level `assistants` list MUST be a subset of the fleet-level `assistants` list (or the default list if fleet-level is omitted).

#### Scenario: Vessel-level crew merges with fleet-level

- **GIVEN** fleet-level crew defines `agents: agents/` containing `reviewer.md`
- **AND** vessel `core` defines `crew: { agents: apps/core/agents/ }` containing `reviewer.md` and `deploy.md`
- **WHEN** Fleet resolves crew for vessel `core`
- **THEN** `reviewer.md` comes from `apps/core/agents/` (vessel wins) and `deploy.md` comes from `apps/core/agents/` and all other fleet-level agents are also included

#### Scenario: Vessel restricts assistants

- **GIVEN** fleet-level `assistants: [claude, opencode, codex, gemini]`
- **AND** vessel `legacy-app` declares `crew: { assistants: [claude] }`
- **WHEN** Fleet resolves crew for vessel `legacy-app`
- **THEN** only `.claude/` directories are targeted for crew distribution

#### Scenario: Vessel with no crew inherits fleet-level

- **GIVEN** fleet-level crew defines agents, commands, and skills
- **AND** vessel `docs-site` has no `crew` key
- **WHEN** Fleet resolves crew for vessel `docs-site`
- **THEN** the vessel receives all fleet-level crew sources with the fleet-level assistants list

### Requirement: Crew Path Resolution

All paths in `crew` configuration MUST be resolved using the same rules as vessel `target` paths: relative paths resolve against the manifest file's directory; absolute paths and tilde-prefixed paths are resolved as-is. Fleet MUST emit a warning (not an error) when a configured crew source directory does not exist on disk, to support manifests that reference not-yet-checked-out vessels.

#### Scenario: Relative crew path resolution

- **GIVEN** a manifest at `/work/fleet.yml` with `crew: { agents: agents/ }`
- **WHEN** Fleet loads the configuration
- **THEN** the agents source resolves to `/work/agents/`

#### Scenario: Absolute crew path resolution

- **GIVEN** a manifest with `crew: { skills: /opt/shared/skills/ }`
- **WHEN** Fleet loads the configuration
- **THEN** the skills source resolves to `/opt/shared/skills/`

#### Scenario: Warning for missing crew source directory

- **GIVEN** a manifest references `crew: { agents: agents/ }` but `agents/` does not exist on disk
- **WHEN** Fleet loads the configuration
- **THEN** Fleet emits a warning about the missing directory but does not fail

### Requirement: Agent Filename Convention

Agent files in crew source directories MUST follow a naming convention for assistant-specific routing. Files named `<name>.<assistant>.md` (e.g., `reviewer.opencode.md`) MUST be distributed only to the matching assistant's directory, with the assistant suffix removed (becoming `reviewer.md` in `.opencode/agents/`). Files named `<name>.md` without an assistant suffix MUST be distributed to ALL configured assistants.

#### Scenario: Assistant-suffixed agent file

- **GIVEN** a crew agents directory contains `reviewer.opencode.md`
- **WHEN** Fleet resolves crew distribution targets
- **THEN** the file is mapped to `.opencode/agents/reviewer.md` only (not to `.claude/`, `.codex/`, or `.gemini/`)

#### Scenario: Universal agent file

- **GIVEN** a crew agents directory contains `coder.md`
- **WHEN** Fleet resolves crew distribution targets
- **THEN** the file is mapped to `agents/coder.md` in every configured assistant's directory

### Requirement: Cargo Configuration

The `cargo` key under `crew` MUST accept a mapping of logical names to source directory paths. Cargo directories are symlinked into the vessel's root directory (not into assistant subdirectories). Each vessel MAY override specific cargo entries. Cargo entries MUST support both fleet-level and vessel-level definitions with vessel-level taking precedence per logical name.

#### Scenario: Fleet-level cargo with openspec and backlog

- **GIVEN** a manifest with:
  ```yaml
  crew:
    cargo:
      openspec: apps/core/openspec/
      backlog: apps/core/backlog/
  ```
- **AND** vessel `core` has target `/work/apps/core`
- **WHEN** Fleet resolves cargo for vessel `core`
- **THEN** cargo maps `openspec` to source `<manifest_dir>/apps/core/openspec/` targeting `/work/apps/core/openspec` and `backlog` to source `<manifest_dir>/apps/core/backlog/` targeting `/work/apps/core/backlog`

#### Scenario: Vessel-level cargo override

- **GIVEN** fleet-level cargo defines `openspec: shared/openspec/`
- **AND** vessel `core` defines `crew: { cargo: { openspec: apps/core/openspec/ } }`
- **WHEN** Fleet resolves cargo for vessel `core`
- **THEN** the vessel's cargo openspec source is used instead of the fleet-level source

### Requirement: Logbooks Configuration

The `logbooks` key under `crew` MUST accept an array of relative directory paths that designate agentic storage locations within vessels. Logbooks are directories where coding assistants store generated content (research documents, review results, worklogs). Both fleet-level and vessel-level `logbooks` declarations MUST be supported. Fleet-level logbooks establish common standards; vessel-level logbooks add to or override these.

#### Scenario: Fleet-level logbooks

- **GIVEN** a manifest with:
  ```yaml
  crew:
    logbooks:
      - doc/research
      - doc/reviews
  ```
- **WHEN** Fleet resolves logbooks for any vessel
- **THEN** each vessel is expected to have `doc/research` and `doc/reviews` as searchable agentic storage directories

#### Scenario: Vessel adds additional logbooks

- **GIVEN** fleet-level logbooks define `[doc/research, doc/reviews]`
- **AND** vessel `core` defines `crew: { logbooks: [doc/worklogs] }`
- **WHEN** Fleet resolves logbooks for vessel `core`
- **THEN** vessel `core` has logbooks `[doc/research, doc/reviews, doc/worklogs]` (merged, deduplicated)

### Requirement: Backward Compatibility

Manifests that do not contain a `crew` key MUST continue to load and function identically to the current behavior. The `crew` key is entirely optional and additive.

#### Scenario: Manifest without crew key

- **GIVEN** a `.fleet.yml` with only `vessels` and optionally `includes`
- **WHEN** Fleet loads the configuration
- **THEN** the configuration loads successfully with no crew-related data, and all existing commands function unchanged
