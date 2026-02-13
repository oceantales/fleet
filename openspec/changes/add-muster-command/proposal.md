# Proposal: Add Muster Command for Crew Distribution

## Summary

Introduce `fleet muster` to distribute crew files (agents, commands, skills, root instruction files, cargo) into vessel workspaces via symlinks, managed git exclusions, and broken symlink cleanup -- turning Fleet into the standard tool for provisioning coding assistant configurations across any multi-repo setup.

## Background

With the crew configuration schema in place (see `add-crew-config`), Fleet knows *what* to distribute and *where*. The `muster` command is the engine that performs the actual distribution: creating relative symlinks from crew source directories into each vessel's workspace, routing agent files to the correct assistant directories based on the filename convention, managing `.git/info/exclude` entries so symlinked files don't pollute `git status`, and cleaning up broken symlinks from previous muster runs.

The name "muster" comes from naval terminology: mustering the crew means assembling them at their assigned stations. In Fleet's context, `fleet muster` assembles agent files at their designated positions in each vessel workspace.

## Problem

- After defining crew sources in `.fleet.yml`, there is no Fleet command to actually distribute those files.
- Manual symlinking is error-prone, especially with the assistant-specific routing convention.
- Git exclusion management for symlinked files requires knowledge of `.git/info/exclude` internals.
- Broken symlinks accumulate when crew sources change, causing confusing assistant behavior.

## Goals

1. Create symlinks from crew source directories into vessel workspaces, creating assistant directories (`.claude/`, `.opencode/`, etc.) as needed.
2. Route agent files based on the `<name>.<assistant>.md` convention: suffixed files go to one assistant, unsuffixed to all.
3. Distribute commands and skills to all configured assistants' directories.
4. Symlink root instruction files (AGENTS.md, CLAUDE.md) to vessel roots.
5. Symlink cargo directories (openspec, backlog) to vessel roots.
6. Add all created symlinks to `.git/info/exclude` in each vessel automatically.
7. Clean up broken symlinks in assistant directories before distributing.
8. Support `--dry-run` to preview planned symlinks without creating them.
9. Support vessel/sub-fleet scoping (like `fleet status`).
10. Integrate with `fleet checkout --muster` and `fleet acquire --checkout --muster` as convenience shortcuts.

## Non-Goals

- Copying files instead of symlinking -- symlinks only, by design decision.
- Handling vendor/third-party skills -- those are manually symlinked into crew source dirs.
- Distributing assistant-specific config files (settings.json) -- deferred.
- Bidirectional sync or file watching -- muster is a one-shot operation.
- Modifying `.gitignore` -- only `.git/info/exclude` is touched (local-only, never committed).

## Acceptance Criteria

- `fleet muster` creates correct symlinks for all crew resource types in all configured vessels.
- Symlinks use relative paths (not absolute) for portability.
- Agent files with assistant suffixes are routed only to the matching assistant's directory.
- Agent files without suffixes are distributed to all configured assistants.
- Commands and skills are distributed to all configured assistants.
- Root instruction files are symlinked to vessel roots.
- Cargo directories are symlinked to vessel roots.
- All created symlinks are added to `.git/info/exclude`.
- Broken symlinks in assistant directories are removed before creating new links.
- Existing regular files/directories at target paths are never overwritten (warning emitted).
- Stale symlinks (pointing to wrong source) are updated.
- `--dry-run` shows all planned operations without side effects.
- Vessel/sub-fleet scoping works consistently with `fleet status` scoping.
- `fleet checkout --muster` musters crew after cloning.
- `fleet acquire --checkout --muster` acquires, clones, then musters.
- Muster is idempotent: running it twice produces the same result.

## Rollout & Monitoring

- New command, no changes to existing commands (except optional `--muster` flag on checkout/acquire).
- Requires `add-crew-config` to be implemented first (reads crew configuration).
- Integration test creates a temp fleet with crew config, runs muster, verifies symlinks.
