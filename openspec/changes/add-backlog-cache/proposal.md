## Why
Running `fleet status` now shells out to `backlog tasks list --plain` for every vessel whenever backlog summaries are enabled. Root-level fleets (e.g. `fleet status ~`) can contain dozens of vessels, so the command blocks on many backlog invocations before printing anything. We need a way to keep the first view responsive while still converging to precise To Do / In Progress / Done counts.

## What Changes
- Introduce a two-phase backlog counting strategy: the initial status render uses a fast filesystem-based heuristic (number of files in `backlog/tasks/` or directory hashes), then a background phase refreshes exact counts via the backlog CLI and caches them per vessel.
- Cache precise backlog counts (To Do / In Progress / Done, last observed raw file counts/checksums, fetch timestamp) in a persistent store under `~/.cache/fleet/` with a default TTL of 8 hours, configurable via `FLEET_BACKLOG_CACHE_TTL`.
- During the first status render, display approximate task info (e.g., `(~6 tasks)`) and start a spinner-driven status line informing the user that fresh backlog numbers are being gathered. Subsequent runs swap in cached precise counts so long as the raw `backlog/tasks` footprint still matches the cached digest.
- When the lightweight file count diverges from cached totals (or TTL expires), automatically queue a re-fetch for those vessels after printing status, again showing a brief indicator so users understand why stale entries are reloading.
- Keep `--backlog` as the forced “exact now” mode (skip cache, run backlog immediately), while `--no-backlog` remains cheap-only. Ensure warnings/errors appear if cache refresh fails so users know why numbers are missing.

## Impact
- Specs: `status` capability needs new requirements for cached backlog counts, heuristics, TTL/env control, spinner messaging, and mismatch handling.
- Code: status command output pipeline, backlog integration helpers, persistent cache module, config/env parsing, spinner/progress UI component.
- Docs: README/help updates describing caching behaviour and the new env variable; changelog entry noting the user-visible performance change.
