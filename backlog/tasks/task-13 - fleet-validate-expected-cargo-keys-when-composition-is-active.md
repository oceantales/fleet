---
id: TASK-13
title: 'fleet: validate expected cargo keys when composition is active'
status: To Do
assignee: []
created_date: '2026-03-12 22:38'
labels:
  - config-composition
dependencies: []
priority: medium
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The cargo key names 'opencode' and 'claude_settings' are required for composition override routing in musterVessel. If a crew repo uses different key names, composition silently falls back to org-level files without warning. Add a validation step that warns when composition is active but the expected cargo keys are absent.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Warning emitted when composition is enabled but cargo key 'opencode' or 'claude_settings' is missing from the fleet crew config
- [ ] #2 Warning includes the missing key name and a hint pointing to crew-provisioning.md
- [ ] #3 No warning when composition is disabled (legacy path)
<!-- AC:END -->
