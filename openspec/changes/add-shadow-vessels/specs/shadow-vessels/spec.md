## ADDED Requirements

### Requirement: Shadow vessel classification

Each vessel manifest entry MAY declare `shadow` as a boolean. Fleet SHALL normalize an omitted `shadow` value to `false`, preserve `true` or `false` on the in-memory vessel, and reject any non-boolean value with a configuration error.

#### Scenario: Vessel defaults to ordinary visibility

- **WHEN** a vessel entry omits `shadow`
- **THEN** Fleet SHALL load the vessel with `shadow` equal to `false`

#### Scenario: Vessel is classified as shadow

- **WHEN** a vessel entry declares `shadow: true`
- **THEN** Fleet SHALL load the vessel with `shadow` equal to `true`

#### Scenario: Invalid shadow value is rejected

- **WHEN** a vessel entry declares a string, number, object, or array as `shadow`
- **THEN** Fleet SHALL reject the manifest with an error identifying that vessel's invalid `shadow` field

### Requirement: Shadows follow fleet operations

Shadow classification SHALL affect only status visibility and planned UI presentation. Fleet SHALL include shadow vessels in checkout, update, push, crew muster, logbook, and direct vessel operation selection under the same rules as ordinary vessels.

#### Scenario: Fleet-wide operation includes a shadow

- **WHEN** a fleet contains an ordinary vessel and a shadow vessel and the user runs a fleet-wide non-status operation
- **THEN** Fleet SHALL consider both vessels under that operation's existing selection rules

### Requirement: Shadow Fleet UI concept

The Fleet UI concept SHALL define a `Shadow Fleet (N)` control when at least one shadow vessel exists, where `N` is the number of configured shadow vessels. Activating the control SHALL navigate to a separate register containing all shadow vessels, and that register SHALL provide clear navigation back to the main fleet. The main register SHALL omit shadow rows, and the concept SHALL state that fleet-wide operations still include shadows.

#### Scenario: Fleet has shadow vessels

- **WHEN** the UI concept is applied to a fleet with three shadow vessels
- **THEN** the main register SHALL offer `Shadow Fleet (3)` and the separate shadow register SHALL contain all three vessels

#### Scenario: Fleet has no shadow vessels

- **WHEN** the UI concept is applied to a fleet without shadow vessels
- **THEN** the main register SHALL NOT show a Shadow Fleet control
