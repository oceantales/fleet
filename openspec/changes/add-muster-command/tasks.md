# Tasks: Add Muster Command

## Core Muster Engine

- [x] Create `src/commands/muster.js` command handler
- [x] Implement crew resolution: merge fleet-level + vessel-level crew per vessel
- [x] Implement relative symlink creation helper (compute relative path from target to source)
- [x] Implement agent filename convention router (`<name>.<assistant>.md` detection and routing)
- [x] Implement broken symlink scanner and cleanup for assistant directories
- [x] Implement `.git/info/exclude` management (add entries, avoid duplicates)
- [x] Implement existing file protection (skip regular files, update stale symlinks)
- [x] Create assistant directories (`.claude/`, `.opencode/agents/`, etc.) as needed

## Resource Distribution

- [x] Distribute agent files with assistant-specific routing
- [x] Distribute command files to all configured assistants
- [x] Distribute skill directories to all configured assistants
- [x] Distribute root instruction files (AGENTS.md, CLAUDE.md) to vessel roots
- [x] Distribute cargo directories to vessel roots

## Command Interface

- [x] Parse scope argument (vessel name, sub-fleet, or manifest path)
- [x] Implement `--dry-run` flag with formatted output of planned operations
- [x] Add muster to CLI command dispatcher in `src/cli.js`
- [x] Add help text for `fleet muster`
- [x] Implement summary output (created, updated, skipped, removed counts)

## Checkout and Acquire Integration

- [x] Add `--muster` flag to `fleet checkout`
- [x] Run muster per vessel after successful clone when `--muster` is set
- [x] Add `--checkout` flag to `fleet acquire` (if not already present)
- [x] Add `--muster` flag to `fleet acquire`
- [x] Chain: acquire -> checkout -> muster when both flags provided

## Testing

- [x] Unit tests for relative symlink path computation
- [x] Unit tests for agent filename convention routing
- [x] Unit tests for crew merge resolution (fleet + vessel, vessel wins)
- [x] Unit tests for broken symlink cleanup
- [x] Unit tests for git exclude management
- [x] Unit tests for existing file protection
- [x] Integration test: muster creates correct symlinks for a multi-vessel fleet
- [x] Integration test: dry run produces output but no filesystem changes
- [x] Integration test: muster is idempotent (second run changes nothing)
- [x] Integration test: checkout --muster clones and musters
- [x] Integration test: muster with scoped vessel target

## Documentation

- [x] Update README.md with `fleet muster` command documentation
- [x] Document crew configuration examples in README.md
- [x] Document agent filename convention in README.md
