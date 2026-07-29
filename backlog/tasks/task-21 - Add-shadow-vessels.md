---
id: TASK-21
title: Add shadow vessels
status: Done
assignee:
  - '@myself'
created_date: '2026-07-28 20:56'
updated_date: '2026-07-29 13:15'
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
- [x] #1 Vessels accept an optional strict boolean shadow field that defaults to false.
- [x] #2 fleet status and fleet status --all exclude shadows before inspection, grouping, and totals.
- [x] #3 fleet status --with-shadow includes shadows under the existing cleanliness, grouping, deep, crew, backlog, and rebase rules.
- [x] #4 Explicitly targeting a shadow vessel shows it without requiring --with-shadow.
- [x] #5 Checkout, update, push, muster, logbooks, and direct vessel operations continue to include shadows normally.
- [x] #6 CLI and manifest documentation explain shadow behavior, and the UI v3 concept defines a separate Shadow Fleet register.
- [x] #7 Focused tests and the complete npm test suite pass.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add strict shadow manifest normalization and validation tests while preserving the canonical vessel collection for every non-status consumer.
2. Add --with-shadow parsing/help and filter the resolved status working set before git, backlog, crew inspection, grouping, and totals, with explicit vessel targets exempt.
3. Add focused coverage for flag composition, all scope forms, deep/grouped output, pre-inspection exclusion, and non-status operational invariants.
4. Update README, Fleet UI v3 concept, changelog, and OpenSpec task progress without overwriting unrelated concurrent work.
5. Run focused and complete tests, perform the security/self-review, finish TASK-21, commit only scoped changes, create the next release tag, and push main plus the tag.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- Added strict boolean shadow manifest validation and normalized every vessel to shadow true/false.
- Added status-only shadow selection with --with-shadow, explicit-target visibility, and pre-inspection exclusion from grouping and totals.
- Preserved checkout, update, push, muster, logbooks, and direct vessel behavior with focused regression coverage.
- Updated CLI help, manifest scaffold, README, Fleet UI v3 concept, changelog, and OpenSpec progress.
- Security review and OpenSpec validation passed; focused suites and the complete 350-test npm suite pass.
<!-- SECTION:NOTES:END -->
