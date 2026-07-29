## ADDED Requirements

### Requirement: Scalar and array crew sources

Fleet SHALL accept either a non-empty string path or an array of non-empty string paths for fleet-level and vessel-level `crew.agents`, `crew.commands`, `crew.skills`, and `crew.plugins`. A string path SHALL behave exactly like a one-entry array and SHALL NOT produce a deprecation warning.

#### Scenario: Existing scalar assignment remains valid

- **WHEN** a manifest defines `crew.agents: agents/agents/`
- **THEN** Fleet SHALL load and provision that directory as the sole agent source without a deprecation warning

#### Scenario: Multiple sources for every crew asset kind

- **WHEN** a manifest defines two source paths for each of `agents`, `commands`, `skills`, and `plugins`
- **THEN** Fleet SHALL load every path in declaration order and make assets from every source available for provisioning

### Requirement: Conventional crew-repo layers

For each configured fleet-level directory source, Fleet SHALL treat the source parent as a crew-repo root for that asset kind. The effective source order SHALL interleave the configured source followed by `<root>/apps/<vessel>/<kind>` when that conventional vessel directory exists. Fleet SHALL preserve configured repo order, append explicit vessel-level sources after all derived fleet layers, and deduplicate exact paths without changing their last effective position.

#### Scenario: Shared and fleet repos contribute global and vessel assets

- **WHEN** `crew.skills` lists `agents-hub/skills/` followed by `agents/skills/` and both repos contain an `apps/api/skills/` directory
- **THEN** Fleet SHALL resolve the effective API skill sources as `agents-hub/skills/`, `agents-hub/apps/api/skills/`, `agents/skills/`, and `agents/apps/api/skills/` in that order

#### Scenario: Missing conventional overlay is optional

- **WHEN** a configured crew repo does not contain `apps/api/commands/`
- **THEN** Fleet SHALL continue with that repo's configured command source without warning that the derived overlay is missing

#### Scenario: Explicit vessel source remains most specific

- **WHEN** derived fleet layers and an explicit vessel source contain a skill directory with the same name
- **THEN** muster SHALL provision that skill from the explicit vessel source

### Requirement: Ordered target collision precedence

Fleet SHALL apply effective crew source layers from general to specific. A candidate from a later source SHALL replace a candidate from an earlier source when both map to the same provisioned target.

For agents and commands, collision identity SHALL be the assistant-specific final target path after filename routing. For skills and plugins, collision identity SHALL be the assistant-specific target directory derived from the asset directory name.

#### Scenario: Fleet-specific source overrides shared hub source

- **WHEN** `crew.agents` lists `agents-hub/agents/` followed by `agents/agents/` and both contain an agent that maps to `.opencode/agents/reviewer.md`
- **THEN** muster SHALL provision `.opencode/agents/reviewer.md` from `agents/agents/`

#### Scenario: Non-conflicting assets from all layers are provisioned

- **WHEN** shared and fleet-specific source directories contain assets with distinct provisioned targets
- **THEN** muster SHALL provision assets from both source directories

#### Scenario: Later plugin source wins

- **WHEN** two vessel-effective plugin sources contain plugin directories with the same name
- **THEN** muster SHALL provision the plugin from the later effective source

### Requirement: Conventional vessel AGENTS.md selection

Fleet SHALL treat fleet-level `agents_md` as a crew-root and config-composition anchor, not as a fallback document for ordinary vessels. An explicit vessel-level `agents_md` SHALL remain authoritative. Otherwise Fleet SHALL select the last existing `<crew-root>/apps/<vessel>/AGENTS.md` candidate from the ordered crew roots derived from fleet-level agent sources and the fleet-level `agents_md` anchor. If no app-specific candidate exists, ordinary muster SHALL NOT link the crew-root AGENTS.md into that vessel. With `--fit-out`, muster SHALL create and select `apps/<vessel>/AGENTS.md` in the last crew root.

#### Scenario: Fleet-specific app AGENTS wins over shared hub

