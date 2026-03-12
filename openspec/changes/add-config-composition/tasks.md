# Tasks: Config Composition in Muster

## 1. Create config compiler module

- [x] 1.1 Create `src/lib/config-compiler.js` with `compileToOpencode(agentsJson)`
  that wraps abstract permission entries under `{ permission: { ... } }`.
  Object entries (`read`, `edit`, `bash`, `external_directory`) nested as-is;
  scalar entries (`webfetch`, `doom_loop`, etc.) set directly. Add the
  OpenCode `$schema` key.
- [x] 1.2 Add `compileToClaude(agentsJson)` that translates abstract format
  to `{ permissions: { allow: [], deny: [], ask: [] } }` using
  distribute-security conventions:
  - `bash: "git status*": "allow"` → `Bash(git status:*)`
  - `read: "*.env": "deny"` → `Read(./**/*.env)`
  - `edit: "*.env": "deny"` → `Edit(./**/*.env)`, `Write(./**/*.env)`,
    `MultiEdit(./**/*.env)`
  - Skip global defaults (`"*": "allow"` etc.)
- [x] 1.3 Add `mergeAgentsJson(base, addon)` that deep-merges two
  `agents.json`-format objects. Object values: keys merged, addon wins on
  conflict. Scalar values: addon replaces base. Omitted keys in addon do
  not remove base keys.

## 2. Resolve base config path from crew config

- [x] 2.1 Add logic to `musterVessels()` to derive the crew repo root from
  the fleet-level crew config (same approach as `injectBlocks` uses:
  `path.dirname(fleetCrew.agents_md)`).
- [x] 2.2 Read `<crewRepoRoot>/config/agents.json`. If missing, log
  `[warn] config/agents.json not found in crew repo; skipping config
  composition` and skip the composition step entirely (fallback to existing
  cargo symlink behaviour).
- [x] 2.3 Parse the JSON. If invalid, log a warning and skip composition.

## 3. Read vessel-level addon configs

- [x] 3.1 For each vessel, check for
  `<crewRepoRoot>/apps/<vessel.name>/config/agents.json`.
- [x] 3.2 If present, read and parse. If invalid JSON, log a warning and
  skip the addon for that vessel.
- [x] 3.3 Store parsed addon per vessel name for use in the composition step.

## 4. Compose and generate per-vessel config files

- [x] 4.1 For each vessel:
  1. Deep-merge org baseline + vessel addon (if any) → merged abstract config
  2. Compile merged config → OpenCode format
  3. Compile merged config → Claude format
  4. Deep-merge cross-vessel topology permissions on top of each
  5. Write `apps/<vessel.name>/config/opencode.json`
  6. Write `apps/<vessel.name>/config/claude-settings.json`
- [x] 4.2 Create `apps/<vessel.name>/config/` directory if it doesn't exist.
- [x] 4.3 In `--dry-run` mode: log planned file generation with entry counts
  but don't write files.

## 5. Update cargo symlink targets

- [x] 5.1 After generating per-vessel files, update the cargo symlink step
  to point `opencode` cargo at `apps/<vessel.name>/config/opencode.json`
  and `claude_settings` cargo at
  `apps/<vessel.name>/config/claude-settings.json` instead of the org-level
  files.
- [x] 5.2 When config composition is skipped (no `config/agents.json`),
  preserve the existing cargo symlink targets (org-level files).

## 6. Remove existing permission injection into shared cargo

- [x] 6.1 The current `injectVesselPermissions()` writes cross-vessel
  topology into org-level cargo source files. Refactor this: topology
  permissions are now merged into per-vessel output files (step 4.1.4)
  instead of mutating shared cargo sources. Remove the shared-file mutation
  when composition is active.
- [x] 6.2 Keep the existing `injectVesselPermissions()` as fallback when
  config composition is skipped.

## 7. Tests for config compiler

- [x] 7.1 `compileToOpencode` wraps object entries under `permission.*`.
- [x] 7.2 `compileToOpencode` handles scalar entries (`webfetch`, etc.).
- [x] 7.3 `compileToClaude` translates bash rules to `Bash(cmd:*)` format.
- [x] 7.4 `compileToClaude` translates read rules to `Read(./**/*.ext)`.
- [x] 7.5 `compileToClaude` translates edit rules to `Edit`, `Write`,
  `MultiEdit` triplets.
- [x] 7.6 `compileToClaude` skips global defaults (`"*": "allow"`).
- [x] 7.7 `mergeAgentsJson` merges object entries (addon wins on conflict).
- [x] 7.8 `mergeAgentsJson` replaces scalar entries.
- [x] 7.9 `mergeAgentsJson` preserves base keys omitted by addon.
- [x] 7.10 `mergeAgentsJson` handles empty or missing addon gracefully.

## 8. Tests for muster config composition

- [x] 8.1 Muster with `config/agents.json` generates per-vessel
  `opencode.json` for all vessels.
- [x] 8.2 Muster with `config/agents.json` generates per-vessel
  `claude-settings.json` for all vessels.
- [x] 8.3 Vessel with addon merges additional rules into its output.
- [x] 8.4 Vessel without addon gets baseline + topology only.
- [x] 8.5 Cross-vessel topology entries appear in per-vessel output.
- [x] 8.6 Cargo symlinks point to per-vessel files.
- [x] 8.7 Missing `config/agents.json` falls back to existing behaviour.
- [x] 8.8 Invalid `config/agents.json` warns and falls back.
- [x] 8.9 Invalid vessel addon warns and uses baseline only.
- [x] 8.10 `--dry-run` logs planned generation without writing files.
- [x] 8.11 Composition is idempotent (running twice produces same output).

## 9. Documentation

- [x] 9.1 Update fleet README.md with `config/agents.json` documentation
  and vessel addon config reference.
- [ ] 9.2 Update `doc/security-and-context-distribution.md` in superskills
  to reflect fleet's new compilation role (or note it for manual update).
