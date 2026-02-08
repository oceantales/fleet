# Proposal: Add Crew Init Command and Crew Namespace

## Summary

Introduce `fleet crew init` to scaffold a dedicated agents vessel (git repo with conventional directory layout, starter templates, per-vessel dirs) and auto-wire it into the fleet manifest -- and consolidate all crew operations under the `fleet crew` namespace by migrating `fleet muster` to `fleet crew muster` (with backward-compatible alias).

## Background

With crew configuration, muster, logbooks, and status --crew now implemented, Fleet can distribute coding assistant files across vessels. However, bootstrapping the agents vessel itself -- the repo that *holds* crew files -- is still manual: users must create the directory structure, know the naming conventions, init git, acquire the vessel, and wire up `crew:` in the manifest.

Additionally, the crew-related commands are spread across the top-level namespace (`fleet muster`, `fleet logbooks`, `fleet status --crew`). As the crew surface grows (`init`, `muster`, future `sync`, `diff`, etc.), a dedicated `fleet crew` namespace provides better organization and discoverability.

## Problem

- No way to bootstrap an agents vessel from scratch; users must manually create dirs, files, git repo, manifest entries, and crew config.
- The directory layout convention (fleet-wide dirs at root, per-vessel dirs under `apps/`) is undiscoverable without documentation.
- New users don't know which template files to create or what conventions to follow.
- `fleet muster` sits at the top level while `fleet crew init` would be a subcommand, creating an inconsistent namespace.

## Goals

1. Scaffold a new agents vessel with conventional directory layout: `agents/`, `commands/`, `skills/`, `AGENTS.md`, `CLAUDE.md`, `apps/<vessel>/` per existing fleet vessel.
2. Initialize a git repo in the new agents vessel directory.
3. Acquire the new vessel into the fleet manifest via the existing `addVessel` mechanism.
4. Auto-wire `crew:` config in the fleet manifest pointing to the new vessel's directories.
5. Include starter template files: commented `AGENTS.md`, `CLAUDE.md`, sample skill scaffold, sample command.
6. Migrate `fleet muster` to `fleet crew muster` with `fleet muster` retained as a backward-compatible alias.
7. Add `fleet crew` as a namespace with help listing all crew subcommands.

## Non-Goals

- Creating a remote git repository (GitHub/GitLab) -- only local init.
- Pushing the agents vessel to a remote -- user does this after init.
- Interactive wizard for choosing which dirs/templates to include -- always scaffold the full convention.
- Moving `fleet logbooks` under the crew namespace -- logbooks is a search tool, not a crew management operation.
- Moving `fleet status --crew` -- it remains a flag on status, not a crew subcommand.

## Acceptance Criteria

- `fleet crew init` creates a new directory at `<manifest_dir>/agents/` (sibling to manifest).
- The directory contains: `agents/`, `commands/`, `skills/`, `AGENTS.md`, `CLAUDE.md`, `apps/` with per-vessel subdirs.
- Each per-vessel subdir under `apps/` has `agents/`, `commands/`, `skills/` with `.gitkeep` files.
- Starter templates are written: `AGENTS.md` with documented instructions, `CLAUDE.md` with placeholder, a sample skill dir with `SKILL.md`, a sample command `.md`.
- A `git init` is run in the new directory.
- An initial commit is created with the scaffold.
- The vessel is acquired into the fleet manifest as `agents` with target pointing to the new dir.
- The fleet manifest's `crew:` block is added/updated to reference the vessel's directories.
- Per-vessel `crew:` overrides referencing `apps/<vessel>/` dirs are wired for each vessel.
- `fleet crew muster` works identically to the current `fleet muster`.
- `fleet muster` continues to work as an alias for `fleet crew muster`.
- `fleet crew` (no subcommand) prints help listing crew subcommands (init, muster).
- `fleet crew init` refuses to overwrite if the target directory already exists.
- `fleet crew init --name <name>` allows overriding the default vessel name.
- `fleet crew init --target <path>` allows overriding the default target path.

## Rollout & Monitoring

- New subcommand under `crew` namespace, plus migration of `muster`.
- `fleet muster` alias ensures zero breakage for existing users/scripts.
- All existing tests continue to pass unchanged.
- New tests for scaffold creation, manifest wiring, git init, and namespace routing.
