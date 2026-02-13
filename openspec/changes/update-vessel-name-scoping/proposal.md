# Proposal: Update Vessel Name Scoping to Manifest-Level Uniqueness

## Summary

Change vessel name uniqueness from global (across the entire manifest graph) to manifest-scoped (unique within each `.fleet.yml` file), and introduce qualified names (`sub-fleet/vessel`) for cross-manifest references and display -- enabling multiple sub-fleets to each contain a vessel named `agents` (or any shared name) without collision.

## Background

Fleet enforces globally unique vessel names across the entire manifest include graph. When two sub-fleets each define a vessel named `agents` (e.g., `f/.fleet.yml` has `agents` for the finance team and `hr/.fleet.yml` has `agents` for HR), Fleet rejects the configuration with a duplicate name error.

This is increasingly painful as Fleet scales across organizations. The `agents` vessel name is a natural convention for any team's coding assistant configuration repo, and forcing globally unique names (like `f-agents`, `hr-agents`) works around the problem rather than solving it. Sub-fleets are logically scoped -- their vessel names should be too.

## Problem

- `fleet crew init` defaults to vessel name `agents`, but this collides when multiple sub-fleets each init their own agents vessel.
- Teams must coordinate vessel names globally across unrelated sub-fleets.
- The naming convention `org-agents` is a workaround that leaks organizational structure into vessel identity.
- Commands that accept a vessel name have no way to disambiguate same-named vessels in different sub-fleets.

## Goals

1. Scope vessel name uniqueness to the manifest file that defines the vessel (not globally).
2. Introduce qualified vessel names: `<manifest-name>/<vessel-name>` for disambiguation.
3. Allow unqualified names when unambiguous (only one vessel with that name across all manifests).
4. Error with a helpful message when an unqualified name is ambiguous (found in multiple sub-fleets).
5. Update `fleet status` to display qualified names when duplicates exist across sub-fleets.
6. Update all commands that accept vessel names (status, muster, checkout, vessel, abandon) to support qualified names.
7. Preserve backward compatibility: manifests with globally unique names work exactly as before.

## Non-Goals

- Hierarchical nesting beyond one level of qualification (e.g., no `parent/child/vessel`).
- Renaming existing vessels -- this is about resolution, not mutation.
- Changing how the `vesselMap` internal data structure works at a fundamental level -- the map key changes but the pattern stays.

## Acceptance Criteria

- Two sub-fleets can each define a vessel named `agents` without error.
- `fleet status` shows `f/agents` and `hr/agents` when both exist.
- `fleet status agents` errors with "ambiguous vessel name" listing the qualified options.
- `fleet status f/agents` scopes to the correct vessel.
- `fleet crew muster agents` errors when ambiguous, works when unambiguous.
- `fleet crew muster f/agents` musters only the finance agents vessel.
- `fleet vessel agents flag <url>` errors when ambiguous.
- `fleet vessel f/agents flag <url>` works.
- Manifests with globally unique names (no duplicates) work identically to current behavior.
- The config loader no longer throws on cross-manifest duplicate names.
- The config loader still throws on within-manifest duplicate names.
- `fleet checkout` clones same-named vessels from different sub-fleets to different targets.

## Rollout & Monitoring

- Breaking change to the duplicate name error behavior (relaxed, not tightened).
- All existing manifests with unique names work unchanged.
- Manifests that previously errored on cross-manifest duplicates will now load successfully.
- New tests for qualified name resolution, ambiguity detection, and display formatting.
