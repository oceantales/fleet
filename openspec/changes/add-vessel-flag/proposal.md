# Proposal: Add Vessel Flag Command

## Summary

Introduce `fleet vessel <name> flag <remote-url>` to assign a remote origin to a vessel -- setting both the git remote and updating the manifest's `remote:` field in one operation, with optional `--push` to immediately push the local branch upstream.

## Background

`fleet crew init` creates an agents vessel with `remote: local` as a placeholder, since the remote repository doesn't exist yet at scaffold time. After the user creates a remote repo (on GitHub, GitLab, etc.), they must currently: (1) `cd` into the vessel, (2) run `git remote add origin <url>`, (3) manually edit `.fleet.yml` to update the `remote:` field, and (4) `git push -u origin main`. This is four steps spread across two tools for a single conceptual operation.

More broadly, any vessel created locally (via `fleet init` + manual entry, or via future local-init workflows) faces the same friction. `fleet vessel flag` unifies this into one command.

The name "flag" comes from naval terminology: a vessel's flag declares its port of registry -- where it belongs. Assigning a remote origin is declaring where the vessel's canonical home is.

## Problem

- No single command to assign a remote origin to a locally-created vessel.
- Users must know to update both git config and the fleet manifest separately.
- The `remote: local` placeholder from `fleet crew init` has no guided resolution path.
- Forgetting to update the manifest means `fleet checkout` on another machine will fail.

## Goals

1. Set `git remote add origin <url>` (or `git remote set-url origin <url>` if origin already exists) in the vessel's git repo.
2. Update the vessel's `remote:` field in the fleet manifest.
3. Support `--push` to run `git push -u origin <branch>` after setting the remote.
4. Auto-detect the vessel from cwd if no vessel name is given (consistent with `fleet vessel backlog`).
5. Validate the remote URL format before applying changes.

## Non-Goals

- Creating the remote repository on a hosting platform (GitHub/GitLab API calls).
- Changing the vessel's name or target path.
- Handling multiple remotes (only `origin` is managed).
- Interactive prompts -- this is a single-shot command.

## Acceptance Criteria

- `fleet vessel <name> flag <url>` sets git remote origin and updates manifest remote field.
- `fleet vessel flag <url>` auto-detects vessel from cwd.
- `fleet vessel <name> flag <url> --push` additionally pushes the current branch upstream.
- Command errors if the vessel is not checked out (target dir missing).
- Command errors if the target dir is not a git repo.
- Command warns if `remote:` was not `local` (i.e., overwriting an existing non-placeholder remote) and proceeds.
- Push failure (e.g., remote doesn't exist yet) is reported clearly.
- Manifest remains valid YAML after modification.

## Rollout & Monitoring

- New subcommand under the existing `fleet vessel` namespace.
- No changes to existing commands or behavior.
- All existing tests continue to pass.
