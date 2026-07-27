## ADDED Requirements

### Requirement: Opt-in fleet flag alignment
Fleet SHALL provide `fleet update --align-flags` to compare every checked-out vessel's local `origin` remote with the `remote:` value in its defining manifest and align any mismatch before normal update processing. Fleet SHALL not change any remote URL when `fleet update` runs without `--align-flags`.

#### Scenario: Align a migrated vessel
- **GIVEN** a checked-out vessel whose manifest remote is a Gitea URL and whose `origin` fetch URL is its former GitLab URL
- **WHEN** the operator confirms `fleet update --align-flags`
- **THEN** Fleet changes the vessel's `origin` fetch URL to the manifest remote
- **AND** Fleet subsequently fetches and rebases that vessel using the aligned origin

#### Scenario: Do not mutate during an ordinary update
- **GIVEN** a checked-out vessel whose `origin` differs from its manifest remote
- **WHEN** `fleet update` runs without `--align-flags`
- **THEN** Fleet does not change the vessel's remote URL

### Requirement: Complete flag definition alignment
Fleet SHALL add `origin` when it is absent and SHALL align the `origin` fetch URL to the manifest remote. If a vessel has one or more explicitly configured `remote.origin.pushurl` values, Fleet SHALL replace them with the manifest remote. Fleet SHALL leave no explicit push URL when none was configured before alignment.

#### Scenario: Align an explicit push URL
- **GIVEN** a vessel has an `origin` fetch URL and an explicit origin push URL pointing to a former Git host
- **WHEN** the operator confirms flag alignment
- **THEN** the fetch URL and the explicit push URL both equal the manifest remote

#### Scenario: Preserve Git's default push behavior
- **GIVEN** a vessel has no explicit origin push URL
- **WHEN** Fleet aligns its fetch URL
- **THEN** Fleet does not add an explicit push URL
- **AND** Git uses the aligned fetch URL as the default push destination

### Requirement: Reviewable and automatable alignment
Fleet SHALL print every planned flag change before applying it and require one confirmation when standard input and output are terminals. Fleet SHALL require `--yes` when changes are needed in a non-interactive execution. `--dry-run` SHALL print the plan without changing remotes, fetching, or rebasing. `--yes` and `--dry-run` SHALL be rejected unless `--align-flags` is also specified.

#### Scenario: Preview alignment without side effects
- **GIVEN** a vessel whose origin differs from its manifest remote
- **WHEN** the operator runs `fleet update --align-flags --dry-run`
- **THEN** Fleet prints the planned change
- **AND** Fleet does not change the remote, fetch, or rebase the vessel

#### Scenario: Reject unattended mutation without consent
- **GIVEN** a non-interactive execution with a remote mismatch
- **WHEN** the operator runs `fleet update --align-flags` without `--yes`
- **THEN** Fleet does not change remotes or fetch/rebase vessels
- **AND** Fleet reports that `--yes` is required

### Requirement: Resilient fleet-wide alignment
Fleet SHALL report missing vessels, non-Git targets, and remote-inspection or remote-update failures per vessel and SHALL continue processing other vessels. Fleet SHALL not run the normal update flow for a vessel whose flag could not be aligned.

#### Scenario: One vessel fails while another is aligned
- **GIVEN** one checked-out vessel cannot update its origin and another vessel has a valid mismatching origin
- **WHEN** the operator confirms flag alignment
- **THEN** Fleet reports the failure for the first vessel
- **AND** Fleet aligns and updates the second vessel
