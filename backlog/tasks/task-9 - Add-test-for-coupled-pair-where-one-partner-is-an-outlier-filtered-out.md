---
id: TASK-9
title: Add test for coupled pair where one partner is an outlier (filtered out)
status: To Do
assignee: []
created_date: '2026-03-12 15:06'
labels:
  - test
dependencies: []
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
No test covers the case where a coupled pair includes a vessel that is outside the fleet root. The outlier should be silently excluded; the in-tree partner should still receive appropriate permissions (tests review finding FT-7).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Integration test added: coupled pair with one outlier vessel — outlier excluded, in-tree partner permissions correct
- [ ] #2 All 217+ tests still pass
<!-- AC:END -->
