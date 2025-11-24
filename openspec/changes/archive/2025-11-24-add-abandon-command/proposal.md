## Why
Users need a way to remove vessels from their fleet manifests, optionally deleting the working copy.

## What Changes
- Add `fleet abandon <vessel> [--adrift|--scuttle] [-y|--yes]` command.
- `--adrift` (default): remove vessel from manifest only.
- `--scuttle`: remove vessel from manifest and delete the local target directory after confirmation or `-y`.
- Safety: confirmation prompt when scuttling without `-y`.

## Impact
- Spec: new abandon command requirements.
- Code: CLI, new command implementation, manifest writer, optional directory removal.
- Tests/docs: new coverage and README update.
