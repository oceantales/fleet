---
id: TASK-19
title: Fix Hermes default assistant regression test
status: To Do
assignee: []
created_date: '2026-07-28 12:58'
labels: []
dependencies: []
modified_files:
  - test/crew-config.test.js
priority: high
type: bug
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The crew configuration test suite fails at test/crew-config.test.js:61 because Hermes is now a default assistant but the regression test still expects the previous default set. Restore a green test suite while preserving Hermes as a supported default assistant.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The default-assistants assertion includes Hermes and accurately reflects the configured defaults.
- [ ] #2 The crew configuration test file passes.
- [ ] #3 The complete npm test suite passes without regressions.
<!-- AC:END -->
