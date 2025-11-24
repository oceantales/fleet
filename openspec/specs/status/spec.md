# status Specification

## Purpose
Provide an actionable, concise git status across all vessels in a fleet, allowing users to scope by vessel or sub-fleet and to view grouped or expanded summaries.
## Requirements
### Requirement: Status Command
The `fleet status` command SHALL summarize vessels grouped by their manifest (root fleet and included sub-fleets). By default it prints one line per fleet showing clean vs. unclean vessel counts; fleets that are entirely clean are omitted unless `-a|--all` is supplied. Fleets whose manifest is the active/root manifest or the home manifest SHALL continue to emit detailed per-vessel lines instead of aggregation; all other included manifests (regardless of path) SHALL be aggregated.

- A fleet line MUST be marked clean when all vessels in that manifest are clean/in sync (and rebase-safe when `--show-rebase` is used).
- A fleet line MUST list the vessels needing attention when any are unclean/missing/out-of-sync/rebase-needed. The line MUST avoid per-file or per-commit counts.
- When `-a|--all` is provided, clean fleet lines SHALL be shown alongside unclean ones.
- Aggregation (one-line fleet summary) SHALL apply to all included sub-fleet manifests except the active/root manifest and the home manifest.

The command MUST support a `--deep` flag that expands fleet entries into grouped sections of their vessels.

- In `--deep` mode, fleet lines appear as above followed by child lines for vessels in that fleet.
- Child vessel lines SHALL honor `-a|--all`: show all vessels when `--all` is set; otherwise only vessels needing attention.

Existing flags (`-a|--all`, `--show-rebase`) MUST continue to work in combination with grouping and `--deep`.

Fleet includes MAY provide a `name` alongside `path`; when present, status output MUST prefer the name for the fleet label (falling back to the path when missing).

Fleet status MUST accept an optional single argument that limits scope:

- When the argument matches a vessel name, only that vessel is inspected.
- When the argument matches a sub-fleet (include) name or the path to a manifest (absolute or relative), Fleet inspects only that fleet and its descendants (sub-includes) and their vessels.
- When the argument is a path, it MAY point to a directory or directly to a `.fleet.yml`; directories resolve to `<dir>/.fleet.yml`.
- If the argument does not match any vessel or included fleet, Fleet MUST exit with a clear error listing available names/paths.
- Grouping/`--deep`/`--all` semantics continue to apply within the filtered scope.

#### Scenario: Aggregated output hides clean fleets
- **GIVEN** a root fleet with vessels across the root manifest and an included sub-fleet, where one sub-fleet vessel is dirty and all others are clean
- **WHEN** the user runs `fleet status`
- **THEN** the output shows one line for the sub-fleet with the dirty vessel listed, and omits clean fleets and clean vessels unless `--all` is provided

#### Scenario: Deep mode expands grouped fleets
- **GIVEN** a fleet with an included sub-fleet containing three vessels, one of which is out of sync
- **WHEN** the user runs `fleet status --deep`
- **THEN** the output shows a fleet summary line followed by child lines for each vessel in that fleet, showing all vessels when `--all` is passed and only attention-needed vessels otherwise

#### Scenario: Scope by vessel name
- **GIVEN** a fleet with vessels `api` and `web`
- **WHEN** the user runs `fleet status api`
- **THEN** only the `api` vessel is inspected and shown, respecting other flags

#### Scenario: Error on unknown target
- **GIVEN** a fleet where no vessel or included fleet is named `unknown`
- **WHEN** the user runs `fleet status unknown`
- **THEN** Fleet exits with an error listing known vessels and fleet names/paths
