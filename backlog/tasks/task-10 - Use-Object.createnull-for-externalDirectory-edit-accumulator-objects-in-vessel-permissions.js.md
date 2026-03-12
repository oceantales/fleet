---
id: TASK-10
title: >-
  Use Object.create(null) for externalDirectory/edit accumulator objects in
  vessel-permissions.js
status: To Do
assignee: []
created_date: '2026-03-12 15:06'
labels:
  - security
dependencies: []
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The externalDirectory and edit accumulator objects in computeVesselPermissions use plain object literals, making them susceptible to prototype key injection if glob keys ever overlap with Object.prototype properties. Null-prototype objects eliminate this risk class entirely (Security finding M2).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 externalDirectory and edit accumulators initialised with Object.create(null)
- [ ] #2 No downstream consumers broken — verify all 217 tests still pass
<!-- AC:END -->
