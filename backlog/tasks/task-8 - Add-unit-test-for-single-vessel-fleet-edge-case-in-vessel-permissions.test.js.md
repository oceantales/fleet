---
id: TASK-8
title: Add unit test for single-vessel fleet edge case in vessel-permissions.test.js
status: To Do
assignee: []
created_date: '2026-03-12 15:06'
labels:
  - test
dependencies: []
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
No test exercises computeVesselPermissions with a single-vessel fleet, where no cross-vessel permissions should be generated (tests review finding FT-6).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Test added for single-vessel input — output permissions contain no external_directory entries
- [ ] #2 All 217+ tests still pass
<!-- AC:END -->
