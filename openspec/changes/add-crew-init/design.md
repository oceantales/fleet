# Design: Crew Init Scaffold and Templates

## Scaffold Layout

After `fleet crew init` in a fleet with vessels `api` and `web`:

```
agents/                          # The agents vessel root
├── AGENTS.md                    # Distributed to all vessel roots
├── CLAUDE.md                    # Distributed to all vessel roots
├── agents/                      # Fleet-wide agent definitions
│   ├── example.md               # Sample universal agent (all assistants)
│   └── example.opencode.md      # Sample OpenCode-specific agent
├── commands/                    # Fleet-wide command definitions
│   └── example.md               # Sample command
├── skills/                      # Fleet-wide skill directories
│   └── example/
│       ├── SKILL.md             # Sample skill definition
│       └── references/          # Skill reference files
│           └── .gitkeep
├── apps/                        # Per-vessel overrides
│   ├── api/
│   │   ├── agents/
│   │   │   └── .gitkeep
│   │   ├── commands/
│   │   │   └── .gitkeep
│   │   └── skills/
│   │       └── .gitkeep
│   └── web/
│       ├── agents/
│       │   └── .gitkeep
│       ├── commands/
│       │   └── .gitkeep
│       └── skills/
│           └── .gitkeep
└── .git/
```

## Manifest Wiring

Given a manifest at `/work/.fleet.yml`, after init the manifest gains:

```yaml
# Vessel entry
vessels:
  # ... existing vessels ...
  - name: agents
    remote: local          # placeholder until user pushes to remote
    target: agents

# Fleet-level crew config
crew:
  assistants:
    - claude
    - opencode
    - codex
    - gemini
  agents: agents/agents/
  commands: agents/commands/
  skills: agents/skills/
  agents_md: agents/AGENTS.md
  claude_md: agents/CLAUDE.md

# Per-vessel overrides (added to each existing vessel)
# vessel api gains:
#   crew:
#     agents: agents/apps/api/agents/
#     commands: agents/apps/api/commands/
#     skills: agents/apps/api/skills/
```

All paths are relative to the manifest directory, consistent with existing path resolution.

## Template Content Strategy

Templates serve two purposes:
1. **Demonstrate conventions** -- show users how to structure agent/skill/command files.
2. **Be functional** -- the examples should actually work if distributed via `fleet crew muster`.

The `example` prefix signals these are templates to be renamed or replaced. Users can delete them once they understand the conventions.

## Manifest Modification Approach

The manifest is modified by reading the raw YAML, appending/inserting new sections, and writing back. Since Fleet uses `simple-yaml.js` (a minimal parser), manifest modification uses string manipulation with the existing `appendVesselToManifest` pattern from acquire.js, extended for crew blocks.

For crew wiring, new YAML blocks are appended after the vessels section. For per-vessel crew, the vessel entries are modified in-place by inserting crew sub-keys. This is done carefully to preserve existing formatting and comments.
