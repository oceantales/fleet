---
id: TASK-15
title: 'fleet: move readJsonFile to src/lib/fs.js shared utility'
status: To Do
assignee: []
created_date: '2026-03-12 22:38'
labels:
  - refactoring
dependencies: []
priority: low
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
readJsonFile is a general-purpose utility currently living in src/commands/muster.js. If other commands need graceful JSON reading, it would need to be duplicated or moved. Move it to src/lib/fs.js when a second caller appears, or proactively if preferred.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 readJsonFile exported from src/lib/fs.js
- [ ] #2 muster.js imports from src/lib/fs.js
- [ ] #3 No behaviour change
<!-- AC:END -->
