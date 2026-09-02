---
id: TASK-25
title: fleet crew muster shall not create stubs of AGENTS.md by default
status: Done
assignee: []
created_date: '2026-09-01 07:28'
updated_date: '2026-09-02 12:22'
labels: []
dependencies: []
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Change fleet crew muster so it does not create placeholder AGENTS.md files unless stub creation is explicitly requested.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 By default, fleet crew muster leaves missing AGENTS.md files absent.
- [ ] #2 An explicit opt-in still allows fleet crew muster to create AGENTS.md stubs.
- [ ] #3 Existing AGENTS.md files are not overwritten or replaced by the default behavior.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Resolved by TASK-27 / openspec change add-agents-md-block-directives. Muster no longer writes apps/<vessel>/AGENTS.md at all, which removed the buildStub() call inside injectBlocksIntoFile() — the only default-path stub creation. Stub creation now exists solely behind --fit-out, and the stub is directive-only.
<!-- SECTION:NOTES:END -->
