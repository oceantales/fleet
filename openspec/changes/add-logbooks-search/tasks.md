# Tasks: Add Logbooks Search and Status Integration

## Logbooks Search Command

- [ ] Create `src/commands/logbooks.js` command handler
- [ ] Implement logbook directory resolution per vessel (fleet + vessel level, merged)
- [ ] Detect `rg` availability on PATH; fall back to `grep -rn`
- [ ] Implement search execution: spawn rg/grep per vessel per logbook directory
- [ ] Format search results: `vessel_name:relative_path:line_number:content`
- [ ] Implement scope argument parsing (vessel name, sub-fleet, manifest path)
- [ ] Handle missing vessels (skip with note)
- [ ] Handle missing logbook directories (skip silently)
- [ ] Handle no-match exit cleanly (message, exit 0)

## Logbooks List Subcommand

- [ ] Implement `fleet logbooks` (no search) to list resolved logbook dirs
- [ ] Show vessel name, logbook path, existence indicator per entry
- [ ] Support scope argument for single vessel/sub-fleet

## Status Crew Integration

- [ ] Add `--crew` flag to status command argument parsing
- [ ] Implement crew state detection per vessel: check for expected symlinks
- [ ] Classify crew state: `mustered` (all correct), `stale` (wrong/missing links), `not mustered` (none)
- [ ] Count configured assistants per vessel
- [ ] Count configured logbook dirs and check existence per vessel
- [ ] Format crew info inline with existing status line (bold names, color states)
- [ ] Respect `NO_COLOR` and non-TTY output for crew status

## Command Interface

- [ ] Add `logbooks` command to CLI dispatcher in `src/cli.js`
- [ ] Add help text for `fleet logbooks` and `fleet logbooks search`
- [ ] Route `fleet logbooks search <pattern> [scope]` vs `fleet logbooks [scope]`

## Testing

- [ ] Unit tests for logbook directory resolution and merging
- [ ] Unit tests for search result formatting
- [ ] Unit tests for rg/grep fallback detection
- [ ] Integration test: search finds content across multiple vessels
- [ ] Integration test: search respects scope argument
- [ ] Integration test: search with no matches exits cleanly
- [ ] Integration test: list shows logbook dirs with existence status
- [ ] Unit tests for crew state detection logic
- [ ] Integration test: status --crew shows muster states
- [ ] Integration test: status without --crew unchanged

## Documentation

- [ ] Update README.md with `fleet logbooks` and `fleet logbooks search` documentation
- [ ] Update README.md with `fleet status --crew` documentation
- [ ] Document logbooks configuration examples
