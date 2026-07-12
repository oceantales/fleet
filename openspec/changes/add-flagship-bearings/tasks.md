# Tasks: Add Flagship Bearings

## Designation (reuses existing hierarchy)

- [x] Confirm the existing `flagship:` loader/hierarchy (from `add-vessel-flagship`) exposes content-hub's direct flagship reference; no new manifest attribute
- [x] Unit tests: content-hub with a flagship reference, without one, and with an unknown reference

## Flagship Bearings Command

- [x] Implement `fleet flagship bearings` (no arguments; new `flagship` command group), consulting only this fleet's manifest and content-hub's direct `flagship:` reference
- [x] Resolve `mode`: `split` when a vessel named `content-hub` exists, else `legacy` with null roots
- [x] Emit JSON on stdout: `mode`, `base_root`, `overlay_root`, `flagship_vessel` — absolute paths; `overlay_root`/`flagship_vessel` null when content-hub declares no flagship (base-only fleet)
- [x] Fail closed on invalid topology: content-hub's `flagship:` referencing a vessel absent from the manifest → non-zero exit (hard error for bearings, even though the loader only warns)
- [x] Unit/integration tests for all four scenarios (sphere fleet, legacy, base-only, unknown-reference error)

## FLEET Block Topology Injection

- [x] Support topology values (agents/crew repo, content-hub base path, flagship vessel) in the FLEET block content during `fleet crew muster`
- [x] Omit content-hub/flagship claims when the fleet has no content-hub vessel
- [x] Integration test: mustered vessel's AGENTS.md FLEET block names the topology

## Documentation

- [x] Document the content-hub `flagship:` convention and `fleet flagship bearings` in the CLI docs/README (cross-referencing the vessel-flagship hierarchy section)
- [x] Note the consumer contract pinned by superskills `content-overlay-schema` (JSON keys, error exits) and keep it stable
