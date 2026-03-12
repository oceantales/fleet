---
id: TASK-6
title: >-
  Stale entry cleanup — fleet crew clean / --clean flag to prune removed vessels
  from cargo
status: To Do
assignee: []
created_date: '2026-03-12 15:06'
labels:
  - feature
dependencies: []
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
When a vessel is removed from the fleet, its permission entries are silently retained in cargo JSON files forever. A --clean flag or fleet crew clean subcommand should prune stale keys (main review finding #5).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 fleet crew muster --clean removes entries for vessels no longer in the fleet
- [ ] #2 Dry-run respects the flag and shows what would be removed
- [ ] #3 Feature is documented in README and crew-provisioning guide
<!-- AC:END -->
