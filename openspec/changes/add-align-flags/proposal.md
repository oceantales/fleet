## Why

After a fleet moves repositories to a new Git host, updating `remote:` values in the manifest does not update the already-cloned vessels. Operators must currently reflag each vessel individually, which is slow and easy to apply inconsistently across a large fleet.

## What Changes

- Add the opt-in `fleet update --align-flags` workflow to align each checked-out vessel's local `origin` URLs with the manifest-declared home port before the normal update flow.
- Add `--dry-run` to preview prospective reflagging and `--yes` to bypass the interactive confirmation.
- Report mismatches, aligned vessels, skipped vessels, and individual Git errors without preventing remaining vessels from being processed.
- Preserve the existing behavior of `fleet update` when `--align-flags` is absent.

## Capabilities

### New Capabilities

- `flag-alignment`: Align the local fetch and explicitly configured push URLs for a fleet vessel's `origin` remote to its manifest remote in a safe, reviewable batch workflow.

### Modified Capabilities

- `fleet`: Extend the update command with opt-in flag alignment while preserving the existing fetch and rebase behavior.

## Impact

- Affected code: CLI argument parsing and help text, the update command, and Git-command helpers.
- Affected documentation: README and Fleet command reference.
- Affected tests: update-command integration coverage and CLI help/argument coverage.
- No manifest schema, external API, or runtime dependency changes.
