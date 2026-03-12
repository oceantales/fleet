---
id: TASK-16
title: 'fleet: fix dry-run log output to use relative paths instead of absolute'
status: To Do
assignee: []
created_date: '2026-03-12 22:38'
labels:
  - muster
  - security
dependencies: []
priority: low
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Dry-run console.log lines in composeVesselConfigs include full absolute paths, which may reveal filesystem layout in CI logs. Use path.relative(process.cwd(), absolutePath) in log output.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Dry-run output shows relative paths
- [ ] #2 Non-dry-run output is unchanged
<!-- AC:END -->
