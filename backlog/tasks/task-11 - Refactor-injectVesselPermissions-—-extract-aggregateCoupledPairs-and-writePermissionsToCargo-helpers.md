---
id: TASK-11
title: >-
  Refactor injectVesselPermissions — extract aggregateCoupledPairs and
  writePermissionsToCargo helpers
status: To Do
assignee: []
created_date: '2026-03-12 15:06'
labels:
  - refactor
dependencies: []
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
injectVesselPermissions currently conflates topology filtering, coupled-pair aggregation, permission computation, and cargo file mutation. Extracting named helpers improves testability and readability (Architecture finding FT-1).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Extract aggregateCoupledPairs() helper from injectVesselPermissions
- [ ] #2 Extract writePermissionsToCargo() helper from injectVesselPermissions
- [ ] #3 injectVesselPermissions delegates to both helpers
- [ ] #4 All 217 tests still pass
<!-- AC:END -->
