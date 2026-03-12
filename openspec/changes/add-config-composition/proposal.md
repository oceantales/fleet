# Proposal: Config Composition in Muster

## Why

AI coding assistants require per-assistant permission config files
(`opencode.json`, `claude-settings.json`) composed from an abstract
security policy. Today this composition is owned by superskills'
`distribute-security` script, which writes org-level files into each crew
repo's `config/` directory. Fleet then symlinks these files into vessels as
cargo — but it has no ability to add vessel-specific permissions (e.g. extra
bash allows for a deploy vessel, path overrides for an infrastructure repo).

Fleet already knows the vessel topology and computes cross-vessel permissions
during muster. Absorbing the compilation step (abstract policy →
per-assistant config) lets fleet produce per-vessel config files that layer
org-wide baseline + vessel-specific addons + cross-vessel topology into a
single generated output per vessel.

## What Changes

- **Muster reads `config/agents.json` from the crew repo.** This file uses
  the same abstract format as superskills' `security/agents.json` and is the
  org-level security/permission baseline. Fleet expects it to exist in the
  crew repo and warns if missing. Fleet does not ship or maintain this file
  — crew repos own their copy.

- **Muster compiles `agents.json` into per-assistant formats.** The
  OpenCode-native format is deep-merged into an `opencode.json` structure.
  The Claude allow/deny/ask array format is compiled using the same
  translation rules currently in `distribute-security`.

- **Vessels may provide `config/agents.json` addons.** An optional
  `apps/<vessel>/config/agents.json` in the crew repo holds additive
  permission rules in the same abstract format. These are merged on top of
  the org-level baseline during muster.

- **Muster generates per-vessel config files.** For every vessel, muster
  produces `apps/<vessel>/config/opencode.json` and
  `apps/<vessel>/config/claude-settings.json` by merging: org-level baseline
  + vessel addons + cross-vessel topology permissions. These are versioned
  in git.

- **Cargo symlinks point to per-vessel files.** Vessels with or without
  addons all get their own generated config file. The symlink path signals
  whether the vessel has a customised or baseline-only config.

- **Vessels without addons still get a generated file.** The org baseline +
  cross-vessel topology is composed into per-vessel files for all vessels,
  not just those with addons. This makes the output consistent and every
  vessel's config self-contained.

## Capabilities

### New Capabilities

- `config-compilation`: Reading `config/agents.json` from the crew repo,
  compiling it into OpenCode and Claude formats, and generating per-vessel
  config files during muster.
- `vessel-config-addons`: Optional per-vessel `config/agents.json` in the
  crew repo that provides additive permission rules merged on top of the
  org baseline.

### Modified Capabilities

- `fleet`: Muster gains a config compilation step; cargo symlink targets
  change from shared org-level files to per-vessel generated files.

## Impact

- **`src/commands/muster.js`** — New compilation step reads
  `config/agents.json`, compiles per-assistant formats, merges vessel addons
  and topology, writes per-vessel output files, updates cargo symlink
  targets.
- **`src/lib/vessel-permissions.js`** (or new module) — Config compilation
  logic: `agents.json` → OpenCode format, `agents.json` → Claude
  allow/deny/ask arrays.
- **Crew repos** — Must provide `config/agents.json` (currently maintained
  by `distribute-security`; ownership shifts to the crew repo). May
  optionally provide `apps/<vessel>/config/agents.json` for vessel addons.
- **`distribute-security` (superskills)** — Its org-level compilation job
  for fleet-managed repos becomes redundant once fleet handles it. The
  superskills script may continue to exist for non-fleet repos and for
  merging the baseline into crew repos, but fleet no longer depends on it
  having run first.
- **Existing tests** — Muster tests need updating for the new compilation
  step and per-vessel output. Vessel-permissions tests remain valid but the
  merge target changes.
