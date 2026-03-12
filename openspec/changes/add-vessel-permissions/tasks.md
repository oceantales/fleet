# Tasks: Cross-Vessel Permissions in Muster

## 1. Extend crew config parser

- [x] 1.1 Add `normalizeCoupled()` helper to `src/lib/config.js` that
  validates the `coupled` field: must be an array of arrays with 2+ vessel
  names each. Groups of N names are expanded into all N*(N-1)/2 pairs.
  Rejects duplicates within a group. Raise `FleetConfigError` on invalid
  format.
- [x] 1.2 Integrate `normalizeCoupled()` into `normalizeCrewRaw()` for both
  fleet-level and vessel-level crew parsing. Store as `coupled` on the raw
  crew object (default: `[]`).
- [x] 1.3 Add `coupled` to `resolveCrewPaths()` (pass-through, no path
  resolution needed — values are vessel names, not paths).
- [x] 1.4 Warn (do not fail) if a coupled pair references a vessel name not
  present in the manifest. Log:
  `[warn] coupled pair references unknown vessel "<name>"`.

## 2. Extend crew resolution

- [x] 2.1 Add `mergeCoupled()` to `src/lib/crew.js` that unions fleet-level
  and vessel-level coupled pairs (deduplicated by sorted pair).
- [x] 2.2 Include `coupled` in `resolveCrewForVessel()` output.

## 3. Implement fleet folder validation

- [x] 3.1 Add `isInsideFleetRoot(vesselTarget, manifestDir)` helper to
  `src/lib/manifest.js` (or `paths.js`). Uses the target path as given
  (not realpath) so symlinks inside the fleet tree are treated as inside.
- [x] 3.2 In the muster permission injection step, check each vessel target
  against the fleet root. Log a warning for outlier vessels and exclude them
  from permission entries.

## 4. Implement vessel permission computation

- [x] 4.1 Create `src/lib/vessel-permissions.js` with:
  - `computeVesselPermissions(vessels, coupled, manifestDir)` → returns
    `{ opencode: { external_directory, edit }, claude: { allow, deny } }`.
  - For each in-tree vessel pair, compute relative path via
    `path.relative()`.
  - Emit `external_directory: {"../<name>/**": "allow"}` for every
    in-tree vessel.
  - Compute the coupled set (flatten all coupled pairs into a Set of
    vessel names).
  - Emit `edit: {"../<name>/**": "deny"}` for every vessel NOT in the
    coupled set.
  - Emit Claude `allow`/`deny` arrays: `Read(../<name>/**)` for all;
    `Edit`/`Write`/`MultiEdit` in `allow` for coupled, in `deny` for
    non-coupled.
- [x] 4.2 Export `deepMergePermissions(existing, computed)` helper that
  merges at the key level (same semantics as `distribute-security`):
  object keys are merged, arrays are union-deduplicated.

## 5. Integrate permission injection into muster

- [x] 5.1 Add `injectVesselPermissions()` to `src/commands/muster.js`.
  Called once before the per-vessel loop (permissions are org-wide, written
  to shared cargo sources).
  - Resolve cargo source paths for `opencode` and `claude_settings` from
    the fleet-level crew config.
  - Read existing JSON, deep-merge computed entries, write back.
  - In `--dry-run` mode: log planned entries, do not write.
- [x] 5.2 Call `injectVesselPermissions()` from `musterVessels()` before
  the vessel iteration loop.
- [x] 5.3 Add permission injection counts to the muster summary output
  (e.g. `permissions_injected=12`).

## 6. Tests for crew config parsing

- [x] 6.1 Valid `coupled` array parses correctly (fleet-level and
  vessel-level).
- [x] 6.2 Invalid `coupled` formats raise `FleetConfigError`:
  single-element array, non-string elements, duplicate names within a group.
- [x] 6.3 Unknown vessel name in coupled pair emits warning (not error).
- [x] 6.4 Vessel-level coupled pairs merge with fleet-level (union,
  deduplicated).
- [x] 6.5 Missing `coupled` field defaults to empty array.
- [x] 6.6 Coupled group of 3+ names expands to all pairs.
- [x] 6.7 Coupled group with duplicate names raises `FleetConfigError`.

## 7. Tests for vessel permission computation

- [x] 7.1 All sibling vessels get `external_directory` allows.
- [x] 7.2 Non-coupled vessels get `edit: deny`; coupled vessels do not.
- [x] 7.3 No `coupled` key → all vessels get `edit: deny`.
- [x] 7.4 Outlier vessels (outside fleet root) are excluded from entries.
- [x] 7.5 Relative paths are correct for standard siblings (`../name`)
  and non-standard layouts.
- [x] 7.6 Claude format: `Read` in allow for all; `Edit`/`Write`/`MultiEdit`
  in allow for coupled, in deny for non-coupled.
- [x] 7.7 Idempotency: computing twice with same input produces identical
  output.

## 8. Tests for muster integration

- [x] 8.1 Muster writes vessel permission entries into cargo
  `config/opencode.json`.
- [x] 8.2 Muster writes vessel permission entries into cargo
  `config/claude-settings.json`.
- [x] 8.3 Existing entries in cargo files are preserved (deep-merge).
- [x] 8.4 `--dry-run` logs planned entries without modifying files.
- [x] 8.5 Missing cargo source paths are handled gracefully (warn, skip).
- [x] 8.6 Muster with no vessels still works (no permission entries
  generated).

## 9. Documentation

- [x] 9.1 Update fleet `README.md` with `crew.coupled` configuration
  reference and fleet folder convention.
- [ ] 9.2 Verify `doc/security-and-context-distribution.md` in superskills
  matches the implemented behaviour (already drafted — review after
  implementation).
