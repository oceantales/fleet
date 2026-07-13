## ADDED Requirements

### Requirement: Content-Hub Flagship Designation

The sphere flagship — the fleet's overlay content (strategy) repo — SHALL be designated using the **existing** vessel `flagship:` hierarchy (see archived change `add-vessel-flagship`): the `content-hub` vessel declares `flagship: <vessel>` naming the vessel that leads it in this fleet. No new manifest attribute is introduced. A `content-hub` vessel without a `flagship:` reference is valid (a base-only fleet, e.g. neutral ingestion). Fleet carries no awareness of other fleets or any superfleet.

#### Scenario: Content-hub declares its flagship

- **GIVEN** a fleet manifest where vessel `content-hub` carries `flagship: helm`
- **WHEN** the manifest is loaded
- **THEN** the existing hierarchy exposes `helm` as `content-hub`'s flagship, and bearings resolves `helm` as the sphere flagship

#### Scenario: Existing hierarchy semantics are untouched

- **GIVEN** other vessels declaring `flagship:` ownership chains for unrelated purposes
- **WHEN** bearings resolves
- **THEN** only the `content-hub` vessel's direct `flagship:` reference is consulted; other chains are ignored

### Requirement: Flagship Bearings Command

Fleet SHALL provide `fleet flagship bearings` (no arguments) that resolves the Content Intelligence roots for the current fleet checkout — consulting only this fleet's manifest — and prints a single JSON object to stdout with the keys:

1. `mode` — `"split"` when a vessel named `content-hub` is present in the fleet, otherwise `"legacy"`.
2. `base_root` — absolute path to this fleet's content-hub clone (the vessel's target directory; null in legacy mode).
3. `overlay_root` — absolute path to `{flagship target}/content-hub/` (null in legacy mode or when content-hub declares no flagship).
4. `flagship_vessel` — the name from content-hub's `flagship:` reference (null in legacy mode or when content-hub declares no flagship).

Resolution SHALL never guess a sphere: with content-hub declaring no flagship it emits a base-only result, and a `flagship:` reference to a vessel not present in the manifest is an error.

#### Scenario: Roots resolved in a sphere fleet

- **GIVEN** a fleet manifest containing vessel `helm` and vessel `content-hub` with `flagship: helm`
- **WHEN** `fleet flagship bearings` runs
- **THEN** it prints JSON with `mode: "split"`, `base_root` = the content-hub target's absolute path, `overlay_root` = the absolute path of `helm`'s `content-hub/` directory, and `flagship_vessel: "helm"`
- **AND** exits zero

#### Scenario: Legacy mode without a content-hub vessel

- **GIVEN** a fleet manifest with no vessel named `content-hub`
- **WHEN** `fleet flagship bearings` runs
- **THEN** it prints JSON with `mode: "legacy"` and null `base_root`, `overlay_root`, `flagship_vessel`
- **AND** exits zero (consumers apply their own legacy defaults)

#### Scenario: Legacy mode without any fleet configuration

- **GIVEN** a working directory with no `.fleet.yml` in it or any parent and no home-level fleet config
- **WHEN** `fleet flagship bearings` runs
- **THEN** it prints the same legacy JSON (`mode: "legacy"`, all roots null)
- **AND** exits zero (a standalone checkout is the legacy topology, not an error; an *invalid* manifest still exits non-zero)

#### Scenario: Content-hub without a flagship reference resolves base-only

- **GIVEN** a fleet manifest containing vessel `content-hub` with no `flagship:` reference
- **WHEN** `fleet flagship bearings` runs
- **THEN** it prints JSON with `mode: "split"`, `base_root` set, and null `overlay_root` and `flagship_vessel`
- **AND** exits zero (a base-only fleet is valid; overlay-requiring consumers fail with their own diagnostic)

#### Scenario: Unknown flagship reference is an error

- **GIVEN** vessel `content-hub` declaring `flagship: ghost-ship` where no vessel `ghost-ship` exists in the manifest
- **WHEN** `fleet flagship bearings` runs
- **THEN** it exits non-zero naming the unresolvable reference (the loader's unknown-ref warning is a hard error for bearings)

### Requirement: FLEET Block Topology Injection

`fleet crew muster` SHALL be able to inject fleet-topology values into the FLEET AGENTS.md block delivered to vessels: the agents/crew repo, the content-hub base repo path, and the fleet's flagship vessel. Vessels in a fleet with a content-hub vessel SHALL receive a FLEET block naming all three.

#### Scenario: FLEET block names the topology after muster

- **GIVEN** a sphere fleet with an agents vessel, a `content-hub` vessel, and a flagship vessel
- **WHEN** `fleet crew muster` runs
- **THEN** each mustered vessel's AGENTS.md FLEET block names the agents/crew repo, the content-hub base repo, and the flagship vessel

#### Scenario: No stale topology in a legacy fleet

- **GIVEN** a fleet with no content-hub vessel
- **WHEN** `fleet crew muster` runs
- **THEN** the FLEET block contains no content-hub or flagship claims
