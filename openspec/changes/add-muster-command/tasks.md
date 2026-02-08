# Tasks: Add Muster Command

## Core Muster Engine

- [ ] Create `src/commands/muster.js` command handler
- [ ] Implement crew resolution: merge fleet-level + vessel-level crew per vessel
- [ ] Implement relative symlink creation helper (compute relative path from target to source)
- [ ] Implement agent filename convention router (`<name>.<assistant>.md` detection and routing)
- [ ] Implement broken symlink scanner and cleanup for assistant directories
- [ ] Implement `.git/info/exclude` management (add entries, avoid duplicates)
- [ ] Implement existing file protection (skip regular files, update stale symlinks)
- [ ] Create assistant directories (`.claude/`, `.opencode/agents/`, etc.) as needed

## Resource Distribution

- [ ] Distribute agent files with assistant-specific routing
- [ ] Distribute command files to all configured assistants
- [ ] Distribute skill directories to all configured assistants
- [ ] Distribute root instruction files (AGENTS.md, CLAUDE.md) to vessel roots
- [ ] Distribute cargo directories to vessel roots

## Command Interface

- [ ] Parse scope argument (vessel name, sub-fleet, or manifest path)
- [ ] Implement `--dry-run` flag with formatted output of planned operations
- [ ] Add muster to CLI command dispatcher in `src/cli.js`
- [ ] Add help text for `fleet muster`
- [ ] Implement summary output (created, updated, skipped, removed counts)

## Checkout and Acquire Integration

- [ ] Add `--muster` flag to `fleet checkout`
- [ ] Run muster per vessel after successful clone when `--muster` is set
- [ ] Add `--checkout` flag to `fleet acquire` (if not already present)
- [ ] Add `--muster` flag to `fleet acquire`
- [ ] Chain: acquire -> checkout -> muster when both flags provided

## Testing

- [ ] Unit tests for relative symlink path computation
- [ ] Unit tests for agent filename convention routing
- [ ] Unit tests for crew merge resolution (fleet + vessel, vessel wins)
- [ ] Unit tests for broken symlink cleanup
- [ ] Unit tests for git exclude management
- [ ] Unit tests for existing file protection
- [ ] Integration test: muster creates correct symlinks for a multi-vessel fleet
- [ ] Integration test: dry run produces output but no filesystem changes
- [ ] Integration test: muster is idempotent (second run changes nothing)
- [ ] Integration test: checkout --muster clones and musters
- [ ] Integration test: muster with scoped vessel target

## Documentation

- [ ] Update README.md with `fleet muster` command documentation
- [ ] Document crew configuration examples in README.md
- [ ] Document agent filename convention in README.md
