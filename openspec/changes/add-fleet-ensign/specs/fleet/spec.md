## ADDED Requirements
### Requirement: Fleet Ensign
Fleet manifests MAY declare a top-level `ensign` as a lowercase slug matching `[a-z0-9][a-z0-9-]*`. Fleet MUST NOT derive or default an ensign. `fleet ensign` MUST print the ensign from the active root manifest to standard output, and MUST exit non-zero with a clear message when it is absent. Crew block source paths MUST resolve `{ensign}` from the ensign declared by the manifest that defines the crew; an absent ensign MUST leave that source unresolved.

#### Scenario: Read a declared ensign
- **GIVEN** the active manifest declares `ensign: bh`
- **WHEN** the user runs `fleet ensign`
- **THEN** Fleet prints `bh` to standard output

#### Scenario: Report an absent ensign
- **GIVEN** the active manifest has no ensign
- **WHEN** the user runs `fleet ensign`
- **THEN** Fleet exits non-zero and explains that no ensign is declared

#### Scenario: Reject an unsafe ensign
- **GIVEN** a manifest declares an ensign containing a slash, dot, whitespace, or uppercase letter
- **WHEN** Fleet loads the manifest
- **THEN** Fleet rejects it with a validation error
