# Fleet CLI Command Reference

Complete reference for all fleet commands, flags, and usage patterns.

## fleet init

Scaffold a commented `.fleet.yml` in the current directory.

```bash
fleet init
```

Creates a starter manifest with example vessel entries and comments. Edit the generated file to define your fleet.

## fleet acquire

Add a vessel or sub-fleet to the manifest. Three modes of operation:

### Acquire from Remote or Local Path

```bash
fleet acquire <remote|path> [target] [--name <name>] [--description <text>] [--checkout] [--muster] [-y|--yes]
```

| Flag | Description |
|------|-------------|
| `--name <name>` | Override the vessel name (default: derived from remote URL or directory) |
| `--description <text>` | Optional description stored in the manifest |
| `--checkout` | Clone the vessel immediately after adding to manifest |
| `--muster` | Run muster after checkout (requires `--checkout`) |
| `-y, --yes` | Auto-confirm transfer when vessel is already tracked by another fleet |

Target paths are relative to the manifest directory. The vessel name is appended automatically (e.g. `acquire remote.git apps/` creates target `apps/vessel-name`).

Manifest entries may omit `target`; Fleet then uses a directory named like the vessel next to the `.fleet.yml` that defines it.

For local paths without an explicit target, fleet stores a relative path to the existing directory. If the repository is already tracked by a different fleet, fleet prompts to transfer it.

```bash
# From remote URL
fleet acquire git@github.com:org/api.git apps/ --name api

# From local path (keeps existing location)
fleet acquire ~/Projects/blog --name blog

# Acquire and clone immediately
fleet acquire git@github.com:org/service.git --checkout --muster
```

### Include a Sub-Fleet

```bash
fleet acquire --fleet <path> [--name <name>]
fleet acquire path/to/.fleet.yml [--name <name>]
```

Adds another fleet manifest to the current manifest's `includes` list. Passing a `.fleet.yml` file without `--fleet` auto-triggers this mode.

```bash
fleet acquire --fleet ~/work/platform/.fleet.yml --name platform
fleet acquire ../team/fleet.yml   # auto-detects sub-fleet mode
```

### Launch a New Vessel

```bash
fleet acquire --launch <name> [target] [--provider gitlab|github] [--org <org>] [--local-only] [--private|--public]
```

Creates a new git repository from scratch. Initializes a local repo and optionally creates a remote on GitHub or GitLab.

| Flag | Description |
|------|-------------|
| `--provider gitlab\|github` | Create remote repo via `glab`/`gh` CLI |
| `--org <org>` | Organization/group namespace (default: authenticated user) |
| `--local-only` | Create local repo only, ignore `FLEET_DEFAULT_PROVIDER` |
| `--private` | Private repository (default) |
| `--public` | Public repository |

```bash
fleet acquire --launch new-service apps/
fleet acquire --launch docs --provider github --org oceantales --public
fleet acquire --launch experiment --local-only
```

## fleet abandon

Remove a vessel from the manifest.

```bash
fleet abandon <vessel> [--adrift|--scuttle] [-y|--yes]
```

| Flag | Description |
|------|-------------|
| `--adrift` | Remove from manifest only, keep files (default) |
| `--scuttle` | Remove from manifest and delete the target directory |
| `-y, --yes` | Skip confirmation when scuttling |

```bash
fleet abandon old-service              # adrift: manifest only
fleet abandon old-service --scuttle    # also deletes files
fleet abandon old-service --scuttle -y # no confirmation prompt
```

## fleet checkout

Clone all missing vessels to their configured targets. Submodules are cloned recursively by default.

```bash
fleet checkout [--muster]
```

| Flag | Description |
|------|-------------|
| `--muster` | Run crew muster for each vessel after clone |

Skips vessels that already exist at their target path. If the fleet has a crew vessel configured, it is cloned first.

## fleet status

Show branch and git status per vessel. Focuses on repos that need attention.

```bash
fleet status [options] [scope]
```

