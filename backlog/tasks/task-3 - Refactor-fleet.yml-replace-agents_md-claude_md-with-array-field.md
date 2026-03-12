---
id: TASK-3
title: 'Refactor fleet.yml: replace agents_md/claude_md with array field'
status: To Do
assignee: []
created_date: '2026-03-12 09:22'
labels: []
dependencies: []
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
In fleet.yml, the current configuration defines separate scalar keys for agent context files:

```yaml
agents_md: agents/AGENTS.md
claude_md: agents/CLAUDE.md
```

This should be replaced with an array field (similar to the existing `assistants` entry), e.g.:

```yaml
logbooks:
  - agents/AGENTS.md
  - agents/CLAUDE.md
```

The name `logbooks` is a placeholder — a better nautical term may exist and should be explored as part of this task.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Research and decide on the best nautical term for the array field name (e.g. logbooks, manifests, charts, logs, scrolls)
- [ ] #2 Update fleet.yml schema/config to use the new array field instead of agents_md and claude_md scalar keys
- [ ] #3 Update all code that reads agents_md / claude_md to instead iterate over the new array field
- [ ] #4 Update documentation and any example configs to reflect the new structure
- [ ] #5 Ensure backward compatibility or provide a clear migration path if needed
<!-- AC:END -->
