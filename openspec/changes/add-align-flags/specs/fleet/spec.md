## MODIFIED Requirements

### Requirement: Update Command
The `fleet update` command MUST iterate over each checked-out vessel at its `target` directory, fetch `origin` to refresh remote refs, ensure the working tree is clean, and rebase the configured branch onto its remote counterpart. Vessels with local changes MUST be skipped and surfaced with a warning in the summary. Missing vessels MUST be reported without attempting to clone. When the rebase cannot proceed cleanly, Fleet MUST abort the rebase and instruct the user to resolve conflicts. When invoked with `--align-flags`, Fleet MUST first perform the opt-in flag-alignment workflow and only update vessels whose flags are already aligned or were aligned successfully.

#### Scenario: Update a clean vessel
- **GIVEN** `/repos/ocean-app` is on branch `main` with no local changes
- **WHEN** `fleet update` runs
- **THEN** Fleet fetches from `origin` and rebases `main` onto `origin/main`

#### Scenario: Skip a dirty vessel after fetch
- **GIVEN** `/repos/ocean-app` has unstaged changes
- **WHEN** `fleet update` runs
- **THEN** Fleet fetches from `origin`, then skips rebasing that vessel and prints a warning that local changes must be resolved first

#### Scenario: Report a missing vessel
- **GIVEN** a vessel `ocean-app` is listed but `/repos/ocean-app` is not cloned
- **WHEN** `fleet update` runs
- **THEN** Fleet notes that the vessel is missing and continues processing remaining vessels without error

#### Scenario: Abort on rebase conflicts
- **GIVEN** `/repos/ocean-app` encounters conflicts while rebasing onto `origin/main`
- **WHEN** `fleet update` runs
- **THEN** Fleet aborts the rebase and informs the user to resolve conflicts manually

#### Scenario: Align flags before updating
- **GIVEN** `/repos/ocean-app` has an origin URL that differs from its manifest remote
- **WHEN** the operator confirms `fleet update --align-flags`
- **THEN** Fleet aligns the origin URL before fetching and rebasing `main` onto `origin/main`
