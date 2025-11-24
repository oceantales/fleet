## ADDED Requirements
### Requirement: Status Command
Fleet status MUST accept an optional single argument that limits scope:

- When the argument matches a vessel name, only that vessel is inspected.
- When the argument matches a sub-fleet (include) name or the path to a manifest (absolute or relative), Fleet inspects only that fleet and its descendants (sub-includes) and their vessels.
- When the argument is a path, it MAY point to a directory or directly to a `.fleet.yml`; directories resolve to `<dir>/.fleet.yml`.
- If the argument does not match any vessel or included fleet, Fleet MUST exit with a clear error listing available names/paths.
- Grouping/`--deep`/`--all` semantics continue to apply within the filtered scope.

#### Scenario: Scope by vessel name
- **GIVEN** a fleet with vessels `api` and `web`
- **WHEN** the user runs `fleet status api`
- **THEN** only the `api` vessel is inspected and shown, respecting other flags

#### Scenario: Error on unknown target
- **GIVEN** a fleet where no vessel or included fleet is named `unknown`
- **WHEN** the user runs `fleet status unknown`
- **THEN** Fleet exits with an error listing known vessels and fleet names/paths
