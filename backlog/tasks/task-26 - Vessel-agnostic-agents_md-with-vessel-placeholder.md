---
id: TASK-26
title: 'Vessel-agnostic agents_md with {vessel} placeholder'
status: To Do
assignee: []
created_date: '2026-09-02 11:15'
updated_date: '2026-09-02 22:04'
labels: []
dependencies: []
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Implement OpenSpec change add-vessel-agents-md-template. Support {vessel} as a complete path segment in fleet-level crew.agents_md (and claude_md) so the mandatory per-vessel instruction file is declared once instead of repeated in every vessel entry. Move crew-root derivation and the config-composition gate off agents_md onto deriveCrewRootFromConfiguredPaths(), which also fixes --fit-out silently doing nothing when no fleet-level agents_md is set. Apply the apps/{vessel}/AGENTS.md convention to the crew vessel too, and drop the generic shared-fallback role of a non-templated fleet-level agents_md. See openspec/changes/add-vessel-agents-md-template/tasks.md for the checklist.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 {vessel} in fleet-level agents_md/claude_md is substituted per vessel; a vessel-level value still wins and may not be templated.
- [ ] #2 {vessel} outside a complete path segment is rejected with a configuration error, reusing the writable_paths validation.
- [ ] #3 Crew root, config composition, and --fit-out all work with no agents_md set at either level.
- [ ] #4 The crew vessel defaults to apps/<crew-vessel>/AGENTS.md like any other vessel.
- [ ] #5 A fleet-level agents_md without {vessel} warns as obsolete and is not symlinked into any vessel root.
- [ ] #6 doc/guides/crew-provisioning.md no longer describes agents_md as the crew-root anchor or composition enable-signal.
- [ ] #7 npm test passes; dry-run muster verified against fleets with a templated, a non-templated, and an absent fleet-level agents_md.
<!-- AC:END -->
