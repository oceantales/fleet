---
id: TASK-20
title: Layer multiple crew sources and vessel overlays
status: To Do
assignee:
  - '@myself'
created_date: '2026-07-28 20:37'
updated_date: '2026-07-30 08:52'
labels: []
dependencies: []
references:
  - openspec/changes/layer-crew-sources/proposal.md
documentation:
  - doc/guides/crew-provisioning.md
priority: medium
type: feature
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Allow fleets to combine a shared agents-hub with fleet-specific crew repositories through one ordered convention. Scalar and array source assignments remain valid; each configured repo contributes global assets and optional per-vessel app overlays, while AGENTS.md is selected only from app-specific files. Muster, status, crew init, checkout, and update must share this model and guide users to remove exact redundant vessel config. See the layer-crew-sources OpenSpec change for the complete contract.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Scalar crew source assignments remain valid without deprecation warnings.
- [ ] #2 Fleet- and vessel-level agents, commands, skills, and plugins accept multiple source paths.
- [ ] #3 Each fleet source interleaves its root assets with an existing apps/<vessel>/<kind> overlay; later repos and explicit vessel sources win target collisions.
- [ ] #4 Conventional AGENTS.md selection uses the last crew repo containing apps/<vessel>/AGENTS.md, never falls back to root AGENTS.md, honors explicit overrides, and fits out the last repo.
- [ ] #5 fleet crew muster reports cross-source overrides without failing the command.
- [ ] #6 Muster and fleet status --crew use the same effective conventional and host-specific sources.
- [ ] #7 fleet status and fleet crew muster emit one aggregated cleanup notice for exact redundant vessel crew keys without flagging custom values or editing manifests.
- [ ] #8 fleet crew init no longer writes vessel keys supplied by convention.
- [ ] #9 Checkout and update prioritize every configured crew repository that is also a vessel.
- [ ] #10 README, crew provisioning guidance, release notes, focused tests, and the complete test suite cover the new contract.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Map existing crew configuration, effective-source, muster, status, crew-init, checkout, and update behavior with focused tests.
2. Add shared layered crew resolution and conventional AGENTS selection, preserving manifest path safety and scalar compatibility.
3. Apply later-source target selection, override and cleanup reporting, crew-vessel ordering, and crew-init changes.
4. Add coverage and update README, provisioning guide, and changelog.
5. Run focused and complete test suites, record task completion, commit, and push.
<!-- SECTION:PLAN:END -->

## Comments

<!-- COMMENTS:BEGIN -->
author: Codex
created: 2026-07-30 08:52
---
Completion audit (2026-07-30): the change is not implemented on main. The active OpenSpec checklist remains 0/23, and the current code still lacks interleaved vessel overlays, later-source-wins target selection, multi-repository AGENTS selection, override reporting, redundant-config notices, convention-free crew init output, and ordered multi-crew-vessel checkout/update handling. Keep the implementation plan for the next voyage.
---
<!-- COMMENTS:END -->