The optional scope argument accepts a vessel name, sub-fleet name, or manifest path (directory or `.fleet.yml`) to limit the report.

| Flag | Description |
|------|-------------|
| `-a, --all` | Show every vessel, even clean and in-sync ones |
| `-v, --verbose` | Add target-directory and remote-URL detail lines per vessel |
| `-c, --colors` | Force color output (default: auto-detect TTY) |
| `--deep` | Expand sub-fleets into grouped vessel listings |
| `--show-rebase` | Include rebase guidance vs origin/main |
| `--crew` | Append crew muster state and logbook counts |
| `--backlog` | Force backlog task summaries under each vessel |
| `--no-backlog` | Suppress backlog output even if env var is set |

```bash
fleet status                           # vessels needing attention
fleet status -a                        # all vessels
fleet status -v                        # include target/remote details
fleet status api                       # single vessel
fleet status platform                  # scope to sub-fleet
fleet status --deep -a                 # full tree view
fleet status --crew                    # include crew state
fleet status --backlog                 # include backlog tasks
```

Continuous monitoring:

```bash
watch -c -n 5 fleet status --deep -c
```

### Backlog Integration

When `FLEET_STATUS_BACKLOG=true` or `--backlog` is passed, fleet displays task counts (To Do / In Progress / Done) under each vessel. First run shows approximate counts from file counts; exact counts are cached with an 8-hour TTL at `~/.cache/fleet/backlog-counts.json`. Override TTL with `FLEET_BACKLOG_CACHE_TTL=<hours>`.

## fleet update

Fetch and rebase clean vessels onto their remote branch.

```bash
fleet update [--align-flags] [--dry-run] [--yes]
```

Skips dirty, missing, or already up-to-date vessels with warnings.

| Flag | Description |
|------|-------------|
| `--align-flags` | Reflag local `origin` remotes that differ from each vessel's manifest `remote:` before fetching and rebasing. |
| `--dry-run` | Print the reflag plan without changing remotes, fetching, or rebasing. Requires `--align-flags`. |
| `-y, --yes` | Skip the one-time reflag confirmation. Required when a mismatching fleet is run without an interactive terminal. Requires `--align-flags`. |

### Migrating a Fleet to a New Git Host

After changing the vessels' `remote:` values in the relevant manifests, preview and apply the migration in one operation:

```bash
fleet update --align-flags --dry-run
fleet update --align-flags
fleet update --align-flags --yes  # non-interactive automation
```

Fleet aligns the `origin` fetch URL and any explicitly configured `origin` push URL with the manifest remote. When no explicit push URL exists, Fleet preserves Git's normal behavior of pushing to the fetch URL.

## fleet push

Push clean branches that are ahead of their tracking branch.

```bash
fleet push
```

Fetches origin first, then pushes each clean vessel whose branch is ahead. Skips dirty, missing, or in-sync vessels.

## fleet crew init

Scaffold an agents vessel with directory structure, starter templates, git init, and manifest wiring.

```bash
fleet crew init [--name <name>] [--target <path>]
```

| Flag | Description |
|------|-------------|
| `--name <name>` | Override vessel name (default: `agents`) |
| `--target <path>` | Override scaffold directory (default: `<manifest-dir>/<name>`) |

Side effects:
- Creates agents vessel directory with starter templates and subdirectories
- Initializes a git repo with a scaffold commit
- Adds the agents vessel to the manifest
- Wires default `crew:` paths in the manifest
- Preserves existing `crew.*` values (logs warnings on conflicts)

## fleet crew muster

Distribute crew assets into vessel workspaces by creating relative symlinks.

```bash
fleet crew muster [scope] [--dry-run] [--fit-out] [--no-color]
fleet muster [scope] [--dry-run] [--fit-out] [--no-color]       # alias
```

| Flag | Description |
|------|-------------|
| `--dry-run` | Preview planned symlink and config changes without writing |
| `--fit-out` | Fit out missing per-vessel crew stubs under the crew repo `apps/` directory before symlinking |
| `--no-color` | Disable colored muster output (recommended for automation/agents) |
| `[scope]` | Vessel name, sub-fleet name, or manifest path to scope distribution |

