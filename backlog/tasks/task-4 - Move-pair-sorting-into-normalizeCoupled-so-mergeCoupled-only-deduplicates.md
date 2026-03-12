---
id: TASK-4
title: Move pair sorting into normalizeCoupled so mergeCoupled only deduplicates
status: To Do
assignee: []
created_date: '2026-03-12 15:06'
labels:
  - refactor
dependencies: []
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
normalizeCoupled returns unsorted pairs and mergeCoupled re-sorts them. Sorting should happen once at parse time in normalizeCoupled (Architecture finding FT-2).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 normalizeCoupled sorts each pair alphabetically before returning
- [ ] #2 mergeCoupled only deduplicates — no sorting logic
- [ ] #3 All 217 tests still pass
<!-- AC:END -->
