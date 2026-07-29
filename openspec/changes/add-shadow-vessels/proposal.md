## Why

Large fleets can contain supporting repositories that must follow normal fleet operations but add noise to everyday status views. Fleet needs a first-class shadow classification that keeps those vessels operationally attached while folding them away from the main CLI and planned UI overview.

## What Changes

- Add an optional strict boolean `shadow` field to vessel manifest entries, defaulting to `false`.
- Hide shadow vessels from unscoped and fleet-scoped `fleet status` output and aggregation, including `--all` output.
- Add `--with-shadow` to admit shadows into the existing status filtering pipeline; explicitly naming a shadow vessel also reveals it.
- Keep shadow vessels fully included in checkout, update, push, muster, and all other non-status behavior.
- Extend CLI help, manifest documentation, and status tests for shadow behavior.
- Update the Fleet UI v3 concept with a conditional `Shadow Fleet (N)` control leading to a separate shadow register and back navigation; UI implementation remains out of scope.

## Capabilities

### New Capabilities

- `shadow-vessels`: Defines vessel classification, validation, operational invariants, and the planned Shadow Fleet UI presentation.

### Modified Capabilities

- `status`: Excludes shadows from ordinary status scope and aggregation while defining `--with-shadow` and explicit-target behavior.
- `status-output-controls`: Clarifies that `--all` expands attention filtering but does not reveal shadow vessels without `--with-shadow`.

## Impact

- Manifest parsing and in-memory vessel models in `src/lib/config.js`.
- Status argument parsing, scoping, aggregation, help, and tests in `src/cli.js` and `src/commands/status.js`.
- Manifest and command documentation in `README.md` and the Fleet UI v3 concept in `doc/features/fleet-ui/v3-concept.md`.
- No new runtime dependency, storage migration, or change to non-status fleet commands.
- Implementation should apply the `code-security` skill when extending validation of manifest-controlled input.
