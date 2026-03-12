---
id: TASK-12
title: 'fleet: extract composeVesselConfigs into pure plan-builder + I/O writer'
status: To Do
assignee: []
created_date: '2026-03-12 22:38'
labels:
  - refactoring
dependencies: []
priority: medium
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
composeVesselConfigs currently mixes 3 responsibilities: reading/validating config/agents.json, per-vessel compile+write loop, and accumulating the cargo source routing map. Extract a pure plan-builder (no I/O) and a separate writer to enable unit testing without temp dirs.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Pure plan-builder function takes vessels + configs, returns compile plan
- [ ] #2 I/O writer applies the plan (file writes, symlinks)
- [ ] #3 Existing integration tests still pass
<!-- AC:END -->
