## 1. Planning & Infrastructure
- [x] 1.1 Define a cache file format (per-vessel entries with counts, raw task-file digest, fetched timestamp) and pick a storage path under `~/.cache/fleet/`.
- [x] 1.2 Implement helpers to compute cheap digests (e.g., count or hash of files inside `backlog/tasks/`) and to validate cache entries against TTL + digest.

## 2. Status Command Updates
- [x] 2.1 Update `fleet status` output to show approximate backlog info immediately (based on cheap digest) and fall back to cached precise counts when valid.
- [x] 2.2 Add background refresh logic that kicks off after rendering: show a spinner/info line while re-fetching backlog counts for stale/mismatched vessels, then persist the refreshed cache entries.
- [x] 2.3 Ensure `--backlog` bypasses cache (always fetch now) and `--no-backlog` suppresses both cache reads and refreshes.
- [x] 2.4 Validate counts after refresh by comparing cache totals with the current cheap digest; if they differ, retry once and emit a warning if still inconsistent.

## 3. Configuration & UX
- [x] 3.1 Add `FLEET_BACKLOG_CACHE_TTL` (hours) to control the cache lifetime, defaulting to 8h when unset/invalid.
- [x] 3.2 Document the caching behaviour, spinner messaging, and env variable in README/help/changelog.
- [x] 3.3 Extend automated tests covering cache hit/miss flows, TTL expiry, digest mismatches, and forced modes (`--backlog`, `--no-backlog`).
