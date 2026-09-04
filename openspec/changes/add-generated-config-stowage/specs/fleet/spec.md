## ADDED Requirements

### Requirement: Generated Assistant Configs Are Not Versioned

When a crew repository contains `config/agents.json`, the assistant configs Fleet compiles from
it are build output and MUST be stowed rather than versioned. Fleet MUST add these rules to the
crew vessel's stowage region:

```gitignore
/config/opencode.json
/config/claude-settings.json
/apps/*/config/opencode.json
/apps/*/config/claude-settings.json
```

The per-vessel rules MUST be emitted as glob patterns, never as an enumeration of the vessels
in the current manifest, so that members holding different vessels render an identical region.
These patterns are authored by Fleet and MUST bypass the path-anchoring and metacharacter
escaping applied to derived paths.

The condition is the presence of `config/agents.json`, not whether config composition succeeded
on this run. Composition can be disabled by a manifest-dependent condition, which would make the
region differ between members.

When `config/agents.json` is absent, Fleet MUST NOT emit these rules: the cargo files are then
hand-maintained sources rather than compiled output.

Fleet MUST NOT stow the directories containing these files. `config/agents.json`, the per-vessel
addon `apps/<vessel>/config/agents.json`, and `apps/<vessel>/config/blocks/hosts/<hostname>.md`
are author-owned sources in the same directories and MUST remain visible to git.

#### Scenario: Compiled configs are stowed in a composing crew repo

- **GIVEN** a crew repository containing `config/agents.json`
- **WHEN** muster writes the crew vessel's stowage region
- **THEN** the region contains `/config/opencode.json` and `/config/claude-settings.json`
- **AND** the region contains `/apps/*/config/opencode.json` and `/apps/*/config/claude-settings.json`

#### Scenario: Per-vessel rules do not name individual vessels

- **GIVEN** two members whose manifests hold different sets of vessels from the same crew repo
- **WHEN** each runs muster
- **THEN** both render byte-identical region content
- **AND** neither region contains a rule naming an individual vessel

#### Scenario: Author-owned sources stay visible

- **GIVEN** a crew repository containing `config/agents.json` and `apps/api/config/agents.json`
- **WHEN** muster writes the crew vessel's stowage region
- **THEN** neither file is ignored
- **AND** `apps/api/config/blocks/hosts/<hostname>.md` is not ignored

#### Scenario: Hand-maintained cargo files stay versioned

- **GIVEN** a crew repository with no `config/agents.json`
- **WHEN** muster writes the crew vessel's stowage region
- **THEN** the region contains no rule for `config/opencode.json` or `config/claude-settings.json`

#### Scenario: Ordinary vessels are unaffected

- **GIVEN** a vessel that is not the crew repository
- **WHEN** muster writes its stowage region
- **THEN** the region contains no compiled-config rules

### Requirement: Compiled Configs Count As Fleet-Created

Files Fleet compiles into the crew repository MUST be treated as Fleet-created when deciding
whether a stowed path warrants a hidden-path warning, so that Fleet does not warn about output
it wrote itself.

#### Scenario: No warning for compiled output

- **GIVEN** a crew repository whose compiled configs are stowed and untracked
- **WHEN** muster runs
- **THEN** no hidden-path warning is emitted for `config/opencode.json` or
  `apps/<vessel>/config/opencode.json`

### Requirement: Tracked Generated Config Reporting

Ignore rules have no effect on files git already tracks, so Fleet MUST report compiled configs
that remain tracked, naming the command that removes them from the index. Fleet MUST NOT run
that command itself: untracking is a one-time change to the shared repository, not a per-machine
action.

#### Scenario: Tracked compiled config is reported

- **GIVEN** a crew repository where `config/opencode.json` is tracked
- **AND** `config/agents.json` exists
- **WHEN** muster runs
- **THEN** Fleet warns that the file is compiled output but still tracked
- **AND** the warning names `git rm --cached config/opencode.json`
- **AND** the file is not removed from the index

#### Scenario: Nothing to report once untracked

- **GIVEN** a crew repository where the compiled configs have been removed from the index
- **WHEN** muster runs
- **THEN** no tracked-generated-config warning is emitted
