---
name: fleet
description: Manage multiple git repositories (vessels) from a YAML manifest using Fleet CLI. Use when running fleet commands (status, checkout, muster, acquire, push, update), editing .fleet.yml manifests, managing vessel lifecycle (acquire, abandon, reanchor, transfer), or distributing AI assistant crew assets across repos. Not for developing fleet itself or for single-repo git operations.
---

# Fleet

Fleet is a Node.js CLI (`@oceantales/fleet`) for managing multiple git repositories from a single `.fleet.yml` manifest. It uses nautical terminology: repositories are **vessels**, the manifest is the **fleet**, and AI assistant configs are the **crew**.

## When to Use

- Running fleet commands: `fleet status`, `fleet checkout`, `fleet muster`, `fleet acquire`
- Creating or editing `.fleet.yml` manifests
- Adding, removing, moving, or transferring vessels between fleets
- Distributing AI coding assistant assets (agents, commands, skills, permissions) across repos
- Checking status across all managed repositories

Not for: single-repo git operations (use git directly), developing fleet itself, or OpenSpec change proposals (use the openspec skill).

## Nautical Terminology

Fleet uses nautical metaphors throughout. Use these terms in commands, output, and communication:

| Term | Meaning |
|------|---------|
| **Vessel** | A git repository managed by fleet |
| **Fleet** | The collection of all managed vessels |
| **Manifest** | The `.fleet.yml` configuration file |
| **Crew** | AI assistant assets (agents, commands, skills) |
| **Muster** | Distributing crew assets into vessel workspaces |
| **Acquire** | Adding a new vessel to the fleet |
| **Abandon** | Removing a vessel (adrift = keep files, scuttle = delete) |
| **Reanchor** | Moving a vessel's target directory |
| **Transfer** | Moving a vessel between fleet manifests |
| **Cargo** | Configuration files distributed to vessels |
| **Coupled** | Vessels with mutual write access |
| **Logbooks** | Documentation directories tracked per vessel |
| **Berth** | A vessel's target directory location |
| **Flagship** | A vessel that leads a squadron; other vessels report to it |
| **Squadron** | All vessels (direct and indirect) under a given flagship |
| **Commission** | Bootstrap / setup the vessel (run bootstrap script) |
| **Sail** | Start the vessel (run start script) |
| **Anchor** | Stop the vessel (run stop script) |

## Command Quick Reference

| Command | Purpose |
|---------|---------|
| `fleet init` | Scaffold a `.fleet.yml` in the current directory |
| `fleet acquire <remote\|path>` | Add a vessel from a URL or local path |
| `fleet acquire --launch <name>` | Create a new vessel from scratch |
| `fleet acquire --fleet <path>` | Include a sub-fleet manifest |
| `fleet abandon <vessel>` | Remove a vessel (default: adrift) |
| `fleet checkout` | Clone all missing vessels |
| `fleet status` | Show git status per vessel |
| `fleet update` | Fetch and rebase clean vessels |
| `fleet push` | Push branches ahead of origin |
| `fleet crew init` | Scaffold and acquire an agents vessel, then wire crew config |
| `fleet crew muster` / `fleet muster` | Distribute crew assets via symlinks |
| `fleet vessel <v> flag <url>` | Set a vessel's remote origin |
| `fleet vessel <v> reanchor <path>` | Move a vessel's target |
| `fleet vessel <v> transfer <manifest>` | Transfer vessel to another fleet |
| `fleet vessel <v> backlog` | Proxy backlog CLI inside a vessel |
| `fleet vessel <v> commission` | Bootstrap the vessel (DB, vendors, assets) |
| `fleet vessel <v> sail` | Start the vessel |
| `fleet vessel <v> anchor` | Stop the vessel |
| `fleet logbooks` | List logbook directories |
| `fleet logbooks search <pattern>` | Search across logbooks |
| `fleet version` | Print the installed Fleet version |

Run `fleet help <command>` for flags and detailed usage of any command.

## Core Workflows

### Initial Setup

```bash
fleet init                          # Create .fleet.yml stub
fleet acquire git@host:repo.git     # Add vessels
fleet checkout                      # Clone all missing vessels
```

### Daily Operations

```bash
fleet status                        # See which vessels need attention
fleet status --deep -a              # Expanded view of all fleets/vessels
fleet update                        # Rebase clean vessels
fleet push                          # Push branches ahead of origin
```

### Crew Distribution

```bash
fleet crew init                     # Scaffold agents vessel (first time)
fleet crew muster                   # Distribute crew assets to all vessels
fleet crew muster --dry-run         # Preview changes without writing
fleet crew muster --no-color        # Plain output for automation/agents
fleet status --crew                 # Verify crew state per vessel
```

### Vessel Lifecycle

```bash
fleet acquire <remote> [target]     # Acquire from remote
fleet acquire ~/path/to/repo        # Acquire existing local repo
fleet acquire --launch api          # Create new vessel
fleet abandon api                   # Remove (keep files)
fleet abandon api --scuttle         # Remove and delete files
fleet vessel api reanchor apps/     # Move to apps/api/
fleet vessel api transfer ../other/.fleet.yml  # Transfer to another fleet
```

## Manifest Discovery

Fleet searches for `.fleet.yml` in this order:
1. Current directory (walking upward)
2. `~/.config/fleet/fleet.yml` (user-global fallback)

Manifests can include other manifests for layering (e.g. personal + work fleets).

## References

- Read `references/commands.md` for full CLI reference with all flags, options, and examples.
- Read `references/manifest.md` for `.fleet.yml` schema, includes, environment variables, and configuration patterns.
- Read `references/crew.md` for crew provisioning: muster workflow, agent routing, cross-vessel permissions, config composition, coupled groups, and the post-muster hook.
