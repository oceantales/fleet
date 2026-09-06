## ADDED Requirements

### Requirement: Claude Permission Path Anchoring

When compiling `config/agents.json` path patterns into Claude rule syntax, Fleet MUST preserve
every anchor Claude supports, so that a pattern an operator writes matches the paths they intend.

A pattern beginning `~/` MUST compile unchanged, because `~/` is Claude's home-directory anchor.
A pattern beginning `$HOME/` MUST compile as the equivalent `~/` pattern, and Fleet MUST warn that
`~/` is the portable form. Fleet MUST NOT route either form through the bare-name catch-all that
prefixes `./**/`, which produces a rule matching no path.

Patterns beginning `/` MUST continue to compile to Claude's root anchor `//`, patterns beginning
`./`, `../`, or `**/` MUST keep their current translation, and a bare name MUST continue to
compile to `./**/<name>` so it matches at any depth.

Patterns supplied to OpenCode MUST remain verbatim, as OpenCode consumes the abstract syntax
directly.

#### Scenario: Home-anchored deny matches the home directory

- **GIVEN** `config/agents.json` contains `"~/.ssh/**": "deny"` under `read`
- **WHEN** Fleet compiles the vessel's Claude settings
- **THEN** the generated deny list contains `Read(~/.ssh/**)`
- **AND** it does not contain `Read(./**/~/.ssh/**)`

#### Scenario: `$HOME` form is normalised and reported

- **GIVEN** `config/agents.json` contains `"$HOME/.aws/**": "deny"` under `read`
- **WHEN** Fleet compiles the vessel's Claude settings
- **THEN** the generated deny list contains `Read(~/.aws/**)`
- **AND** Fleet warns that `~/` is the portable form for that pattern

#### Scenario: Root and bare anchors are unchanged

- **GIVEN** `config/agents.json` contains `"/tmp/**": "deny"` and `"*.env": "deny"` under `read`
- **WHEN** Fleet compiles the vessel's Claude settings
- **THEN** the deny list contains `Read(//tmp/**)` and `Read(./**/*.env)`

#### Scenario: OpenCode receives the pattern verbatim

- **GIVEN** `config/agents.json` contains `"~/.ssh/**": "deny"` under `read`
- **WHEN** Fleet compiles the vessel's OpenCode config
- **THEN** `permission.read` contains the key `~/.ssh/**` unchanged

### Requirement: Compiled Claude Rules Are Limited To Consulted Tools

Fleet MUST compile `edit` entries into `Edit(<pattern>)` rules only. Fleet MUST NOT emit
`Write(<pattern>)` or `MultiEdit(<pattern>)` rules, which Claude Code accepts but never consults
for file permission checks and reports as unmatched at startup.

This applies to every rule Fleet writes into a Claude settings file, not only to the compiled
`agents.json` rules: cross-vessel topology rules and crew writable-path rules MUST follow it too.

`read` entries MUST continue to compile into `Read(<pattern>)` rules.

#### Scenario: Edit entry yields a single rule family

- **GIVEN** `config/agents.json` contains `"secrets/**": "deny"` under `edit`
- **WHEN** Fleet compiles the vessel's Claude settings
- **THEN** the deny list contains `Edit(./**/secrets/**)`
- **AND** the deny list contains no `Write(` or `MultiEdit(` entry

#### Scenario: Cross-vessel topology rules emit Edit alone

- **GIVEN** a fleet whose vessels are not coupled
- **WHEN** Fleet writes a vessel's Claude settings
- **THEN** the deny list contains `Edit(../<sibling>/**)`
- **AND** it contains neither `Write(../<sibling>/**)` nor `MultiEdit(../<sibling>/**)`

#### Scenario: Crew writable paths emit Edit alone

- **GIVEN** `crew.writable_paths` grants edit access to a path inside the crew repo
- **WHEN** Fleet writes a vessel's Claude settings
- **THEN** the allow list contains the `Edit(<path>)` rule
- **AND** it contains no `Write(` or `MultiEdit(` twin

### Requirement: Underscore-Prefixed Keys Are Documentation

Fleet MUST treat any key in `config/agents.json` beginning with `_` as documentation and MUST
exclude it from every compiled output. The exclusion MUST apply both to top-level keys and to
pattern keys inside the permission maps, so that a note cannot reach a generated file as a
top-level key or as a rule.

#### Scenario: Top-level note is not distributed

- **GIVEN** `config/agents.json` contains a top-level `_comment` string
- **WHEN** Fleet compiles the vessel's configs
- **THEN** the generated OpenCode config contains no `_comment` key
- **AND** the generated Claude settings contain no rule derived from it

#### Scenario: Note inside a permission map emits no rule

- **GIVEN** `config/agents.json` contains `"_note": "why these rules exist"` under `read`
- **WHEN** Fleet compiles the vessel's configs
- **THEN** the Claude deny, allow, and ask lists contain no rule naming `_note`
- **AND** `permission.read` in the OpenCode config contains no `_note` key
