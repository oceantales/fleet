# Fleet Manifest Reference

The `.fleet.yml` manifest defines all vessels, their remotes, target directories, crew configuration, and sub-fleet includes. Fleet uses a purpose-built YAML parser (no anchors, no multi-line strings, no references).

## Manifest Discovery

Fleet searches for `.fleet.yml` in this order:

1. Current working directory, walking upward through parent directories
2. `~/.config/fleet/fleet.yml` (user-global fallback)

## Minimal Manifest

```yaml
vessels:
  - name: api
    remote: git@github.com:org/api.git
```

## Full Schema

```yaml
includes:                          # Optional: sub-fleet manifests
  - path/to/other/fleet.yml        # Simple path
  - path: path/to/fleet.yml        # Object form with optional name
    name: "Platform Fleet"

crew:                              # Optional: fleet-level crew config
  assistants:                      # Which assistants to distribute to
    - claude
    - opencode
    - codex
    - gemini
    - hermes
  agents: crew/agents/             # Agent markdown files
  commands: crew/commands/         # Slash command definitions
  skills: crew/skills/             # Skill directories
  agents_md: crew/AGENTS.md        # Root AGENTS.md instruction file
  claude_md: crew/CLAUDE.md        # Root CLAUDE.md file (Claude-specific)
  cargo:                           # Config files to distribute
    opencode:
      source: crew/config/opencode.json
      target: opencode.json
    claude_settings:
      source: crew/config/claude-settings.json
      target: .claude/settings.local.json
    simple_cargo: crew/cargo/file  # Shorthand: source only, target = filename
  coupled:                         # Vessel groups with mutual write access
    - [core, dogwatch]               # Two-vessel pair
    - [core, lanyard, billing]        # Three-vessel group (all pairs get write)
  logbooks:                        # Documentation directories to track
    - doc/research
    - doc/reviews
  blocks:                          # Content blocks injected into AGENTS.md
    - id: SECURITY                 # Block identifier for markers
      source: config/security.md   # Content source file (relative to manifest)

vessels:                           # Required: list of managed repositories
  - name: api                      # Required: unique identifier
    remote: git@github.com:o/a.git # Required: git remote URL
    target: repos/api              # Optional: checkout directory
    branch: main                   # Optional: default branch (default: main)
    description: "API gateway"     # Optional: human-readable description
    crew:                          # Optional: vessel-level crew overrides
      agents: crew/apps/api/agents/
      logbooks:
        - doc/worklogs
```

### Vessel Fields

| Field | Required | Description |
|-------|----------|-------------|
| `name` | Yes | Unique vessel identifier across the fleet |
| `remote` | Yes | Git remote URL (SSH or HTTPS) |
| `target` | No | Checkout directory (relative to manifest or absolute). Defaults to a folder named like the vessel next to the defining `.fleet.yml` |
| `branch` | No | Default branch name (default: `main`) |
| `description` | No | Human-readable description |
| `flagship` | No | Parent vessel name this vessel reports to (same manifest only) |
| `crew` | No | Vessel-level crew overrides (merged with fleet crew) |

### Flagship Hierarchy

Vessels can declare a `flagship` to establish ownership chains within a single manifest. A vessel without a `flagship` is itself a flagship (top of its chain). Flagships are looked up only within the manifest that defines the vessel and are orthogonal to `crew.coupled`.

```yaml
vessels:
  - name: api-gateway
    remote: git@github.com:org/api-gateway.git

  - name: auth-service
    remote: git@github.com:org/auth-service.git
    flagship: api-gateway

  - name: billing-worker
    remote: git@github.com:org/billing-worker.git
    flagship: user-service
```

Fleet warns (but does not fail) if a `flagship` references an unknown vessel name or if a cyclic chain is detected.

### Legacy Support

Manifests using the `boats` key instead of `vessels` are supported but deprecated. Prefer `vessels` in new manifests.

## Includes (Sub-Fleets)

Manifests can include other manifests for layered fleet management:

```yaml
# ~/.config/fleet/fleet.yml (personal global)
includes:
  - ~/work/team/fleet.yml
  - ~/work/platform/fleet.yml

vessels:
  - name: dotfiles
    remote: git@github.com:user/dotfiles.git
    target: ~/dotfiles
```

Include behavior:
- Included vessels are resolved recursively
- Cycle detection prevents infinite loops
- Each included manifest can define its own `crew:` applying to its vessels
- Included manifests can themselves include other manifests
- Paths resolve relative to the manifest that defines them
- Absolute paths and `~` expansion are supported

Include formats:

```yaml
includes:
  - path/to/fleet.yml              # Simple path string
  - path: path/to/fleet.yml        # Object with optional name
    name: "Team Fleet"
```

## Path Resolution

- **Vessel targets**: Resolve relative to the manifest directory that defines the vessel
- **Omitted vessel targets**: Resolve to `<manifest directory>/<vessel name>`
- **Crew paths**: Resolve relative to the manifest that defines the crew section
- **Absolute paths** and `~` (home directory) are expanded
- Vessel targets should stay inside the fleet root directory tree for portable relative paths between siblings (required for cross-vessel permissions)

## Environment Variables

Configure via `~/.config/fleet/.env` or `.env` in the current directory:

| Variable | Default | Description |
|----------|---------|-------------|
| `FLEET_DEFAULT_PROVIDER` | (none) | Default provider for `--launch`: `gitlab` or `github` |
| `FLEET_DEFAULT_VISIBILITY` | (none) | Default repo visibility: `public` or `private` |
| `FLEET_DEFAULT_BRANCH` | `main` | Default git branch name for new vessels |
| `FLEET_STATUS_BACKLOG` | `false` | Enable backlog task display in `fleet status` |
| `FLEET_BACKLOG_CACHE_TTL` | `8` | Hours to cache backlog counts |

Environment files load in order (later values do not override earlier ones):
1. `~/.config/fleet/.env`
2. `.env` in the current working directory

## YAML Parser Limitations

Fleet's built-in YAML parser intentionally omits some YAML 1.2 features to stay dependency-free:

- No anchors or references (`&` / `*`)
- No multi-line strings (`|`, `>`)
- Limited nested structure depth (scalars, mappings, sequences)
- Supports: flow syntax, comments, quoted strings

When hitting limitations, split data across multiple manifests using `includes`.

## Common Patterns

### Personal + Work Layering

```yaml
# ~/.config/fleet/fleet.yml
includes:
  - ~/work/team/.fleet.yml
  - ~/work/platform/.fleet.yml

vessels:
  - name: blog
    remote: git@github.com:user/blog.git
    target: ~/Projects/personal/blog
```

### Monorepo-Adjacent

```yaml
vessels:
  - name: core
    remote: git@github.com:org/core.git
    target: packages/core
  - name: web
    remote: git@github.com:org/web.git
    target: packages/web
  - name: mobile
    remote: git@github.com:org/mobile.git
    target: packages/mobile

crew:
  coupled:
    - [core, web, mobile]
```

### Multi-Team Fleet

```yaml
includes:
  - teams/frontend/.fleet.yml
  - teams/backend/.fleet.yml
  - teams/infra/.fleet.yml

crew:
  assistants: [claude, opencode]
  agents: crew/agents/
  agents_md: crew/AGENTS.md
```
