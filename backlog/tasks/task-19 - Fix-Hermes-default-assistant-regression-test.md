---
id: TASK-19
title: Fix Hermes default assistant regression test
status: Done
assignee:
  - '@myself'
created_date: '2026-07-28 12:58'
updated_date: '2026-07-29 05:47'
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
- [x] #1 The default-assistants assertion includes Hermes and accurately reflects the configured defaults.
- [x] #2 The crew configuration test file passes.
- [x] #3 The complete npm test suite passes without regressions.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Confirm the configured default assistant order in the crew configuration loader.
2. Update the stale regression assertion to include Hermes in that order.
3. Run the focused test and full npm test suite, then document completion.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- Updated the default crew-assistants regression assertion to include hermes in the configured order.
- Verified with node --test test/crew-config.test.js and npm test (336 passing).
<!-- SECTION:NOTES:END -->
