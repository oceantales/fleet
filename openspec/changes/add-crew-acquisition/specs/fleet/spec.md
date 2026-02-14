## ADDED Requirements
### Requirement: Crew Acquisition
The `fleet acquire` command SHALL support configuring a newly acquired vessel as a crew source, and Fleet SHALL provide a command to declare an existing vessel as crew source.

#### Scenario: Acquire new vessel with crew config
- **GIVEN** the user runs `fleet acquire --launch my-agent agents/ --crew`
- **THEN** Fleet creates a local repository at `agents/my-agent/`
- **AND** writes crew configuration to the manifest
- **AND** adds the vessel to the fleet with crew source enabled

#### Scenario: Declare existing vessel as crew source
- **GIVEN** a vessel named `agents` already exists in the fleet
- **AND** the user runs `fleet crew source agents`
- **THEN** Fleet configures that vessel as the crew source for the fleet

#### Scenario: Use fleet vessel as crew source
- **GIVEN** `~/f` fleet has a vessel `agents` pointing to `~/f/agents`
- **AND** the user runs `fleet crew source agents` from `~/f`
- **THEN** Fleet writes crew configuration referencing the `agents` vessel path
