# Proposal: Cross-Vessel Permissions in Muster

## Why

AI coding assistants (OpenCode, Claude) running inside a fleet vessel cannot
read or write files in sibling vessel repositories without explicit
`external_directory` permission grants. Today these grants are hand-written
per-org using env-var patterns (e.g. `{env:IA_ARCHITECTURE_DIR}/apps/**`),
which is fragile, not portable across machines, and provides no read vs write
distinction. Fleet already knows the complete vessel topology from its
manifest — it should derive cross-vessel permissions automatically.

## What Changes

- **Convention: all fleet vessels can read each other (zero config).** During
  `fleet crew muster`, muster computes relative paths between all vessels in
  the manifest and injects `external_directory` allows into the cargo source
  `config/opencode.json` and `config/claude-settings.json`. No new
  configuration is required — the vessel list in `.fleet.yml` IS the
  read-access list.

- **Configuration: tightly coupled vessels can write to each other.** A new
  `crew.coupled` field declares pairs or groups of vessels that need
  bidirectional write access. Each entry is an array of 2 or more vessel
  names; groups of N are expanded into all N*(N-1)/2 pairs internally.
  Non-coupled vessels get `edit: deny` entries for their sibling paths
  (read-only). Coupled vessels have no edit deny, so the existing `edit: *:
  allow` baseline covers writes.

- **Fleet folder convention enforcement.** Muster validates that all vessel
  targets resolve to paths inside the fleet root directory and warns if a
  target is outside the tree. This ensures relative paths between vessels
  (e.g. `../core`) are consistent regardless of which machine the fleet is
  cloned on.

- **Cargo source modification.** Muster gains a new pre-symlink step that
  deep-merges computed permission entries into cargo source JSON files. This
  follows the same deep-merge semantics used by `distribute-security` and
  runs after it, so the security baseline is preserved and vessel entries are
  additive.

## Capabilities

### New Capabilities

- `vessel-read-permissions`: Auto-generation of `external_directory` allows
  for all fleet vessels, injected into cargo opencode.json and
  claude-settings.json during muster.
- `vessel-write-coupling`: `crew.coupled` pairs and groups declaration
  (arrays of 2+ vessel names, groups expanded to all pairs) and generation
  of `edit: deny` entries for non-coupled vessels, enabling read vs
  read+write distinction.
- `fleet-folder-validation`: Validation that vessel targets reside inside the
  fleet root directory, with warnings for outlier paths.

### Modified Capabilities

- `fleet`: Muster gains a pre-symlink permission injection step and the crew
  config schema gains a `coupled` field.

## Impact

- **`src/commands/muster.js`** — New `injectVesselPermissions()` step before
  per-vessel symlink distribution. Reads and deep-merges into cargo source
  JSON files.
- **`src/lib/crew.js`** — Parse and merge `coupled` in
  `resolveCrewForVessel`.
- **`src/lib/config.js`** — Validate `coupled` schema (array of arrays with
  2+ vessel names; groups expanded to pairs). Validate vessel targets are
  inside fleet root.
- **`config/opencode.json`** (in org crew repos) — Will contain
  auto-generated `external_directory` and `edit` entries after muster runs.
  Hand-written env-var patterns (e.g. `{env:IA_ARCHITECTURE_DIR}/apps/**`)
  become redundant and can be removed.
- **`config/claude-settings.json`** (in org crew repos) — Will contain
  auto-generated `Read`/`Edit`/`Write` entries for vessel paths.
- **Downstream orgs** — Org `.fleet.yml` files need `coupled` entries added
  for repos that require write access. Outlier vessel targets should be
  migrated to symlinks inside the fleet tree.
