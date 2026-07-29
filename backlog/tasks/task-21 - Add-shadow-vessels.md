---
id: TASK-21
title: Add shadow vessels
status: To Do
assignee: []
created_date: '2026-07-28 20:56'
labels: []
dependencies: []
references:
  - openspec/changes/add-shadow-vessels/proposal.md
documentation:
  - doc/features/fleet-ui/v3-concept.md
priority: medium
type: feature
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Allow supporting vessels to remain full participants in fleet operations while staying folded away from routine CLI and planned UI overviews. Vessels opt in with a strict boolean shadow field; status visibility is controlled independently from cleanliness through --with-shadow. See the add-shadow-vessels OpenSpec change for the complete contract.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Vessels accept an optional strict boolean shadow field that defaults to false.
- [ ] #2 fleet status and fleet status --all exclude shadows before inspection, grouping, and totals.
- [ ] #3 fleet status --with-shadow includes shadows under the existing cleanliness, grouping, deep, crew, backlog, and rebase rules.
- [ ] #4 Explicitly targeting a shadow vessel shows it without requiring --with-shadow.
- [ ] #5 Checkout, update, push, muster, logbooks, and direct vessel operations continue to include shadows normally.
- [ ] #6 CLI and manifest documentation explain shadow behavior, and the UI v3 concept defines a separate Shadow Fleet register.
- [ ] #7 Focused tests and the complete npm test suite pass.
<!-- AC:END -->
