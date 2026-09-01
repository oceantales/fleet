# Crew Provisioning Guide

Fleet treats coding assistant assets as shared crew cargo. The crew lives in a dedicated agents vessel, then `muster` distributes relative symlinks into each vessel workspace.

## Crew Model and Merge Rules

- Fleet-level `crew:` applies to every vessel defined in the same manifest.
- Included manifests can define their own `crew:`; vessels in that sub-fleet use the included crew instead of the root crew.
- Vessel-level `crew:` entries merge with fleet-level crew; vessel values take precedence.

Merge behavior by key:

- `assistants`: vessel assistants must be a subset of the fleet assistants. If omitted, the fleet assistants apply.
- `agents`, `commands`: vessel paths are listed first, then fleet paths (deduplicated).
- `skills`: merged by directory name; vessel skills override same-named fleet skills.
- `cargo`: merged by name; vessel cargo overrides fleet cargo with the same key.
- `logbooks`: union of fleet and vessel lists (deduplicated).
- `agents_md`, `claude_md`: vessel values override fleet values.
- `writable_paths`: vessel paths are listed first, then fleet paths (deduplicated).

## Routing Rules for Agents

Agent files in `crew.agents` follow suffix routing:

- `name.md` is universal and ships to every configured assistant.
- `name.<assistant>.md` ships only to the matching assistant; the suffix is stripped during distribution.
- Unknown suffixes (for example `name.custom.md`) are skipped with a warning.

Supported assistants:

- `claude`
- `opencode`
- `codex`
- `gemini`
- `hermes` — fleet skills are symlinked into `$HERMES_HOME/skills/` (global); no per-vessel `.hermes/skills/` directory is created

## Constraints and Path Resolution

- Assistant and cargo identifiers must match `^[A-Za-z0-9._-]+$` and cannot include path separators or `..`.
- Relative crew paths resolve against the manifest that defines them. Absolute paths and `~` are allowed.
- Missing crew source paths emit warnings but do not block config load; muster skips missing direct sources for `agents_md`, `claude_md`, and `cargo`. Use `fleet crew muster --fit-out` to create missing per-vessel crew stubs before symlinking; today this fits out `apps/<vessel>/AGENTS.md`.

## Cross-Vessel Permissions

When `crew.coupled` is defined, `fleet crew muster` automatically injects cross-vessel permission entries into the OpenCode and Claude cargo config files (e.g. `opencode.json` and `claude-settings.json`). This enables AI assistants in one vessel to read and, for coupled pairs, write files in sibling vessel directories.

**Two operating modes:**

- **Config composition (recommended):** Place a `config/agents.json` baseline in the crew repo root. Fleet compiles it into per-vessel `opencode.json` and `claude-settings.json` files under `apps/<vessel>/config/`, merges vessel-level addons from `apps/<vessel>/config/agents.json`, and injects cross-vessel topology permissions — all in one `fleet crew muster` run. Enable by setting `crew.agents_md` to the crew repo root `AGENTS.md` path.
- **Legacy injection (fallback):** If `config/agents.json` is absent or invalid, fleet falls back to reading the existing cargo files pointed to by `crew.cargo.opencode` and `crew.cargo.claude_settings`, then deep-merging topology permission entries into them directly. This is the pre-composition behavior and is preserved for backward compatibility.

### Permission Baseline Format

The `config/agents.json` file uses an abstract permission format compiled by fleet into assistant-specific configs. Supported top-level keys:

| Key | Description | Accepted levels |
|-----|-------------|-----------------|
| `read` | File read patterns (path globs) | `allow`, `deny`, `ask` |
| `edit` | File edit/write patterns (compiled to `Edit`/`Write`/`MultiEdit` in Claude) | `allow`, `deny`, `ask` |
| `bash` | Bash command prefix patterns (trailing `*` only) | `allow`, `deny`, `ask` |
| `external_directory` | External directory access patterns | `allow`, `deny` |

Example org-level baseline (`config/agents.json`):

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

Example vessel addon (`apps/<vessel>/config/agents.json`):

```json
{
  "bash": {
    "curl*": "allow"
  }
}
```

The vessel addon is deep-merged on top of the org baseline (addon values win on conflicts). Fleet then compiles the merged result and injects cross-vessel topology permissions before writing the per-vessel config files.

### Crew-Relative Write Access

Config composition can grant restricted write access back into the authoritative crew repository:

```yaml
crew:
  agents_md: crew/AGENTS.md
  writable_paths:
    - apps/{vessel}/skills/**
    - openspec/**
```

Entries resolve relative to the crew repository root (`dirname(agents_md)`). They may use `{vessel}` as a complete path segment and may end in `/**`; absolute paths, traversal with `..`, and other wildcard forms are rejected. A vessel-level list is merged before the fleet-level list.