Muster performs:
1. Symlinks agent files to each vessel's `.{assistant}/agents/` directory
2. Symlinks command files to `.{assistant}/commands/`
3. Symlinks skill directories to `.{assistant}/skills/`
4. Symlinks `AGENTS.md` and `CLAUDE.md` to vessel roots
5. Distributes cargo config files
6. Injects block content into AGENTS.md files
7. Compiles cross-vessel permissions into assistant config files
8. Manages `.git/info/exclude` entries for symlinked files

When `--fit-out` is provided, muster also creates missing per-vessel crew stubs. Today this creates `apps/<vessel>/AGENTS.md` with a vessel-specific placeholder comment. Without the flag, missing `agents_md` sources still warn and are skipped.

After distributing, muster runs the root manifest's `crew.hooks.post_muster` command, if any (see `crew.md`).

Muster is idempotent: running it multiple times produces the same result. The hook runs each time.

See `references/crew.md` for the full crew provisioning model.

## fleet vessel commission

Bootstrap the vessel (initialize databases, install vendors, compile assets).

```bash
fleet vessel [vessel] commission
```

Runs `scripts.bootstrap` or default `bin/bootstrap` inside the vessel target.

## fleet vessel sail

Start the vessel and its dependencies.

```bash
fleet vessel [vessel] sail
```

Runs `scripts.start` or default `bin/start` inside the vessel target.

## fleet vessel anchor

Stop the vessel.

```bash
fleet vessel [vessel] anchor
```

Runs `scripts.stop` or default `bin/stop` inside the vessel target.

## fleet vessel flag

Set a vessel's remote origin URL.

```bash
fleet vessel [vessel] flag <url> [--push]
```

| Flag | Description |
|------|-------------|
| `--push` | Push the current branch to origin after updating |

Updates both the local git remote and the manifest entry.

## fleet vessel backlog

Proxy the `backlog.md` CLI inside a vessel's target directory.

```bash
fleet vessel [vessel] backlog [<args...>]
```

Provide a vessel name or run from within a vessel directory to auto-detect. Everything after `backlog` is passed to the `backlog` binary.

```bash
fleet vessel api backlog tasks list --plain
fleet vessel backlog tasks add "Fix auth bug"   # auto-detect from cwd
```

## fleet vessel reanchor

Move a vessel's target location within the fleet.

```bash
fleet vessel [vessel] reanchor <new-target> [--name <new-name>]
```

| Flag | Description |
|------|-------------|
| `--name <new-name>` | Also rename the vessel |

The vessel name is appended to the target path automatically. Files are moved physically.

```bash
fleet vessel api reanchor apps/           # moves to apps/api/
fleet vessel api reanchor apps/ --name core-api  # move and rename
```

## fleet vessel transfer

Transfer a vessel from the current fleet to another fleet manifest.

```bash
fleet vessel [vessel] transfer <target-manifest> [new-target]
```

Target may be a `.fleet.yml` file or a directory containing one. The vessel name is appended to the new target path. Files are moved automatically. Uses atomic writes with rollback on failure.

```bash
fleet vessel api transfer ../work/.fleet.yml
fleet vessel api transfer ../work/.fleet.yml services/
```

## fleet logbooks

List or search logbook directories across vessels.

```bash
fleet logbooks [scope]                    # list logbook directories
fleet logbooks search <pattern> [scope]   # search across logbooks
```

Search uses `rg` (ripgrep) when available, falls back to `grep`.

## fleet version

```bash
fleet version
```

Print the installed fleet version.

## fleet help

```bash
fleet help [command]
```

Show general usage or detailed help for a specific command.

## Auto-Detection

Several vessel subcommands support auto-detection: when run from inside a vessel's target directory without specifying a vessel name, fleet detects the vessel from the current working directory. This applies to `flag`, `backlog`, `reanchor`, and `transfer`.
