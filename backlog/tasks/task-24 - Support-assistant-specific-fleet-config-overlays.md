---
id: TASK-24
title: Support assistant-specific fleet config overlays
status: To Do
assignee: []
created_date: '2026-07-31 13:42'
updated_date: '2026-09-06 20:47'
labels: []
dependencies: []
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Extend config/agents.json with an assistants namespace for assistant-specific generated configuration. The namespace must be available in the fleet baseline and in apps/<vessel>/config/agents.json, with vessel values deep-merged over fleet values.

Example use case: define Claude prompt caching fleet-wide without editing a generated file:
{
  "assistants": {
    "claude": {
      "env": {
        "ENABLE_PROMPT_CACHING_1H": "1"
      }
    }
  }
}

Muster must preserve this configuration in generated Claude settings while retaining Fleet ownership of compiled and topology-injected permissions.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Fleet-level config/agents.json accepts an assistants.claude overlay and includes its env values in generated Claude settings.
- [ ] #2 apps/<vessel>/config/agents.json deep-merges its assistants.claude overlay over the fleet baseline.
- [ ] #3 Generated Claude permissions and Fleet topology permissions remain compiler-owned and cannot be overridden by assistant overlays.
- [ ] #4 OpenCode-specific overlays follow the same assistants namespace without regressing existing OpenCode configuration passthrough.
- [ ] #5 Tests cover the prompt-caching environment-variable example and per-vessel overlay precedence.
- [ ] #6 Crew provisioning documentation describes the assistants overlay schema and generated-file ownership.
- [ ] #7 An assistants.claude.hooks overlay survives muster regeneration and lands in the generated Claude settings, enabling a PreToolUse guard (prior art: ~/bh/agents/tmp/fleet-claude-hooks-handoff.md). OpenCode and Codex have no hooks mechanism, so this overlay is Claude-only by nature.
<!-- AC:END -->
