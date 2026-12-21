# Crew Provisioning Reference

Fleet's crew system distributes AI coding assistant assets (agents, commands, skills, permissions) across all managed vessels via symlinks. The crew lives in a dedicated agents vessel and `fleet crew muster` distributes it.

## Supported Assistants

| Assistant | Config Directory | Config File |
|-----------|-----------------|-------------|
| Claude Code | `.claude/` | `.claude/settings.local.json` |
| OpenCode | `.opencode/` | `opencode.json` |
| Codex | `.codex/` | (none) |
| Gemini | `.gemini/` | (none) |

## Setting Up Crew

### 1. Initialize the Agents Vessel

```bash
fleet crew init [--name agents] [--target crew/]
```

This scaffolds:
- Directory structure with `agents/`, `commands/`, `skills/`, `config/`, `cargo/` subdirectories
- Starter templates for agent files
- A git repo with an initial commit
- Manifest entry for the agents vessel
- Default `crew:` paths wired in the manifest

### 2. Configure the Manifest

Define crew paths in the fleet-level `crew:` section of `.fleet.yml`:

```yaml
crew:
  assistants: [claude, opencode, codex, gemini]
  agents: crew/agents/
  commands: crew/commands/
  skills: crew/skills/
  agents_md: crew/AGENTS.md
  claude_md: crew/CLAUDE.md
  writable_paths:
    - apps/{vessel}/skills/**
    - openspec/**
  cargo:
    opencode:
      source: crew/config/opencode.json
      target: opencode.json
    claude_settings:
      source: crew/config/claude-settings.json
      target: .claude/settings.local.json
  coupled:
    - [core, dogwatch]
  logbooks:
    - doc/research
    - doc/reviews
  blocks:
    - id: SECURITY
      source: config/security.md
  hooks:
    post_muster: crew/bin/provide-generated-assets
```

### 3. Run Muster

```bash
fleet crew muster           # distribute to all vessels
fleet crew muster api       # scope to a single vessel
fleet crew muster --dry-run # preview without writing
fleet crew muster --no-color # plain output for automation/agents
```

## Merge Rules

Fleet-level `crew:` applies to every vessel in the same manifest. Vessel-level `crew:` entries merge with fleet-level crew; vessel values take precedence.

| Key | Merge Behavior |
|-----|---------------|
| `assistants` | Vessel assistants must be a subset of fleet assistants. If omitted, fleet assistants apply. |
| `agents` | Vessel paths listed first, then fleet paths (deduplicated) |
| `commands` | Vessel paths listed first, then fleet paths (deduplicated) |
| `skills` | Merged by directory name; vessel skills override same-named fleet skills |
| `cargo` | Merged by name; vessel cargo overrides fleet cargo with same key |
| `logbooks` | Union of fleet and vessel lists (deduplicated) |
| `agents_md` | Vessel value overrides fleet value |
| `claude_md` | Vessel value overrides fleet value |
| `writable_paths` | Vessel paths listed first, then fleet paths (deduplicated) |
| `hooks` | Manifest level only; rejected in a vessel's `crew:` |

Included sub-fleet manifests can define their own `crew:` which applies to vessels in that sub-fleet instead of the root crew. Their `hooks` never run (see Post-Muster Hook).

## Agent Routing

Agent files in the `crew.agents` directory follow suffix-based routing:

| Pattern | Behavior |
|---------|----------|
| `name.md` | Universal: ships to every configured assistant |
| `name.claude.md` | Ships only to Claude Code (suffix stripped during distribution) |
| `name.opencode.md` | Ships only to OpenCode |
| `name.codex.md` | Ships only to Codex |
| `name.gemini.md` | Ships only to Gemini |
| `name.custom.md` | Unknown suffix: skipped with a warning |

## Muster Distribution

When `fleet crew muster` runs, it:

1. **Agents**: Symlinks agent `.md` files to `.<assistant>/agents/` per routing rules
2. **Commands**: Symlinks command files to `.<assistant>/commands/`
3. **Skills**: Symlinks skill directories to `.<assistant>/skills/`
4. **AGENTS.md / CLAUDE.md**: Symlinks root instruction files to vessel root
5. **Cargo**: Symlinks or copies config files to their target paths
6. **Blocks**: Injects content into AGENTS.md using `<!-- ID:START -->` / `<!-- ID:END -->` markers
7. **Permissions**: Compiles cross-vessel permissions into assistant config files
8. **Git excludes**: Manages `.git/info/exclude` entries for all symlinked files

