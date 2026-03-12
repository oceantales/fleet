# vessel-config-addons Specification

## Purpose

Allow individual vessels to declare additive permission rules via an optional
`config/agents.json` in their crew repo app directory, merged on top of the
org-level baseline during muster.

## Requirements

### Requirement: Read Vessel-Level Addon Config

Fleet muster MUST check for `apps/<vessel>/config/agents.json` in the crew
repo for each vessel. If the file exists, it MUST be read and parsed as an
additive permission config in the same OpenCode permission syntax format as
the org-level `config/agents.json`. If the file does not exist, no addon
rules are applied for that vessel.

#### Scenario: Vessel addon present

- **GIVEN** a crew repo with `apps/infra/config/agents.json` containing:
  ```json
  {"bash": {"curl*": "allow"}}
  ```
- **WHEN** muster compiles config for vessel `infra`
- **THEN** the addon rules are read and merged with the org baseline

#### Scenario: Vessel addon absent

- **GIVEN** a crew repo with no `apps/web/config/agents.json`
- **WHEN** muster compiles config for vessel `web`
- **THEN** the vessel receives the org baseline + cross-vessel topology
  only (no addon merge step)

#### Scenario: Vessel addon invalid JSON

- **GIVEN** `apps/api/config/agents.json` contains malformed JSON
- **WHEN** muster compiles config for vessel `api`
- **THEN** muster emits a warning about the parse error
- **AND** skips the addon for that vessel (uses org baseline only)

### Requirement: Deep-Merge Vessel Addons on Top of Org Baseline

Vessel addon rules MUST be deep-merged on top of the org-level baseline
before compilation. For object-type permission entries (`read`, `edit`,
`bash`, `external_directory`), keys from the vessel addon MUST override
matching keys in the org baseline. New keys from the addon MUST be added.
For scalar permission entries, the vessel value MUST replace the org value.

#### Scenario: Override a specific bash rule

- **GIVEN** org baseline contains `"bash": {"curl*": "ask", "wget*": "ask"}`
- **AND** vessel addon contains `"bash": {"curl*": "allow"}`
- **WHEN** muster merges the addon
- **THEN** the merged result contains `"bash": {"curl*": "allow", "wget*": "ask"}`

#### Scenario: Add a new permission entry

- **GIVEN** org baseline contains `"bash": {"git status*": "allow"}`
- **AND** vessel addon contains `"bash": {"bin/deploy*": "allow"}`
- **WHEN** muster merges the addon
- **THEN** the merged result contains both `"git status*": "allow"` and
  `"bin/deploy*": "allow"` in the `bash` section

#### Scenario: Override a scalar value

- **GIVEN** org baseline contains `"doom_loop": "ask"`
- **AND** vessel addon contains `"doom_loop": "allow"`
- **WHEN** muster merges the addon
- **THEN** the merged result contains `"doom_loop": "allow"`

### Requirement: Addon Does Not Remove Baseline Rules

Vessel addons MUST be purely additive or overriding — they MUST NOT be able
to remove keys present in the org baseline. A vessel addon that omits a key
present in the baseline MUST NOT cause that key to be removed from the
merged result.

#### Scenario: Baseline key preserved when addon omits it

- **GIVEN** org baseline contains `"read": {"*.env": "deny", "*.pem": "deny"}`
- **AND** vessel addon contains `"read": {"*.log": "allow"}`
- **WHEN** muster merges the addon
- **THEN** the merged result contains all three entries: `*.env: deny`,
  `*.pem: deny`, `*.log: allow`

### Requirement: Addon Merge Happens Before Topology Merge

The vessel addon MUST be merged with the org baseline BEFORE cross-vessel
topology permissions are added. This ensures that vessel addons can influence
the compiled baseline, but cross-vessel topology entries (which are always
additive) appear on top of everything.

#### Scenario: Merge order

- **GIVEN** org baseline, vessel addon, and cross-vessel topology all
  contribute entries
- **WHEN** muster compiles the per-vessel config
- **THEN** the output reflects: (org baseline ← vessel addon) ← topology
