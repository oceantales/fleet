# config-compilation Specification

## Purpose

Compile an abstract permission policy (`config/agents.json` in OpenCode
permission syntax) from the crew repo into per-assistant config files
(`opencode.json`, `claude-settings.json`) during fleet muster.

## Requirements

### Requirement: Read Org-Level Base Config

Fleet muster MUST read `config/agents.json` from the crew repo root
(resolved relative to the manifest's crew config source). The file MUST
use the OpenCode permission syntax format (keyed maps for `read`, `edit`,
`bash`, `external_directory`; scalar values for `webfetch`, `doom_loop`,
etc.). If `config/agents.json` does not exist, muster MUST emit a warning
and fall back to the existing cargo symlink behaviour (no compilation).

#### Scenario: Base config present and valid

- **GIVEN** a crew repo with `config/agents.json` containing valid
  permission rules
- **WHEN** `fleet crew muster` runs
- **THEN** muster reads and parses the file as the org-level permission
  baseline

#### Scenario: Base config missing

- **GIVEN** a crew repo with no `config/agents.json`
- **WHEN** `fleet crew muster` runs
- **THEN** muster emits a warning about the missing base config
- **AND** falls back to symlinking the existing org-level cargo files as-is

#### Scenario: Base config invalid JSON

- **GIVEN** a crew repo with `config/agents.json` containing malformed JSON
- **WHEN** `fleet crew muster` runs
- **THEN** muster emits a warning about the parse error
- **AND** falls back to the existing cargo symlink behaviour

### Requirement: Compile to OpenCode Format

Fleet MUST compile `agents.json` into the OpenCode config structure, wrapping
permission entries under a top-level `permission` key. Object-type entries
(`read`, `edit`, `bash`, `external_directory`) MUST be nested as
`permission.<key>`. Scalar entries (`webfetch`, `doom_loop`, `task`, etc.)
MUST be set as `permission.<key>`.

#### Scenario: Object permission entries

- **GIVEN** `agents.json` contains `"bash": {"git status*": "allow", "*": "ask"}`
- **WHEN** fleet compiles to OpenCode format
- **THEN** the output contains `{"permission": {"bash": {"git status*": "allow", "*": "ask"}}}`

#### Scenario: Scalar permission entries

- **GIVEN** `agents.json` contains `"webfetch": "allow"`
- **WHEN** fleet compiles to OpenCode format
- **THEN** the output contains `{"permission": {"webfetch": "allow"}}`

### Requirement: Compile to Claude Format

Fleet MUST compile `agents.json` into Claude's `permissions` structure with
`allow`, `deny`, and `ask` arrays. The translation MUST follow these rules:

- `bash` entries: glob `"git status*"` → `Bash(git status:*)` (trailing
  wildcard becomes `:*`).
- `read` entries: glob `"*.env"` → `Read(./**/*.env)` (path-rooted).
- `edit` entries: glob `"*.env"` → `Edit(./**/*.env)`,
  `Write(./**/*.env)`, `MultiEdit(./**/*.env)` (all three generated).
- Global defaults (`"*": "allow"`) have no Claude array equivalent and
  MUST be skipped.

#### Scenario: Bash permission translation

- **GIVEN** `agents.json` contains `"bash": {"git status*": "allow", "curl*": "ask"}`
- **WHEN** fleet compiles to Claude format
- **THEN** the `allow` array contains `Bash(git status:*)`
- **AND** the `ask` array contains `Bash(curl:*)`

#### Scenario: Edit permission translation

- **GIVEN** `agents.json` contains `"edit": {"*.env": "deny"}`
- **WHEN** fleet compiles to Claude format
- **THEN** the `deny` array contains `Edit(./**/*.env)`, `Write(./**/*.env)`,
  and `MultiEdit(./**/*.env)`

#### Scenario: Read permission translation

- **GIVEN** `agents.json` contains `"read": {"*.pem": "deny"}`
- **WHEN** fleet compiles to Claude format
- **THEN** the `deny` array contains `Read(./**/*.pem)`

### Requirement: Generate Per-Vessel Output Files

For each vessel in the fleet, muster MUST generate
`apps/<vessel>/config/opencode.json` and
`apps/<vessel>/config/claude-settings.json` in the crew repo. The output
files contain the compiled baseline merged with vessel addons and
cross-vessel topology permissions. Output files MUST be valid JSON with
2-space indentation and a trailing newline.

#### Scenario: Per-vessel files generated for all vessels

- **GIVEN** a fleet with vessels `api`, `web`, and `core`
- **AND** `config/agents.json` exists with a valid baseline
- **WHEN** `fleet crew muster` runs
- **THEN** files are generated at `apps/api/config/opencode.json`,
  `apps/web/config/opencode.json`, and `apps/core/config/opencode.json`
- **AND** equivalent `claude-settings.json` files for each vessel

#### Scenario: Output includes cross-vessel topology

- **GIVEN** a fleet with vessels `api` and `web`
- **WHEN** muster generates `apps/api/config/opencode.json`
- **THEN** the file contains `external_directory` allows for `../web/**`
  in addition to the compiled baseline entries

### Requirement: Cargo Symlinks Target Per-Vessel Files

When per-vessel config files are generated, muster MUST symlink the
per-vessel files (not the org-level files) to the vessel workspace.
Specifically:
- `<vessel-root>/opencode.json` → `apps/<vessel>/config/opencode.json`
- `<vessel-root>/.claude/settings.local.json` → `apps/<vessel>/config/claude-settings.json`

When `config/agents.json` is missing (fallback mode), muster MUST continue
to symlink the org-level cargo files as before.

#### Scenario: Symlink to per-vessel config

- **GIVEN** per-vessel config files were generated for vessel `api`
- **WHEN** muster creates cargo symlinks for vessel `api`
- **THEN** `<api-root>/opencode.json` is a symlink pointing to
  `apps/api/config/opencode.json` in the crew repo

#### Scenario: Fallback to org-level symlink

- **GIVEN** `config/agents.json` does not exist in the crew repo
- **WHEN** muster creates cargo symlinks for vessel `api`
- **THEN** `<api-root>/opencode.json` is a symlink pointing to
  `config/opencode.json` in the crew repo (existing behaviour)
