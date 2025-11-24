## ADDED Requirements
### Requirement: Acquire Command
The `fleet acquire` command SHALL add a vessel to the nearest Fleet manifest from either (a) a remote git URL or (b) an existing local git repository path. For remote URLs it SHALL derive the vessel name from the remote (unless provided) and set the target to a path beside the manifest using that name. For local repos it SHALL read the origin remote, derive the vessel name from the remote (unless provided), and set the target to the repository path. It SHALL reuse duplicate detection rules to reject conflicting remotes or names.

#### Scenario: Acquire by remote URL
- **GIVEN** the user runs `fleet acquire git@github.com:org/api.git`
- **WHEN** the command executes successfully
- **THEN** Fleet appends a vessel named `api` to the nearest manifest using remote `git@github.com:org/api.git` and target `<manifest_dir>/api`

#### Scenario: Acquire existing repo path
- **GIVEN** a git repository at `/work/services/api` with origin remote `git@github.com:org/api.git`
- **WHEN** the user runs `fleet acquire /work/services/api`
- **THEN** Fleet appends a vessel named `api` to the nearest manifest using remote `git@github.com:org/api.git` and target `/work/services/api`

#### Scenario: Detect duplicate remote or name
- **GIVEN** the nearest manifest already defines a vessel named `api` or with remote `git@github.com:org/api.git`
- **WHEN** the user runs `fleet acquire /work/services/api` or `fleet acquire git@github.com:org/api.git`
- **THEN** Fleet aborts with an error explaining which vessel already uses that name or remote

#### Scenario: Handle explicit name and description
- **GIVEN** the user runs `fleet acquire /work/libs/ui ui-kit "Shared UI kit"`
- **WHEN** the repository is valid and not duplicated
- **THEN** Fleet writes a vessel entry named `ui-kit` with its origin remote, target `/work/libs/ui`, and description `Shared UI kit`

#### Scenario: Reject non-repositories or missing paths
- **GIVEN** `/tmp/not-a-repo` is not a git repository or lacks an `origin` remote
- **WHEN** the user runs `fleet acquire /tmp/not-a-repo`
- **THEN** Fleet exits with an error explaining that the path is not a git repo or has no origin remote
