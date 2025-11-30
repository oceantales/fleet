## ADDED Requirements
### Requirement: Backlog Count Caching
`fleet status` SHALL use a cached representation of backlog counts so the initial output remains fast even for large fleets.

- The command MUST compute a lightweight digest per vessel (e.g., file count or checksum of `backlog/tasks/`) every time it runs.
- Precise backlog counts (To Do / In Progress / Done) fetched via the `backlog` CLI SHALL be cached alongside the digest, fetch timestamp, and vessel identifier in a persistent store (e.g., `~/.cache/fleet/backlog-counts.json`).
- Cached entries MUST be considered valid only when both (a) the cached digest matches the freshly computed digest and (b) the entry is younger than a TTL of 8 hours. The TTL SHALL be configurable via `FLEET_BACKLOG_CACHE_TTL` (hours, defaults to 8 when unset/invalid).
- When a valid cache entry exists, Fleet MUST print the precise `To Do` / `In Progress` / `Done` counts immediately. Otherwise it MUST display an approximate placeholder (e.g., `(~6 tasks)`) derived from the lightweight digest while a refresh is scheduled.

#### Scenario: Use cached counts when digest matches
- **GIVEN** a vessel with cached counts fetched 2 hours ago and a digest count of `6` files in `backlog/tasks/`
- **WHEN** the user runs `fleet status`
- **THEN** the output line shows the exact cached backlog counts instead of the placeholder because the digest still matches and the entry is younger than the TTL

#### Scenario: TTL invalidates cache entry
- **GIVEN** `FLEET_BACKLOG_CACHE_TTL=1`
- **AND** a cached backlog entry older than 90 minutes
- **WHEN** the user runs `fleet status`
- **THEN** Fleet treats the entry as stale, prints the approximate placeholder, and schedules a refresh

### Requirement: Backlog Refresh UX
When backlog rendering is enabled, Fleet MUST reconcile approximate counts with precise data in the background while keeping users informed.

- After printing status lines, Fleet SHALL start refreshing any vessel whose cache entry is missing, stale, or whose cached totals no longer equal the lightweight digest. The refresh SHALL run with a visible spinner/info line (e.g., `Fetching backlog details… api, web`).
- Once the refresh completes, Fleet MUST persist the new cache entries and, on the next invocation, replace placeholders with exact counts.
- If, after refresh, the sum of cached `To Do + In Progress + Done` does not equal the current digest, Fleet MUST retry the refresh once; if the mismatch persists, it SHALL emit a warning explaining that backlog counts could not be reconciled for that vessel.
- The `--backlog` flag MUST bypass the cache entirely (always fetch synchronously before printing, showing the spinner if necessary), while `--no-backlog` MUST skip cache usage and suppress refreshes so only the lightweight placeholder appears.

#### Scenario: Spinner indicates background refresh
- **GIVEN** multiple vessels lack valid cache entries
- **WHEN** the user runs `fleet status`
- **THEN** Fleet prints the summary lines immediately and then shows a spinner/info line that lists the vessels being refreshed

#### Scenario: Forced refresh via `--backlog`
- **GIVEN** valid cache entries exist
- **WHEN** the user runs `fleet status --backlog`
- **THEN** Fleet refreshes backlog counts synchronously, bypassing the cache, and prints the exact counts without placeholders

#### Scenario: Warning on irreconcilable counts
- **GIVEN** a vessel where the cached `To Do + In Progress + Done` sum still differs from the lightweight digest after a refresh retry
- **WHEN** the user runs `fleet status`
- **THEN** Fleet prints a warning under that vessel (e.g., `backlog counts appear out of sync; please rerun backlog tasks list`) so the user knows the numbers may be inaccurate
