---
id: TASK-20
title: Layer multiple crew sources and vessel overlays
status: To Do
assignee: []
created_date: '2026-07-28 20:37'
updated_date: '2026-07-29 05:16'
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
