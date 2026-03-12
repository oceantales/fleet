---
id: TASK-7
title: fleet crew permissions subcommand — inspect computed permissions per vessel
status: To Do
assignee: []
created_date: '2026-03-12 15:06'
labels:
  - feature
dependencies: []
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
There is no way to inspect what permissions would be injected without actually running muster. A fleet crew permissions subcommand (or similar) would let operators preview permissions per vessel (main review finding).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 fleet crew permissions [vessel] prints computed external_directory and edit permissions
- [ ] #2 Works without modifying any cargo files
- [ ] #3 Output format is human-readable and machine-readable (--json flag)
<!-- AC:END -->