## Post-Muster Hook

`crew.hooks.post_muster` runs one command after all files are distributed, for assets that have to be generated on the machine:

```yaml
crew:
  hooks:
    post_muster: crew/bin/provide-generated-assets             # runs in a shell
    # post_muster: [crew/bin/provide-generated-assets, --quiet] # one command with arguments, no shell
```

- Runs once per `fleet crew muster`, `fleet checkout --muster` or `fleet acquire --checkout --muster`, also when the run is scoped. `fleet crew muster` runs it every time; a checkout that musters nothing does not run it.
- Runs in the manifest's directory. `--dry-run` shows it without running it.
- Only the root manifest's hook runs. Hooks of included manifests are reported and skipped, because an include may belong to someone else. The root is the manifest found from the working directory, so running Fleet inside an included fleet runs that fleet's hook.
- If the hook fails, the distributed files stay in place and Fleet exits non-zero.

Never add or change a hook without the user's approval: it executes code on every muster.

## Cross-Vessel Permissions

Fleet automatically injects cross-vessel permission entries into OpenCode and Claude config files during muster.

### Read Access (Default)

Every in-tree vessel gets read access to every sibling vessel via `external_directory` entries. No configuration needed beyond having multiple vessels under the same fleet root.

### Write Access (Coupled Groups)

`crew.coupled` declares groups of vessels with mutual write access:

```yaml
crew:
  coupled:
    - [core, dogwatch]           # 2 vessels: 1 pair
    - [core, lanyard, billing]    # 3 vessels: 3 pairs
```

Groups of N names expand to N*(N-1)/2 write-access pairs.

**Important**: being listed in a coupled group makes a vessel writable from *all other fleet vessels*, not just its declared group partners. Coupled status is org-wide; per-vessel write scoping is not currently supported.

Vessels not in any coupled group are generated as read-only:
- OpenCode: `edit: deny` in `opencode.json`
- Claude: `Edit`/`Write`/`MultiEdit` denies in `claude-settings.json`

### Path Constraints

Vessel targets must sit inside the fleet root directory (the directory containing `.fleet.yml`). This ensures portable relative paths. Vessels outside the fleet root receive a warning and are excluded from permission injection.

## Crew Repo `config/` Convention

Crew repos follow a standard `config/` directory layout:

| File | Purpose |
|------|---------|
| `config/agents.json` | Abstract permission baseline (compiled by fleet into assistant-specific configs) |
| `config/security.md` | Security prose rules (injected into AGENTS.md via block markers) |
| `config/opencode.json` | Generated OpenCode config (do not edit; overwritten by muster) |
| `config/claude-settings.json` | Generated Claude config (do not edit; overwritten by muster) |
| `apps/<vessel>/config/agents.json` | Optional per-vessel permission addons |
| `apps/<vessel>/config/opencode.json` | Generated per-vessel OpenCode config |
| `apps/<vessel>/config/claude-settings.json` | Generated per-vessel Claude config |

This layout mirrors the convention used by superskills for distributing security baselines. The `config/agents.json` baseline is the single source of truth for tool-agnostic permission rules; `config/security.md` is the human-readable security prose injected into every vessel's AGENTS.md.

## Config Composition (Recommended)

Place a `config/agents.json` baseline in the crew repo root. Fleet compiles it into per-vessel config files.

### Permission Baseline Format

`config/agents.json` uses an abstract permission format:

```json
{
  "read": {
    "*": "allow",
    "*.env": "deny"
  },
  "edit": {
    "*": "allow",
    "*.env": "deny"
  },
  "bash": {
    "git status*": "allow",
    "git commit*": "allow",
    "npm test*": "allow",
    "curl*": "ask"
  },
  "webfetch": "allow"
}
```

| Key | Description | Accepted Values |
|-----|-------------|-----------------|
| `read` | File read patterns (path globs) | `allow`, `deny`, `ask` |
| `edit` | File edit/write patterns (compiled to `Edit`/`Write`/`MultiEdit` for Claude) | `allow`, `deny`, `ask` |
| `bash` | Bash command prefix patterns (trailing `*` only) | `allow`, `deny`, `ask` |
| `external_directory` | External directory access | `allow`, `deny` |
| `webfetch` | Web fetch permission | `allow`, `deny`, `ask` |

