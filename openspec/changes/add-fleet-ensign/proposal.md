## Why
Skills need a stable fleet-scoped configuration namespace without deriving it from a checkout path, repository, or remote.

## What Changes
- Add an optional, validated top-level `ensign` manifest field.
- Expose the active fleet ensign through `fleet ensign`.
- Allow crew block source paths to use `{ensign}` and establish brace placeholders as the canonical syntax.

## Impact
- Affected specs: `fleet`
- Affected code: manifest loader, CLI, crew block source resolution
