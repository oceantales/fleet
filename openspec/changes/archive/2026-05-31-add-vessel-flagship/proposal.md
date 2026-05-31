# Proposal: Vessel Flagship Hierarchy

## Summary

Add an optional `flagship` field to vessel entries in `.fleet.yml` so vessels
can declare which other vessel they report to. This establishes a lightweight,
navigable hierarchy within a single fleet manifest for tracing ownership and
discovering associated vessels.

## Background

Fleet manifests already group vessels under a shared fleet, but all vessels are
peers. In practice, organizations have layered ownership: a company-level repo
owns department repos, which in turn own application repos. Today there is no
machine-readable way to express this within Fleet. Users rely on naming
conventions or external documentation to know which vessels belong together.

The name "flagship" comes from naval terminology: the flagship is the vessel
carrying the admiral — the one responsible for leading the squadron. A vessel
without a flagship is itself a flagship (top of its chain).

## Problem

- No way to declare that vessel `billing-service` "belongs to" vessel
  `commerce-department`, which in turn belongs to `company-platform`.
- `fleet status --deep` shows a flat list; users cannot see ownership chains.
- Cross-vessel tools (e.g. permission generators, backlog roll-ups) cannot
discover related vessels without external heuristics.

## Goals

1. Allow any vessel to declare `flagship: <vessel-name>` referencing another
   vessel in the **same manifest**.
2. Support **upward traversal**: given a vessel, walk the flagship chain to the
   root flagship.
3. Support **downward traversal**: given a flagship, find all direct and
   indirect subordinate vessels.
4. Warn (do not fail) on invalid references: unknown flagship name, or cyclic
   flagship chains.
5. Keep the field entirely optional — vessels without a `flagship` are treated
   as top-level flagships with no hierarchy.

## Non-Goals

- Cross-manifest flagship resolution. Flagships are looked up only within the
  manifest that defines the vessel.
- Changing `coupled` or any permission semantics. Flagship hierarchy is
  orthogonal to write-access coupling.
- Visual tree rendering in CLI output. The hierarchy data is made available in
  the parsed config; formatting decisions are a future proposal.
- Requiring flagships to be declared in any particular order within the manifest.
- Enforcing a single root flagship per manifest (multi-top-level flagships are
  allowed).

## Acceptance Criteria

- A vessel entry with `flagship: api-gateway` is parsed successfully and the
  resolved vessel object includes `flagship: "api-gateway"`.
- Upward traversal from `auth-service` (flagship: `api-gateway`) returns
  `["api-gateway"]`.
- Upward traversal from `billing-worker` (flagship: `user-service`, whose
  flagship is `api-gateway`) returns `["user-service", "api-gateway"]`.
- Downward traversal from `api-gateway` returns `auth-service`, `user-service`,
  and `billing-worker` (direct and indirect).
- A vessel referencing an unknown flagship name emits a warning:
  `[warn] vessel "auth-service" references unknown flagship "missing-vessel"`.
- A cyclic flagship chain (A → B → A) emits a warning for each vessel in the
  cycle, and traversal stops rather than looping infinitely.
- Existing manifests without `flagship` fields continue to work unchanged.
- The `flagship` value is validated as a safe identifier matching the same
  rules as vessel names.

## Rollout & Monitoring

- New optional field in manifest schema only. No changes to existing commands
  or behavior.
- All existing tests continue to pass.
- On first load, manifests with invalid flagship names will emit new warnings;
  these are expected to guide users toward corrections.
