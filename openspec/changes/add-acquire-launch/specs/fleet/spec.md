## ADDED Requirements
### Requirement: Fleet Acquire Launch
The `fleet acquire` command SHALL support a `--launch` flag that creates a new vessel (repository) locally and optionally on a remote Git provider.

#### Scenario: Create local-only repository
- **GIVEN** the user runs `fleet acquire --launch my-project --target apps/`
- **AND** `--provider` is not specified and neither `glab` nor `gh` is available
- **THEN** Fleet creates a local git repository at `apps/my-project/`
- **AND** initializes it with an initial commit on the default branch
- **AND** adds the vessel to the manifest with a `local:` path instead of `remote:`

#### Scenario: Create GitLab repository
- **GIVEN** `glab` CLI is installed and authenticated
- **AND** the user runs `fleet acquire --launch f.nebenkosten --provider gitlab --target apps/`
- **THEN** Fleet creates a private repository `f.nebenkensen` on GitLab under the authenticated user's namespace
- **AND** creates a local git repository at `apps/f.nebenkosten/`
- **AND** adds the remote origin to the local repo
- **AND** adds the vessel to the manifest with the GitLab remote URL

#### Scenario: Create GitHub repository
- **GIVEN** `gh` CLI is installed and authenticated
- **AND** the user runs `fleet acquire --launch my-project --provider github --target apps/`
- **THEN** Fleet creates a private repository `my-project` on GitHub under the authenticated user's namespace
- **AND** creates a local git repository at `apps/my-project/`
- **AND** adds the remote origin to the local repo
- **AND** adds the vessel to the manifest with the GitHub remote URL

#### Scenario: Environment variable defaults
- **GIVEN** `FLEET_DEFAULT_PROVIDER=gitlab` is set in the environment
- **AND** `FLEET_DEFAULT_VISIBILITY=public` is set in the environment
- **AND** `FLEET_DEFAULT_BRANCH=main` is set in the environment
- **WHEN** the user runs `fleet acquire --launch my-project`
- **THEN** Fleet uses GitLab as the provider, creates a public repo, and uses `main` as the default branch
- **AND** command-line flags override environment variables

#### Scenario: Private by default
- **GIVEN** no visibility flag is specified
- **AND** no `FLEET_DEFAULT_VISIBILITY` env var is set
- **WHEN** `fleet acquire --launch my-project --provider github` runs
- **THEN** the repository is created as private by default