Fleet emits relative and canonical absolute exceptions for OpenCode after its broad crew deny, matching OpenCode's last-rule-wins behavior. Claude uses deny-first evaluation, so Fleet replaces the broad deny with concrete denies for non-writable crew branches instead of relying on allow ordering. Explicit external edit allows in a vessel addon remain effective as additional exceptions.

The field applies only in config composition mode because legacy injection writes one shared cargo file and cannot resolve `{vessel}` differently per workspace.

### Read Access (Default)

Every in-tree vessel gets read access to every sibling vessel via `external_directory` entries in `opencode.json` and `Read(...)` entries in `claude-settings.json`. No configuration is needed beyond having multiple vessels under the same fleet root.

### Write Access (Coupled)

`crew.coupled` is a list of vessel name groups. Any two vessels in the same group receive write access to each other:

```yaml
crew:
  coupled:
    - [core, dogwatch]        # two-vessel pair
    - [core, lanyard, billing] # three-vessel group (all three pairs get write access)
```

Groups of N names expand to N*(N-1)/2 pairs. **Note:** being listed in a coupled group makes a vessel writable from *all other fleet vessels*, not just its declared group partners. Per-vessel write scoping is not currently supported; coupled status is binary (writable from all, or read-only from all).

Vessels not listed in any coupled group are generated as read-only (`edit: deny` in `opencode.json`, `Edit`/`Write`/`MultiEdit` denies in `claude-settings.json`).

### Fleet Folder Convention

Vessel targets must sit inside the fleet root directory tree (i.e. inside or below the directory containing `.fleet.yml`). This ensures that muster can compute portable relative paths between sibling directories. Vessels outside the fleet root are warned and excluded from permission injection.

### Ordering and Deep-Merge

**Config composition mode (recommended):** When `config/agents.json` is present in the crew repo, fleet owns the full compilation pipeline. Fleet reads the abstract baseline, applies per-vessel addons, compiles cross-vessel topology permissions, and writes the generated files to `apps/<vessel>/config/`. Do not run an external distribution script after `fleet crew muster` — it would overwrite the fleet-generated files and lose the topology entries.

**Legacy injection mode (fallback):** When `config/agents.json` is absent or invalid, fleet falls back to injecting permissions directly into the cargo files specified by `crew.cargo.opencode` and `crew.cargo.claude_settings`. In this mode, run your security baseline distribution script (e.g. `bin/distribute`) before `fleet crew muster`. Muster deep-merges entries into the existing cargo files; running muster first and then the baseline script will preserve muster's entries only if the baseline script also deep-merges.

### Stale Entries

When a vessel is removed from the manifest, its permission entries remain in the cargo files. This is intentional — stale entries are read-only grants that are harmless in practice, but they do accumulate over time. A future `fleet crew muster --clean` flag is planned for pruning removed vessels.

### Idempotency

`fleet crew muster` is idempotent: running it multiple times on the same manifest produces the same cargo file contents.

## Commands

- `fleet crew init` scaffolds the agents vessel and wires default crew paths.
- `fleet crew muster` (alias: `fleet muster`) distributes symlinks into vessels; add `--fit-out` to create missing per-vessel crew stubs under the crew repo `apps/` directory.
- `fleet logbooks` lists configured logbook berths per vessel.
- `fleet logbooks search <pattern>` searches across logbook directories.
- `fleet vessel flag <url> [--push]` assigns a vessel's remote and updates the manifest.
- `fleet status --crew` reports configured state, muster state, assistant count, and logbook counts.

## Examples

Fleet-level crew with vessel overrides:

```yaml
crew:
  assistants:
    - claude
    - opencode
  agents: crew/agents/
  commands: crew/commands/
  skills: crew/skills/
  logbooks:
    - doc/research

vessels:
  - name: api
    remote: git@example.com:api.git
    target: repos/api
    crew:
      agents: crew/apps/api/agents/
      logbooks:
        - doc/worklogs
```

Included manifest with its own crew:

```yaml
# root .fleet.yml
includes:
  - platform/fleet.yml
```

```yaml
# platform/fleet.yml
crew:
  assistants:
    - claude
  agents: crew/platform/agents/

vessels:
  - name: portal
    remote: git@example.com:portal.git
    target: repos/portal
```

## Crew Init Side Effects

`fleet crew init` performs the following actions:

- Creates the agents vessel directory structure with starter templates.
- Initializes a git repo and creates a scaffold commit.
- Updates the manifest by adding the agents vessel and default `crew:` paths.
- Preserves existing `crew.*` and vessel `crew.*` values; conflicts log warnings instead of overwriting.

Review the manifest changes after `crew init`, especially if you already manage crew paths manually.
