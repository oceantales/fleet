# Tasks: Vessel-Agnostic `agents_md` with `{vessel}` Placeholder

## 1. Placeholder validation and resolution

**Files:** `src/lib/config.js`, `src/lib/paths.js`

- [x] 1.1 Extract the `{vessel}` segment validation currently inlined for
      `writable_paths` (`src/lib/config.js:334-338`) into a reusable validator, and
      apply it to fleet-level `agents_md` and `claude_md`.
- [x] 1.2 Resolve fleet-level `agents_md` / `claude_md` to an absolute path while
      preserving the literal `{vessel}` segment.
- [x] 1.3 Reject vessel-level `agents_md` / `claude_md` containing `{vessel}` with a
      configuration error naming the vessel.
- [x] 1.4 Add an `expandVesselPlaceholder(pathValue, vesselName)` helper next to
      `expandBlockSource()` in `src/lib/paths.js`.

## 2. Per-vessel substitution

**File:** `src/lib/crew.js`

- [x] 2.1 Substitute `{vessel}` in `resolveCrewForVessel()` when falling back to the
      fleet-level `agents_md` / `claude_md`, using the new helper.
- [x] 2.2 Thread the vessel name into `resolveCrewForVessel()` — it currently takes
      `(fleetCrew, vesselCrew, assistants)` and has no access to the name.
- [x] 2.3 Update every `resolveCrewForVessel()` call site. The actual callers are
      `src/commands/muster.js` (3), `src/commands/status.js` (1) and
      `src/commands/logbooks.js` (2) — `acquire.js` and `crew-init.js` do not call it.

## 3. Crew root derivation

**Files:** `src/lib/crew.js`, `src/commands/muster.js`

- [x] 3.1 Remove the `agents_md` branch from `deriveCrewRootFromConfiguredPaths()`
      (`src/lib/crew.js:152`) so the root comes only from the
      `agents`/`commands`/`skills` conventions and the `config/` cargo source.
- [x] 3.2 `composeVesselConfigs()` (`src/commands/muster.js:735`): gate on a derivable
      crew root plus a readable `config/agents.json`, not on `agents_md`.
- [x] 3.3 `ensureVesselAgentsMdSource()` (`src/commands/muster.js:1550`): derive the
      crew root the same way, fixing the silent `--fit-out` no-op when fleet-level
      `agents_md` is unset.
- [x] 3.4 Update the muster hint that tells the user to set `agents_md` to enable
      config composition (`src/commands/muster.js:1763`) — the condition no longer
      applies.
- [x] 3.5 Confirm `deriveAgentsMdPaths()` and `buildFleetTopologyBlock()` need no
      further change; both were moved onto the helper by the preceding bugfix.

## 4. Mandatory per-vessel file

**File:** `src/commands/muster.js`

- [x] 4.1 Remove the early return in `applyCrewInitVesselConventions()`
      (`src/commands/muster.js:273`) that excludes the crew vessel from the
      `apps/{vessel}/AGENTS.md` convention.
- [x] 4.2 Warn once per muster run when fleet-level `agents_md` is set without
      `{vessel}`, and ignore the value instead of symlinking it into vessel roots.
- [x] 4.3 Verify the existing `agents_md source missing` warning still fires and that
      no symlink is created for a missing file.

## 5. Tests

**Files:** `test/config.test.js`, `test/crew-config.test.js`, `test/muster.test.js`

- [x] 5.1 `{vessel}` substitution for two vessels from one fleet-level declaration.
- [x] 5.2 Vessel-level `agents_md` overrides the template.
- [x] 5.3 Partial-segment `{vessel}` rejected with a configuration error.
- [x] 5.4 Vessel-level `{vessel}` rejected.
- [x] 5.5 Crew root derived with no `agents_md` present at either level.
- [x] 5.6 Config composition enabled with no `agents_md`.
- [x] 5.7 `--fit-out` creates the stub with no `agents_md`.
- [x] 5.8 Crew vessel receives `apps/<crew-vessel>/AGENTS.md` by convention.
- [x] 5.9 Non-templated fleet-level `agents_md` warns and produces no vessel symlink.

## 6. Documentation

**File:** `doc/guides/crew-provisioning.md`

- [x] 6.1 Document `{vessel}` in the crew config reference (line 18 area) and show the
      templated form in the example manifest (line 103 area).
- [x] 6.2 Rewrite the config-composition enable-signal sentence (line 49) to reference
      the derived crew root.
- [x] 6.3 Rewrite the `writable_paths` anchor sentence (line 109), which currently
      defines the crew root as `dirname(agents_md)`.
- [x] 6.4 Update the `--fit-out` sentence (line 41) now that it works without
      fleet-level `agents_md`.

## 7. Verification

- [x] 7.1 `npm test` passes.
- [x] 7.2 Dry-run muster against a fleet with a non-templated fleet-level `agents_md`:
      the obsolete warning fires, no vessel loses its file, and no path nesting occurs.
- [x] 7.3 Dry-run muster against a fleet with no fleet-level `agents_md` at all:
      confirm crew root, config composition, and `--fit-out` all resolve.
- [x] 7.4 Dry-run muster against a many-vessel manifest to exercise substitution and
      the crew-vessel convention.
- [x] 7.5 Collapse the repeated per-vessel `agents_md` entries in a real manifest to
      one fleet-level `agents_md: agents/apps/{vessel}/AGENTS.md`; confirm the resolved
      paths are byte-identical for every vessel before and after, and that the
      follow-up muster reports every render `in sync`.
