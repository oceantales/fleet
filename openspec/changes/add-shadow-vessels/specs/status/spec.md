## MODIFIED Requirements

### Requirement: Status Command
The `fleet status` command SHALL summarize vessels grouped by their manifest (root fleet and included sub-fleets). By default it prints one line per fleet showing clean vs. unclean vessel counts; fleets that are entirely clean are omitted unless `-a|--all` is supplied. Fleets whose manifest is the active/root manifest or the home manifest SHALL continue to emit detailed per-vessel lines instead of aggregation; all other included manifests (regardless of path) SHALL be aggregated.

Before repository inspection and aggregation, Fleet SHALL exclude vessels with `shadow: true` from unscoped, sub-fleet-scoped, and manifest-path-scoped status working sets unless `--with-shadow` is supplied. Hidden shadows SHALL NOT contribute to fleet totals or attention counts. `-a|--all` SHALL NOT reveal shadow vessels. `--with-shadow` SHALL admit shadows into the normal status pipeline without changing cleanliness or attention filtering. When the positional argument uniquely names a shadow vessel, Fleet SHALL inspect and show that vessel without requiring `--with-shadow`.

- A fleet line MUST be marked clean when all visible vessels in that manifest are clean/in sync (and rebase-safe when `--show-rebase` is used).
- A fleet line MUST list the visible vessels needing attention when any are unclean/missing/out-of-sync/rebase-needed. The line MUST avoid per-file or per-commit counts.
- When `-a|--all` is provided, clean visible fleet lines SHALL be shown alongside unclean ones.
- Aggregation (one-line fleet summary) SHALL apply to all included sub-fleet manifests except the active/root manifest and the home manifest.

The command MUST support a `--deep` flag that expands fleet entries into grouped sections of their visible vessels.

- In `--deep` mode, fleet lines appear as above followed by child lines for vessels in that fleet.
- Child vessel lines SHALL honor `-a|--all`: show all visible vessels when `--all` is set; otherwise only visible vessels needing attention.

Existing flags (`-a|--all`, `--show-rebase`, `--crew`, `--backlog`) MUST continue to work in combination with grouping, `--deep`, and `--with-shadow`.

Fleet includes MAY provide a `name` alongside `path`; when present, status output MUST prefer the name for the fleet label (falling back to the path when missing).

Fleet status MUST accept an optional single argument that limits scope:

- When the argument matches a vessel name, only that vessel is inspected, including when it is a shadow.
- When the argument matches a sub-fleet (include) name or the path to a manifest (absolute or relative), Fleet inspects only that fleet and its descendants (sub-includes) and their visible vessels.
- When the argument is a path, it MAY point to a directory or directly to a `.fleet.yml`; directories resolve to `<dir>/.fleet.yml`.
- If the argument does not match any vessel or included fleet, Fleet MUST exit with a clear error listing available names/paths.
- Grouping/`--deep`/`--all`/`--with-shadow` semantics continue to apply within the filtered scope.

#### Scenario: Aggregated output hides clean fleets
- **GIVEN** a root fleet with vessels across the root manifest and an included sub-fleet, where one visible sub-fleet vessel is dirty and all other visible vessels are clean
- **WHEN** the user runs `fleet status`
- **THEN** the output shows one line for the sub-fleet with the dirty vessel listed, and omits clean fleets and clean vessels unless `--all` is provided

#### Scenario: Deep mode expands grouped fleets
- **GIVEN** a fleet with an included sub-fleet containing three visible vessels, one of which is out of sync
- **WHEN** the user runs `fleet status --deep`
- **THEN** the output shows a fleet summary line followed by child lines for each visible vessel in that fleet, showing all visible vessels when `--all` is passed and only attention-needed vessels otherwise

#### Scenario: Scope by vessel name
- **GIVEN** a fleet with vessels `api` and `web`
- **WHEN** the user runs `fleet status api`
- **THEN** only the `api` vessel is inspected and shown, respecting other flags

#### Scenario: Error on unknown target
- **GIVEN** a fleet where no vessel or included fleet is named `unknown`
- **WHEN** the user runs `fleet status unknown`
- **THEN** Fleet exits with an error listing known vessels and fleet names/paths

#### Scenario: Default status excludes shadows before aggregation
- **GIVEN** an included fleet with one ordinary clean vessel and one dirty shadow vessel
- **WHEN** the user runs `fleet status --all`
- **THEN** Fleet inspects and counts only the ordinary vessel and does not list or count the shadow vessel

#### Scenario: With-shadow composes with attention filtering
- **GIVEN** a fleet with one dirty shadow vessel and one clean shadow vessel
- **WHEN** the user runs `fleet status --with-shadow`
- **THEN** Fleet shows the dirty shadow vessel but omits the clean shadow vessel

#### Scenario: With-shadow and all reveal every shadow
- **GIVEN** a fleet with clean and attention-needing ordinary and shadow vessels
- **WHEN** the user runs `fleet status --with-shadow --all`
- **THEN** Fleet shows and counts every vessel in the selected scope

#### Scenario: Explicit shadow target is visible
- **GIVEN** a fleet containing a shadow vessel named `support-index`
- **WHEN** the user runs `fleet status support-index`
- **THEN** Fleet inspects and shows only `support-index` without requiring `--with-shadow`

#### Scenario: Fleet scope still hides shadows
- **GIVEN** an included fleet containing ordinary and shadow vessels
- **WHEN** the user scopes status to that fleet without `--with-shadow`
- **THEN** Fleet inspects and reports only ordinary vessels in that fleet and its descendants
