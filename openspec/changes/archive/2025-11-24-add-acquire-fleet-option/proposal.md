## Why
Users want `fleet acquire` to register an entire sub-fleet (another `.fleet.yml`) in one step instead of manually editing `includes`.

## What Changes
- Add a `--fleet <path>` option to `fleet acquire` that appends the referenced `.fleet.yml` to the nearest manifest's `includes` list.
- Validate the referenced path resolves to a `.fleet.yml` (or directory containing one), and refuse duplicate includes.
- Keep existing vessel acquisition behavior unchanged when `--fleet` is not provided.

## Impact
- Affected spec: Fleet acquire command
- Affected code: CLI argument parsing, acquire command implementation, manifest serializer
- User docs: README command reference and examples
