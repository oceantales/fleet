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

## Constraints and Path Resolution

- Assistant and cargo identifiers must match `^[A-Za-z0-9._-]+$` and cannot include path separators or `..`.
- Relative crew paths resolve against the manifest that defines them. Absolute paths and `~` are allowed.
- Missing crew source paths emit warnings but do not block config load; muster skips missing direct sources for `agents_md`, `claude_md`, and `cargo`.

## Commands

- `fleet crew init` scaffolds the agents vessel and wires default crew paths.
- `fleet crew muster` (alias: `fleet muster`) distributes symlinks into vessels.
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
