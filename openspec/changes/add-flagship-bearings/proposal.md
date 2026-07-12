# Proposal: Add Flagship Bearings

## Summary

Introduce a `fleet flagship bearings` command that emits the resolved Content Intelligence roots (shared `content-hub` base repo + the fleet's flagship `content-hub/` overlay) as JSON, and FLEET AGENTS.md block support so mustered vessels carry the fleet topology in-context. The sphere flagship is designated with the **existing** vessel `flagship:` hierarchy: the `content-hub` vessel declares which vessel leads it. This is the fleet-side half of the superskills `content-overlay-schema` change (TASK-45): superskills pins the consumer contract; fleet owns the designation convention, the command, and the block injection.

## Background

The Content Intelligence pipeline (superskills) is being split into a sphere-neutral `content-hub` base repo plus per-sphere flagship overlays (`{flagship}/content-hub/`). The flagship is the fleet's overlay content (strategy) repo — at most one per fleet. Sphere isolation is topology-based: each sphere has its own fleet manifest containing its own clone of the `content-hub` vessel and only that sphere's flagship. `content-hub` participates in multiple fleets as individual clones; a fleet has no awareness of other fleets carrying it (or of any superfleet) — the only cross-sphere surface is commits in the shared remote. The content-* skills and their scanner must resolve their archive roots from the fleet topology instead of hardcoded paths — and fleet is the only component that knows its own topology.

Naval note: `fleet vessel flag` already means "assign a remote origin" (port of registry), and the vessel `flagship:` hierarchy (archived change `add-vessel-flagship`) already means "the vessel that leads this one". The sphere flagship reuses that shipped semantic — the `content-hub` vessel declares `flagship: <strategy-repo>` — rather than introducing a new attribute. The command name follows the same register: taking your **bearings** is the navigational act of fixing your position relative to known marks — here, "from this checkout, where do the content-hub base and the flagship overlay lie?". `flagship` opens a command group with room for later additions.

## Problem

- The vessel `flagship:` hierarchy exists, but no command consumes it to answer the content question: "where is the content-hub base and which overlay applies here?" — there is no machine-readable surface for the superskills content scanner and skills.
- Agents working in a fleet checkout have no in-context statement of the fleet topology (crew repo, content-hub base, flagship).
- Any implicit sphere guess would be a confidentiality hazard — resolution must never invent a flagship, and an unresolvable flagship reference must be a hard error, not a warning.

## Goals

1. Designation: reuse the existing vessel `flagship:` hierarchy — the `content-hub` vessel (identified by its established name) declares `flagship: <vessel>` naming the sphere's strategy repo; no new manifest attribute.
2. Command: `fleet flagship bearings` (no arguments) prints JSON `{mode, base_root, overlay_root, flagship_vessel}` with absolute paths; `mode` is `split` when a content-hub vessel is present, else `legacy` with null roots (consumers apply their own legacy defaults). With content-hub declaring no flagship, `overlay_root`/`flagship_vessel` are null (base-only fleet, e.g. a neutral-ingestion context).
3. Fail closed on invalid topology: content-hub's `flagship:` referencing a vessel absent from the manifest → non-zero exit naming the reference. The command consults only this fleet's manifest — no cross-fleet or superfleet awareness.
4. Muster: inject fleet-topology values (agents/crew repo, content-hub base path, flagship vessel) into the FLEET AGENTS.md block.

## Non-Goals

- Any change to read/write permission compilation (`crew.coupled` semantics stay as-is; isolation comes from fleet membership, not permissions).
- The content-hub repo layout, sidecar schema, or scanner merge (superskills `content-overlay-schema` / `content-hub-migration`).
- Scaffolding flagship overlays (`bin/scaffold-content-flagship` lives in superskills).
