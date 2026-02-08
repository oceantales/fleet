# Proposal: Add Crew Configuration to Fleet Manifest

## Summary

Extend the Fleet manifest schema with a `crew` configuration block that declares agent provisioning sources (agents, commands, skills), root instruction files (AGENTS.md, CLAUDE.md), cargo directories (openspec, backlog), logbook directories for agentic storage, and a configurable list of supported coding assistants -- enabling Fleet to manage workspace configuration for coding assistants across all vessels from a single manifest.

## Background

Today, distributing coding assistant configuration (agent files, skills, commands) across multiple repositories requires a bespoke 879-line bash script (`symlink-agents`) tightly coupled to a specific directory layout. This script handles symlinking from a central "agents" repo into each application workspace, managing `.git/info/exclude` entries, broken symlink cleanup, and assistant-specific file routing. The process is fragile, undiscoverable, and impossible to share across organizations with different directory structures.

Fleet already manages multi-repo workflows (checkout, status, update, push) but has no awareness of the coding assistant ecosystem that increasingly operates within those repos. As AI-assisted development becomes standard, every organization needs a declarative way to provision agent configurations across their fleet of repositories.

## Problem

- Agent provisioning is a manual, script-driven process that doesn't scale across organizations.
- No standard exists for declaring which coding assistant resources belong to which repositories.
- The current `symlink-agents` approach hard-codes directory layouts and assistant names, making it non-portable.
- Fleet's manifest has no concept of "workspace configuration" beyond git repository management.

## Goals

1. Define a `crew` manifest key supporting fleet-level and vessel-level agent provisioning configuration.
2. Support three core resource types: `agents`, `commands`, and `skills` -- each pointing to source directories.
3. Support root instruction files (`agents_md`, `claude_md`) for AGENTS.md and CLAUDE.md distribution.
4. Support `cargo` for directories symlinked to vessel root (openspec, backlog, and future additions).
5. Support `logbooks` for declaring searchable agentic storage directories at fleet and vessel level.
6. Make the list of targeted coding assistants configurable via `assistants` with sensible defaults.
7. Support vessel-level overrides that take precedence over fleet-level definitions.
8. Support per-vessel assistant restrictions (subset of fleet-level assistants).

## Non-Goals

- Implementing the distribution mechanism (symlink creation) -- that is `add-muster-command`.
- Implementing the logbook search command -- that is `add-logbooks-search`.
- Handling vendor/third-party skill management (manual symlinking convention).
- Handling assistant-specific config files (settings.json, knowledge.md) -- deferred.
- Handling Codex user-level prompts (~/.codex/prompts/) -- needs investigation of current Codex capabilities.
- Replacing the existing symlink-agents script -- Fleet crew is a new, portable alternative.

## Acceptance Criteria

- Fleet loads and validates `crew` configuration at the fleet level (top-level key).
- Fleet loads and validates `crew` configuration at the vessel level (nested under each vessel).
- Fleet resolves relative source paths against the manifest file's directory.
- Fleet resolves absolute source paths as-is.
- Fleet merges fleet-level and vessel-level crew sources, with vessel-level taking precedence on name conflicts.
- Fleet validates that referenced source directories exist (warning, not error, for missing dirs).
- Fleet defaults `assistants` to `[claude, opencode, codex, gemini]` when not specified.
- Vessel-level `assistants` restricts to a subset of the fleet-level list.
- `logbooks` accepts both fleet-level and vessel-level definitions.
- `cargo` accepts named directory mappings at both fleet and vessel level.
- The agent filename convention (`name.assistant.md`) is documented and enforced during validation.
- Config loading remains backward-compatible (manifests without `crew` work unchanged).

## Rollout & Monitoring

- Feature is purely additive to the manifest schema; no breaking changes.
- Existing tests continue to pass since `crew` is optional.
- New unit tests for crew config parsing, merging, validation, and path resolution.
