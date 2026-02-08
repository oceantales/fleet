# Tasks: Add Crew Init Command and Crew Namespace

## Crew Namespace Migration

- [x] Refactor `src/cli.js`: add `crew` command dispatcher routing to subcommands (init, muster)
- [x] Move muster dispatch logic under `crew muster` in the CLI
- [x] Retain `fleet muster` as alias routing to `fleet crew muster`
- [x] Add `fleet crew` help output listing subcommands (init, muster)
- [x] Update top-level `fleet` help to show `crew` namespace instead of `muster`
- [x] Add `fleet crew --help` and `fleet crew init --help` handlers

## Scaffold Engine

- [x] Create `src/commands/crew-init.js` command handler
- [x] Implement target directory resolution: default `<manifest_dir>/agents/`, overridable via `--target`
- [x] Implement vessel name resolution: default `agents`, overridable via `--name`
- [x] Refuse to proceed if target directory already exists (error + exit)
- [x] Create fleet-wide directories: `agents/`, `commands/`, `skills/`
- [x] Create `apps/<vessel>/agents/`, `apps/<vessel>/commands/`, `apps/<vessel>/skills/` for each existing vessel
- [x] Write `.gitkeep` files in all leaf directories under `apps/`
- [x] Handle fleet with no vessels (create `apps/` with README only)

## Starter Templates

- [x] Write `AGENTS.md` template with documented instructions and conventions
- [x] Write `CLAUDE.md` template with placeholder sections
- [x] Write `skills/example/SKILL.md` template with skill format example
- [x] Write `commands/example.md` template with command format example
- [x] Write `agents/example.md` template showing universal agent format
- [x] Write `agents/example.opencode.md` template showing assistant-suffixed convention
- [x] Include comments in templates explaining naming conventions and routing behavior

## Git Initialization

- [x] Run `git init` in the new agents vessel directory
- [x] Stage all scaffold files with `git add .`
- [x] Create initial commit with message identifying Fleet scaffold origin

## Manifest Wiring

- [x] Acquire the new vessel into the manifest (reuse `addVessel` from acquire.js or equivalent)
- [x] Add/update top-level `crew:` block pointing to vessel's fleet-wide dirs
- [x] Add vessel-level `crew:` overrides for each existing vessel pointing to `apps/<vessel>/` dirs
- [x] Handle case where manifest already has `crew:` (merge, warn on conflicts)
- [x] Ensure manifest remains valid YAML after modification

## CLI Integration

- [x] Parse `--name <name>` and `--target <path>` flags
- [x] Pass fleet config (vessels list, manifest path) to crew-init handler
- [x] Print summary of actions taken (dirs created, vessel acquired, crew wired)

## Testing

- [x] Unit test: scaffold creates correct directory structure
- [x] Unit test: scaffold creates all expected template files
- [x] Unit test: per-vessel dirs created for existing fleet vessels
- [x] Unit test: empty fleet gets scaffold without per-vessel dirs
- [x] Unit test: refuses to overwrite existing target directory
- [x] Unit test: custom --name and --target flags work
- [x] Integration test: git repo initialized with scaffold commit
- [x] Integration test: manifest updated with vessel entry and crew config
- [x] Integration test: fleet crew muster works after init (end-to-end)
- [x] Unit test: fleet muster alias routes to fleet crew muster
- [x] Unit test: fleet crew help lists subcommands
- [x] Unit test: fleet crew init --help shows usage