- **WHEN** both the shared hub and fleet-specific crew repo contain `apps/api/AGENTS.md`
- **THEN** muster SHALL link the API vessel to the fleet-specific repo's app AGENTS file

#### Scenario: Earlier existing app AGENTS is used

- **WHEN** the shared hub contains `apps/api/AGENTS.md` and the later fleet-specific crew repo does not
- **THEN** muster SHALL link the API vessel to the shared hub's app AGENTS file

#### Scenario: Crew-root AGENTS is not a fallback

- **WHEN** no crew repo contains `apps/api/AGENTS.md` but a crew root contains `AGENTS.md`
- **THEN** ordinary muster SHALL NOT link the root AGENTS file into the API vessel

#### Scenario: Fit-out uses the most specific crew repo

- **WHEN** no conventional app AGENTS file exists and the user runs `fleet crew muster --fit-out`
- **THEN** Fleet SHALL create and select `apps/<vessel>/AGENTS.md` in the last configured crew repo

#### Scenario: Explicit vessel AGENTS path overrides convention

- **WHEN** a vessel explicitly configures `crew.agents_md`
- **THEN** muster SHALL use that path instead of any conventional app AGENTS candidate

### Requirement: Consistent effective crew resolution

Muster and `fleet status --crew` SHALL use the same effective crew source resolver, including conventional directory overlays and a host-specific AGENTS source selected by block injection. Fleet crew init SHALL NOT write vessel-level keys whose values are supplied by convention.

#### Scenario: Status recognizes conventionally mustered AGENTS

- **WHEN** muster links a vessel AGENTS.md from a conventional app-specific host file
- **THEN** `fleet status --crew` SHALL evaluate that same source and SHALL NOT report the link stale solely because the manifest omits vessel `agents_md`

#### Scenario: Crew init omits conventional vessel keys

- **WHEN** `fleet crew init` scaffolds a conventional crew repo for existing vessels
- **THEN** the resulting manifest SHALL rely on derived app overlays instead of adding vessel-level `agents`, `commands`, `skills`, `plugins`, or `agents_md` values

### Requirement: Redundant crew configuration guidance

Fleet SHALL identify a vessel crew key as redundant only when its complete normalized value exactly equals the conventional value that would apply if the key were omitted. `fleet status` and `fleet crew muster` SHALL each emit one aggregated cleanup notice listing redundant vessel keys. Fleet SHALL NOT automatically remove those keys or flag custom and partially conventional values as redundant.

#### Scenario: Exact conventional value is reported

- **WHEN** vessel `api` explicitly declares `agents_md: agents/apps/api/AGENTS.md` and that is the selected conventional value
- **THEN** status and muster SHALL include `api` and `agents_md` in aggregated cleanup guidance

#### Scenario: Custom source list is not reported

- **WHEN** a vessel source list contains a conventional path plus a custom path
- **THEN** Fleet SHALL NOT report that key as redundant

### Requirement: Multiple crew vessels are operation prerequisites

Fleet SHALL identify every configured crew repository that is also a vessel and prioritize all such crew vessels before other vessels during checkout and update.

#### Scenario: Shared and fleet crew vessels are prioritized

- **WHEN** fleet crew sources reference both `agents-hub` and `agents` vessel roots
- **THEN** checkout and update SHALL process both crew vessels before ordinary vessels

### Requirement: Crew override visibility

`fleet crew muster` SHALL report each cross-source override applied during candidate selection. The report SHALL identify the vessel, provisioned target, replaced source, and winning source. An override SHALL be informational and SHALL NOT by itself cause a non-zero exit status.

#### Scenario: Muster reports a layered override

- **WHEN** a later command source replaces a command from an earlier source for the same provisioned target
- **THEN** muster SHALL print one concise override entry containing the vessel, target, earlier source, and later source and SHALL continue provisioning

#### Scenario: Muster has no override noise without collisions

- **WHEN** no assets from different source directories map to the same target
- **THEN** muster SHALL NOT print crew source override entries
