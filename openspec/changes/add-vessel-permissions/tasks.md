# Tasks: Cross-Vessel Permissions in Muster

## 1. Extend crew config parser

- [ ] 1.1 Add `normalizeCoupled()` helper to `src/lib/config.js` that
  validates the `coupled` field: must be an array of 2-element arrays,
  each containing distinct string vessel names matching `SAFE_IDENTIFIER_PATTERN`.
  Raise `FleetConfigError` on invalid format.
- [ ] 1.2 Integrate `normalizeCoupled()` into `normalizeCrewRaw()` for both
  fleet-level and vessel-level crew parsing. Store as `coupled` on the raw
  crew object (default: `[]`).
- [ ] 1.3 Add `coupled` to `resolveCrewPaths()` (pass-through, no path
  resolution needed — values are vessel names, not paths).
- [ ] 1.4 Warn (do not fail) if a coupled pair references a vessel name not
  present in the manifest. Log:
  `[warn] coupled pair references unknown vessel "<name>"`.

## 2. Extend crew resolution

- [ ] 2.1 Add `mergeCoupled()` to `src/lib/crew.js` that unions fleet-level
  and vessel-level coupled pairs (deduplicated by sorted pair).
- [ ] 2.2 Include `coupled` in `resolveCrewForVessel()` output.

## 3. Implement fleet folder validation

- [ ] 3.1 Add `isInsideFleetRoot(vesselTarget, manifestDir)` helper to
  `src/lib/manifest.js` (or `paths.js`). Uses the target path as given
  (not realpath) so symlinks inside the fleet tree are treated as inside.
- [ ] 3.2 In the muster permission injection step, check each vessel target
  against the fleet root. Log a warning for outlier vessels and exclude them
  from permission entries.

## 4. Implement vessel permission computation

- [ ] 4.1 Create `src/lib/vessel-permissions.js` with:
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
- [ ] 4.2 Export `deepMergePermissions(existing, computed)` helper that
  merges at the key level (same semantics as `distribute-security`):
  object keys are merged, arrays are union-deduplicated.

## 5. Integrate permission injection into muster

- [ ] 5.1 Add `injectVesselPermissions()` to `src/commands/muster.js`.
  Called once before the per-vessel loop (permissions are org-wide, written
  to shared cargo sources).
  - Resolve cargo source paths for `opencode` and `claude_settings` from
    the fleet-level crew config.
  - Read existing JSON, deep-merge computed entries, write back.
  - In `--dry-run` mode: log planned entries, do not write.
- [ ] 5.2 Call `injectVesselPermissions()` from `musterVessels()` before
  the vessel iteration loop.
- [ ] 5.3 Add permission injection counts to the muster summary output
  (e.g. `permissions_injected=12`).

## 6. Tests for crew config parsing

- [ ] 6.1 Valid `coupled` array parses correctly (fleet-level and
  vessel-level).
- [ ] 6.2 Invalid `coupled` formats raise `FleetConfigError`:
  single-element array, non-string elements, duplicate pair members.
- [ ] 6.3 Unknown vessel name in coupled pair emits warning (not error).
- [ ] 6.4 Vessel-level coupled pairs merge with fleet-level (union,
  deduplicated).
- [ ] 6.5 Missing `coupled` field defaults to empty array.

## 7. Tests for vessel permission computation

- [ ] 7.1 All sibling vessels get `external_directory` allows.
- [ ] 7.2 Non-coupled vessels get `edit: deny`; coupled vessels do not.
- [ ] 7.3 No `coupled` key → all vessels get `edit: deny`.
- [ ] 7.4 Outlier vessels (outside fleet root) are excluded from entries.
- [ ] 7.5 Relative paths are correct for standard siblings (`../name`)
  and non-standard layouts.
- [ ] 7.6 Claude format: `Read` in allow for all; `Edit`/`Write`/`MultiEdit`
  in allow for coupled, in deny for non-coupled.
- [ ] 7.7 Idempotency: computing twice with same input produces identical
  output.

## 8. Tests for muster integration

- [ ] 8.1 Muster writes vessel permission entries into cargo
  `config/opencode.json`.
- [ ] 8.2 Muster writes vessel permission entries into cargo
  `config/claude-settings.json`.
- [ ] 8.3 Existing entries in cargo files are preserved (deep-merge).
- [ ] 8.4 `--dry-run` logs planned entries without modifying files.
- [ ] 8.5 Missing cargo source paths are handled gracefully (warn, skip).
- [ ] 8.6 Muster with no vessels still works (no permission entries
  generated).

## 9. Documentation

- [ ] 9.1 Update fleet `README.md` with `crew.coupled` configuration
  reference and fleet folder convention.
- [ ] 9.2 Verify `doc/security-and-context-distribution.md` in superskills
  matches the implemented behaviour (already drafted — review after
  implementation).
