---
id: TASK-23
title: Evaluate bundle-scoped skill mustering
status: To Do
assignee: []
created_date: '2026-07-29 05:40'
updated_date: '2026-07-29 05:40'
labels:
  - evaluation
dependencies: []
priority: medium
type: spike
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Evaluate adding a `--bundle <bundle>` option to `fleet crew muster`.

When supplied, it should only muster skills that belong to the selected bundle. It should also remove symlinks for fleet-provided skills from crew repositories when those skills do not belong to the selected bundle.

Skills created directly in a vessel (rather than supplied by a crew repository) are natural/local skills and must not be removed. The exact CLI behavior, bundle membership source, conflict handling, and test coverage are intentionally to be clarified during evaluation.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Define reconciliation behavior for fleet-provided crew-repository symlinks outside the selected bundle.
- [ ] #2 Confirm that vessel-local natural skills are preserved.
- [ ] #3 Document the agreed implementation and test approach.
- [ ] #4 Define the `--bundle` CLI contract and how a skill is determined to belong to a bundle.
<!-- AC:END -->
