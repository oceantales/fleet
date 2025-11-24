## Why
Teams work with both remote repositories they haven’t cloned yet and existing local clones. A single command to acquire either source keeps the UX simple and aligned with the fleet metaphor.

## What Changes
- Add a unified `fleet acquire <remote|path>` command that acquires a vessel from a remote hub or an existing local repo path.
- Remove the separate `add`/`capture` commands; reuse shared manifest append logic.
- Update docs/tests and CLI help to cover the new command.

## Impact
- Affected specs: `specs/fleet/spec.md`
- Affected code: CLI command wiring, manifest writer utilities, tests, README usage