### Vessel-Level Addons

Individual vessels can add overrides in `apps/<vessel>/config/agents.json`:

```json
{
  "bash": {
    "curl*": "allow"
  }
}
```

The addon is deep-merged on top of the org baseline (addon values win on conflict). Fleet then compiles the merged result and injects cross-vessel topology permissions.

### Compilation Pipeline

1. Read org baseline from `config/agents.json`
2. Compile baseline into root-level `config/opencode.json` and `config/claude-settings.json` (no topology, no addons)
3. For each vessel: merge vessel addon from `apps/<vessel>/config/agents.json` (if present)
4. Compile abstract format into assistant-specific configs
5. Inject cross-vessel read/write permissions based on topology and coupled groups
6. Write generated files to `apps/<vessel>/config/opencode.json` and `apps/<vessel>/config/claude-settings.json`

Fleet locates the crew repo root via `dirname(crew.agents_md)` from the manifest.

### Crew-Relative Writable Paths

Use `crew.writable_paths` to grant every vessel narrowly scoped edit access inside the authoritative crew repository:

```yaml
crew:
  agents_md: crew/AGENTS.md
  writable_paths:
    - apps/{vessel}/skills/**
    - openspec/**
```

Paths are relative to the crew repository root derived from `agents_md`. They may contain the complete `{vessel}` path segment and may end in `/**`; absolute paths and `..` segments are rejected. The placeholder is resolved independently for each generated vessel config, so a vessel can edit its own app-specific skills but not another vessel's skills.

OpenCode receives relative and canonical absolute allows after the broad crew deny because its last matching rule wins. Claude evaluates denies before allows, so Fleet replaces the broad crew deny with concrete denies for non-writable branches and emits only the declared exceptions. Existing external edit allows from `apps/<vessel>/config/agents.json` remain additional exceptions.

This capability requires config composition through `config/agents.json`; legacy shared-cargo injection cannot express a different `{vessel}` policy for each workspace.

### Generated File Locations

| File | Purpose |
|------|---------|
| `config/opencode.json` | Baseline OpenCode config (compiled from agents.json, no topology) |
| `config/claude-settings.json` | Baseline Claude config (compiled from agents.json, no topology) |
| `apps/<vessel>/config/opencode.json` | Per-vessel OpenCode config (baseline + addon + topology) |
| `apps/<vessel>/config/claude-settings.json` | Per-vessel Claude config (baseline + addon + topology) |

Do not manually edit generated files; they are overwritten on each muster.

## Legacy Injection (Fallback)

When `config/agents.json` is missing or invalid, fleet falls back to:

1. Reading existing cargo files pointed to by `crew.cargo.opencode` and `crew.cargo.claude_settings`
2. Deep-merging cross-vessel topology permissions directly into those files

In legacy mode, run any external baseline distribution script *before* `fleet crew muster` to avoid overwriting muster's injected entries.

## Stale Permission Entries

When a vessel is removed from the manifest, its permission entries remain in cargo files. These stale entries are harmless read-only grants. A future `fleet crew muster --clean` flag is planned for pruning.

## Idempotency

`fleet crew muster` is idempotent: running it multiple times on the same manifest produces identical results. A `post_muster` hook runs every time, so it has to be safe to repeat.

## Block Injection

Blocks inject content into AGENTS.md files using marker comments:

```yaml
crew:
  blocks:
    - id: SECURITY
      source: config/security.md
```

The source file content is injected between markers in the target AGENTS.md:

```markdown
<!-- SECURITY:START -->
(injected content)
<!-- SECURITY:END -->
```

Existing content between markers is replaced on each muster.

## Logbooks

```yaml
crew:
  logbooks:
    - doc/research
    - doc/reviews
```

Logbook directories are tracked per vessel. Use `fleet logbooks` to list them and `fleet logbooks search <pattern>` to search across all logbook directories fleet-wide.

## Troubleshooting

- **Missing crew source paths**: Emit warnings but do not block config load. Muster skips missing sources.
- **Vessel outside fleet root**: Warning emitted, vessel excluded from permission injection.
- **Unknown agent suffix**: Skipped with a warning during muster.
- **`[hook-error] post_muster failed`**: The hook could not start, exited non-zero, or was killed. The distribution itself succeeded.
- **Cargo identifier validation**: Must match `^[A-Za-z0-9._-]+$`, no path separators or `..`.
