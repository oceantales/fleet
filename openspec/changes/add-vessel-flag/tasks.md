# Tasks: Add Vessel Flag Command

## Command Implementation

- [x] Create `flagVessel` function in `src/commands/vessel.js` (or separate `src/commands/vessel-flag.js`)
- [x] Resolve vessel by name or auto-detect from cwd (reuse `resolveVessel` from vessel.js)
- [x] Validate vessel target dir exists and is a git repo
- [x] Check if git remote `origin` exists (`git remote get-url origin`)
- [x] Set remote: `git remote add origin <url>` or `git remote set-url origin <url>`
- [x] Update vessel's `remote:` field in fleet manifest (read, modify, write)
- [x] Warn if existing manifest remote is not `local` (overriding real remote)
- [x] Implement `--push` flag: `git push -u origin <current-branch>`
- [x] Get current branch via `git branch --show-current`
- [x] Handle push failure: report error, don't roll back remote/manifest changes
- [x] Print summary: remote set, manifest updated, push result

## Manifest Modification

- [x] Read manifest as raw text
- [x] Find the vessel entry by name and update its `remote:` value
- [x] Preserve all other manifest content (comments, crew config, other vessels)
- [x] Use parse-serialize pattern from add.js (parseManifestFile + serializeManifest)
- [x] Validate manifest remains parseable after modification

## CLI Integration

- [x] Add `flag` subcommand routing in `fleet vessel` dispatch (src/cli.js)
- [x] Parse `--push` flag from command args
- [x] Parse vessel name and URL positional arguments
- [x] Handle `fleet vessel flag <url>` (no vessel name, auto-detect)
- [x] Handle `fleet vessel <name> flag <url>` (explicit vessel name)
- [x] Add help text for `fleet vessel flag`
- [x] Update `fleet vessel` and `fleet help vessel` to list `flag` subcommand

## Testing

- [x] Unit test: flag sets git remote origin (new remote)
- [x] Unit test: flag updates existing git remote origin (set-url)
- [x] Unit test: flag updates manifest remote field
- [x] Unit test: flag preserves other manifest content
- [x] Unit test: flag warns on non-placeholder remote override
- [x] Unit test: flag errors on missing vessel target
- [x] Unit test: flag errors on non-git directory
- [x] Unit test: flag errors on missing URL argument
- [x] Unit test: flag auto-detects vessel from cwd
- [x] Integration test: flag with --push pushes to remote
- [x] Integration test: flag with --push reports failure without rollback
- [x] Unit test: fleet vessel help lists flag subcommand
