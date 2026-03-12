---
id: TASK-14
title: 'fleet: add muster --clean to remove stale generated vessel config files'
status: To Do
assignee: []
created_date: '2026-03-12 22:38'
labels:
  - muster
dependencies: []
priority: low
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Removed vessels leave apps/<vessel>/config/ directories in the crew repo indefinitely. Implement a muster --clean command (or flag) that removes generated config files for vessels no longer present in the fleet manifest.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 muster --clean lists and removes stale generated files
- [ ] #2 Dry-run mode (muster --clean --dry-run) shows what would be removed without deleting
- [ ] #3 Only removes fleet-generated files (opencode.json, .claude.json); does not touch hand-authored files
<!-- AC:END -->
