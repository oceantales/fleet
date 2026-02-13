# Tasks: Add Logbooks Search and Status Integration

## Logbooks Search Command

- [x] Create `src/commands/logbooks.js` command handler
- [x] Implement logbook directory resolution per vessel (fleet + vessel level, merged)
- [x] Detect `rg` availability on PATH; fall back to `grep -rn`
- [x] Implement search execution: spawn rg/grep per vessel per logbook directory
- [x] Format search results: `vessel_name:relative_path:line_number:content`
- [x] Implement scope argument parsing (vessel name, sub-fleet, manifest path)
- [x] Handle missing vessels (skip with note)
- [x] Handle missing logbook directories (skip silently)
- [x] Handle no-match exit cleanly (message, exit 0)

## Logbooks List Subcommand

- [x] Implement `fleet logbooks` (no search) to list resolved logbook dirs
- [x] Show vessel name, logbook path, existence indicator per entry
- [x] Support scope argument for single vessel/sub-fleet

## Status Crew Integration

- [x] Add `--crew` flag to status command argument parsing
- [x] Implement crew state detection per vessel: check for expected symlinks
- [x] Classify crew state: `mustered` (all correct), `stale` (wrong/missing links), `not mustered` (none)
- [x] Count configured assistants per vessel
- [x] Count configured logbook dirs and check existence per vessel
- [x] Format crew info inline with existing status line (bold names, color states)
- [x] Respect `NO_COLOR` and non-TTY output for crew status

## Command Interface

- [x] Add `logbooks` command to CLI dispatcher in `src/cli.js`
- [x] Add help text for `fleet logbooks` and `fleet logbooks search`
- [x] Route `fleet logbooks search <pattern> [scope]` vs `fleet logbooks [scope]`

## Testing

- [x] Unit tests for logbook directory resolution and merging
- [x] Unit tests for search result formatting
- [x] Unit tests for rg/grep fallback detection
- [x] Integration test: search finds content across multiple vessels
- [x] Integration test: search respects scope argument
- [x] Integration test: search with no matches exits cleanly
- [x] Integration test: list shows logbook dirs with existence status
- [x] Unit tests for crew state detection logic
- [x] Integration test: status --crew shows muster states
- [x] Integration test: status without --crew unchanged

## Documentation

- [x] Update README.md with `fleet logbooks` and `fleet logbooks search` documentation
- [x] Update README.md with `fleet status --crew` documentation
- [x] Document logbooks configuration examples
