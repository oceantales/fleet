# Tasks: Vessel Flagship Hierarchy

## 1. Extend vessel config parser

- [x] 1.1 Add `flagship` field validation in `src/lib/config.js`:
  - Accept `flagship` as an optional string on vessel entries.
  - Validate with `assertSafeIdentifier()` (same rules as vessel names).
  - Store `flagship` on the resolved vessel object (default: `undefined`).
- [x] 1.2 Update `addVessel()` in `src/lib/config.js` to extract and validate
  `flagship` alongside existing fields (`name`, `remote`, `description`,
  `branch`, `target`).
- [x] 1.3 Add test: vessel with valid `flagship` parses correctly.
- [x] 1.4 Add test: vessel with invalid `flagship` (empty string, contains `/`,
  contains `..`) raises `FleetConfigError`.
- [x] 1.5 Add test: vessel without `flagship` defaults to `undefined`.

## 2. Build flagship lookup and validation

- [x] 2.1 After all vessels are collected in `FleetConfigLoader.load()`, run a
  post-processing pass over `this.vesselMap` to validate flagship references:
  - For each vessel with `flagship`, check if any vessel in the same manifest
    has that name.
  - Emit warning for unknown flagship:
    `[warn] vessel "<name>" references unknown flagship "<flagship>"`.
- [x] 2.2 Detect cycles in flagship chains:
  - Use a visited set during chain walking; if a cycle is detected, emit a
    warning per vessel in the cycle:
    `[warn] vessel "<name>" is part of a cyclic flagship chain`.
  - Store a `cycleDetected` boolean on affected vessels to short-circuit future
    traversals.
- [x] 2.3 Add test: unknown flagship name emits warning but does not throw.
- [x] 2.4 Add test: cyclic flagship chain (A → B → A) emits warnings and does
  not infinite-loop.
- [x] 2.5 Add test: multi-step cycle (A → B → C → A) emits warnings for all
  members.

## 3. Implement traversal helpers

- [x] 3.1 Add `getFlagshipChain(vessel, vesselMap)` to a new
  `src/lib/vessel-hierarchy.js` module:
  - Walk upward following `flagship` fields until reaching a vessel with no
    flagship or a cycle is detected.
  - Return ordered array from immediate flagship to root flagship.
- [x] 3.2 Add `getSquadron(vessel, vesselMap)` (downward traversal):
  - Return all vessels (direct and indirect) that have the given vessel in their
    flagship chain.
  - Return empty array if no subordinates exist.
- [x] 3.3 Add test: upward traversal for single-step chain.
- [x] 3.4 Add test: upward traversal for multi-step chain.
- [x] 3.5 Add test: upward traversal for top-level vessel (no flagship) returns
  empty array.
- [x] 3.6 Add test: downward traversal returns direct and indirect subordinates.
- [x] 3.7 Add test: downward traversal for vessel with no subordinates returns
  empty array.
- [x] 3.8 Add test: traversal helpers ignore vessels from other manifests
  (vesselMap scoped to single manifest).

## 4. Expose hierarchy in loaded config

- [x] 4.1 Export `getFlagshipChain` and `getSquadron` from
  `src/lib/vessel-hierarchy.js` for standalone use.
- [x] 4.2 Attach a `hierarchy` object to the config result returned by
  `loadFleetConfig()` with convenience methods `chainOf(vessel)` and
  `squadronOf(vessel)` that operate against the internal vessel map.

## 5. Documentation

- [x] 5.1 Update `README.md` with `flagship` field documentation in the vessel
  manifest schema section.
- [x] 5.2 Add a brief example manifest showing a flagship hierarchy.
- [x] 5.3 Mention that flagship is scoped to the manifest and orthogonal to
  `crew.coupled`.
