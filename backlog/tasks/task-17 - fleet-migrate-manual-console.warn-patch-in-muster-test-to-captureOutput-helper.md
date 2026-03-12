---
id: TASK-17
title: >-
  fleet: migrate manual console.warn patch in muster test to captureOutput
  helper
status: To Do
assignee: []
created_date: '2026-03-12 22:38'
labels:
  - tests
dependencies: []
priority: low
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
One pre-existing test (muster warns and skips unknown assistant suffixes) manually patches console.warn instead of using the captureOutput helper used by every other test on the add-config-composition branch. Migrate to the standard helper.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Test uses captureOutput helper instead of manual patching
- [ ] #2 Test behavior is identical
<!-- AC:END -->
