# Tasks: Add Crew Init Command and Crew Namespace

## Crew Namespace Migration

- [ ] Refactor `src/cli.js`: add `crew` command dispatcher routing to subcommands (init, muster)
- [ ] Move muster dispatch logic under `crew muster` in the CLI
- [ ] Retain `fleet muster` as alias routing to `fleet crew muster`
- [ ] Add `fleet crew` help output listing subcommands (init, muster)
- [ ] Update top-level `fleet` help to show `crew` namespace instead of `muster`
- [ ] Add `fleet crew --help` and `fleet crew init --help` handlers

## Scaffold Engine

- [ ] Create `src/commands/crew-init.js` command handler
- [ ] Implement target directory resolution: default `<manifest_dir>/agents/`, overridable via `--target`
- [ ] Implement vessel name resolution: default `agents`, overridable via `--name`
- [ ] Refuse to proceed if target directory already exists (error + exit)
- [ ] Create fleet-wide directories: `agents/`, `commands/`, `skills/`
- [ ] Create `apps/<vessel>/agents/`, `apps/<vessel>/commands/`, `apps/<vessel>/skills/` for each existing vessel
- [ ] Write `.gitkeep` files in all leaf directories under `apps/`
- [ ] Handle fleet with no vessels (create `apps/` with README only)

## Starter Templates

- [ ] Write `AGENTS.md` template with documented instructions and conventions
- [ ] Write `CLAUDE.md` template with placeholder sections
- [ ] Write `skills/example/SKILL.md` template with skill format example
- [ ] Write `commands/example.md` template with command format example
- [ ] Write `agents/example.md` template showing universal agent format
- [ ] Write `agents/example.opencode.md` template showing assistant-suffixed convention
- [ ] Include comments in templates explaining naming conventions and routing behavior

## Git Initialization

- [ ] Run `git init` in the new agents vessel directory
- [ ] Stage all scaffold files with `git add .`
- [ ] Create initial commit with message identifying Fleet scaffold origin

## Manifest Wiring

- [ ] Acquire the new vessel into the manifest (reuse `addVessel` from acquire.js or equivalent)
- [ ] Add/update top-level `crew:` block pointing to vessel's fleet-wide dirs
- [ ] Add vessel-level `crew:` overrides for each existing vessel pointing to `apps/<vessel>/` dirs
- [ ] Handle case where manifest already has `crew:` (merge, warn on conflicts)
- [ ] Ensure manifest remains valid YAML after modification

## CLI Integration

- [ ] Parse `--name <name>` and `--target <path>` flags
- [ ] Pass fleet config (vessels list, manifest path) to crew-init handler
- [ ] Print summary of actions taken (dirs created, vessel acquired, crew wired)

## Testing

- [ ] Unit test: scaffold creates correct directory structure
- [ ] Unit test: scaffold creates all expected template files
- [ ] Unit test: per-vessel dirs created for existing fleet vessels
- [ ] Unit test: empty fleet gets scaffold without per-vessel dirs
- [ ] Unit test: refuses to overwrite existing target directory
- [ ] Unit test: custom --name and --target flags work
- [ ] Integration test: git repo initialized with scaffold commit
- [ ] Integration test: manifest updated with vessel entry and crew config
- [ ] Integration test: fleet crew muster works after init (end-to-end)
- [ ] Unit test: fleet muster alias routes to fleet crew muster
- [ ] Unit test: fleet crew help lists subcommands
- [ ] Unit test: fleet crew init --help shows usage
