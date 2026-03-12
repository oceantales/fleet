## MODIFIED Requirements

### Requirement: Muster Command

Fleet SHALL provide `fleet crew muster [vessel|sub-fleet]` to distribute crew
files into vessel workspaces. In addition to the existing symlink distribution
of agents, commands, skills, root instruction files, and cargo, muster MUST
now also compile and generate per-vessel permission config files when
`config/agents.json` exists in the crew repo.

The config composition step MUST execute before cargo symlink creation so
that generated per-vessel files are available as symlink targets.

#### Scenario: Muster with config composition

- **GIVEN** a fleet with crew configuration and `config/agents.json` in the
  crew repo
- **WHEN** `fleet crew muster` runs
- **THEN** per-vessel config files are generated before cargo symlinks are
  created
- **AND** cargo symlinks for `opencode` and `claude_settings` point to the
  per-vessel files

#### Scenario: Muster without config composition (backward compatible)

- **GIVEN** a fleet with crew configuration but no `config/agents.json`
- **WHEN** `fleet crew muster` runs
- **THEN** muster behaves identically to the existing implementation
- **AND** cargo symlinks point to the org-level files as before

### Requirement: Dry Run Mode

`fleet crew muster --dry-run` MUST include the config composition step in its
output. It MUST show which per-vessel config files would be generated and
their content summary (number of permission entries) without writing any
files.

#### Scenario: Dry run with config composition

- **GIVEN** `config/agents.json` exists and vessels `api` and `web` are
  configured
- **WHEN** `fleet crew muster --dry-run` runs
- **THEN** output shows planned generation of per-vessel config files for
  `api` and `web` with entry counts
- **AND** no files are written to disk
