# Proposal: Add Logbooks Search and Status Integration

## Summary

Introduce `fleet logbooks search <pattern>` to search across agentic storage directories fleet-wide, and extend `fleet status --crew` to surface crew and logbook configuration state per vessel -- enabling developers to discover and query agent-generated content (research docs, review results, worklogs) across their entire fleet without grepping whole repositories.

## Background

Coding assistants generate substantial content during their work: deep-research results, code review files, worklogs, agentic notes, and other artifacts. This content is scattered across vessel workspaces in directories like `doc/research/`, `doc/reviews/`, and `doc/worklogs/`. With the `logbooks` configuration from `add-crew-config`, Fleet knows which directories hold this content. The search command makes it queryable fleet-wide.

Additionally, once crew is configured and distributed via `fleet muster`, users need visibility into the state of crew distribution: which vessels have crew, which are stale, and what logbooks are configured. The `--crew` flag on `fleet status` provides this without cluttering the default output.

## Problem

- Agent-generated content is spread across many repositories with no unified search.
- Developers must know the exact directory structure of each vessel to find research or review results.
- There is no way to see which vessels have crew distributed and whether the distribution is up to date.
- Fleet status currently shows only git state, not workspace configuration state.

## Goals

1. Implement `fleet logbooks search <pattern> [scope]` to search content across all logbook directories.
2. Support vessel/sub-fleet scoping consistent with existing Fleet scope patterns.
3. Shell out to ripgrep (`rg`) or fall back to `grep -r` for cross-platform compatibility.
4. Implement `fleet status --crew` to display crew distribution state per vessel.
5. Show logbook directory configuration in status crew output.

## Non-Goals

- Full-text indexing or caching of logbook content -- search is always live.
- Modifying logbook content -- search is read-only.
- Creating logbook directories -- they are created by the agents that use them.
- Searching non-logbook directories -- `fleet logbooks search` is scoped to declared logbooks only.

## Acceptance Criteria

- `fleet logbooks search <pattern>` searches all logbook dirs across all checked-out vessels.
- Search results include vessel name, file path, line number, and matching content.
- Optional scope argument limits search to a specific vessel or sub-fleet.
- Search uses `rg` when available, falls back to `grep -r`.
- Search exits cleanly when no matches are found.
- Search skips vessels that are not checked out (with a note).
- `fleet status --crew` shows crew distribution state per vessel.
- Crew status indicates: crew configured (yes/no), last muster state (distributed/stale/not mustered), logbook dirs count.
- `fleet status --crew` output integrates with existing status formatting (bold names, color-coded states).

## Rollout & Monitoring

- New command (`logbooks`) and new status flag (`--crew`), no changes to existing defaults.
- Requires `add-crew-config` for logbooks configuration.
- Search command works independently of `add-muster-command` (it reads logbooks config directly).
- Status --crew integration can be implemented incrementally after muster is available.
