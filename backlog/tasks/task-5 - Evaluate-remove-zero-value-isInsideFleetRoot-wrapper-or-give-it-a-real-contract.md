---
id: TASK-5
title: >-
  Evaluate/remove zero-value isInsideFleetRoot wrapper or give it a real
  contract
status: To Do
assignee: []
created_date: '2026-03-12 15:06'
labels:
  - refactor
dependencies: []
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
isInsideFleetRoot wraps isPathInside with no added behaviour or documentation. Either remove it or give it a documented contract, e.g. accept a manifest path and compute dirname internally (Architecture finding FT-3).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 isInsideFleetRoot either has a meaningful contract documented with JSDoc, or is removed and replaced with direct isPathInside calls
- [ ] #2 All 217 tests still pass
<!-- AC:END -->
