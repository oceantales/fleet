# Tasks: Add Vessel Flag Command

## Command Implementation

- [ ] Create `flagVessel` function in `src/commands/vessel.js` (or separate `src/commands/vessel-flag.js`)
- [ ] Resolve vessel by name or auto-detect from cwd (reuse `resolveVessel` from vessel.js)
- [ ] Validate vessel target dir exists and is a git repo
- [ ] Check if git remote `origin` exists (`git remote get-url origin`)
- [ ] Set remote: `git remote add origin <url>` or `git remote set-url origin <url>`
- [ ] Update vessel's `remote:` field in fleet manifest (read, modify, write)
- [ ] Warn if existing manifest remote is not `local` (overriding real remote)
- [ ] Implement `--push` flag: `git push -u origin <current-branch>`
- [ ] Get current branch via `git branch --show-current`
- [ ] Handle push failure: report error, don't roll back remote/manifest changes
- [ ] Print summary: remote set, manifest updated, push result

## Manifest Modification

- [ ] Read manifest as raw text
- [ ] Find the vessel entry by name and update its `remote:` value
- [ ] Preserve all other manifest content (comments, crew config, other vessels)
- [ ] Use parse-serialize pattern from add.js (parseManifestFile + serializeManifest)
- [ ] Validate manifest remains parseable after modification

## CLI Integration

- [ ] Add `flag` subcommand routing in `fleet vessel` dispatch (src/cli.js)
- [ ] Parse `--push` flag from command args
- [ ] Parse vessel name and URL positional arguments
- [ ] Handle `fleet vessel flag <url>` (no vessel name, auto-detect)
- [ ] Handle `fleet vessel <name> flag <url>` (explicit vessel name)
- [ ] Add help text for `fleet vessel flag`
- [ ] Update `fleet vessel` and `fleet help vessel` to list `flag` subcommand

## Testing

- [ ] Unit test: flag sets git remote origin (new remote)
- [ ] Unit test: flag updates existing git remote origin (set-url)
- [ ] Unit test: flag updates manifest remote field
- [ ] Unit test: flag preserves other manifest content
- [ ] Unit test: flag warns on non-placeholder remote override
- [ ] Unit test: flag errors on missing vessel target
- [ ] Unit test: flag errors on non-git directory
- [ ] Unit test: flag errors on missing URL argument
- [ ] Unit test: flag auto-detects vessel from cwd
- [ ] Integration test: flag with --push pushes to remote
- [ ] Integration test: flag with --push reports failure without rollback
- [ ] Unit test: fleet vessel help lists flag subcommand
