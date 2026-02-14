## Why
Users want to create new repositories directly from Fleet without manually creating them on the Git provider, initializing locally, and then adding to the manifest. This streamlines the "start a new project" workflow.

## What Changes
- Add `--launch` flag to `fleet acquire` that creates a new repository locally and remotely
- Support GitLab (via `glab`) and GitHub (via `gh`) providers
- Add environment variable defaults for provider, visibility, and default branch
- Default to private repositories and `main` branch

## Impact
- Affected specs: `fleet` (add new sub-requirement to acquire command)
- Affected code: `src/commands/acquire.js`, `src/cli.js`
- External dependencies: `glab` CLI for GitLab, `gh` CLI for GitHub
