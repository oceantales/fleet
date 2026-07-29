---
id: TASK-22
title: Evaluate Fleet plugin and hook extension model
status: To Do
assignee: []
created_date: '2026-07-29 05:30'
labels: []
dependencies: []
priority: medium
type: spike
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Conduct a structured sparring between the user and an agent to evaluate how Fleet could support individual workflows through plugins, hooks, or another extension mechanism without adding those workflows to Fleet core.

Use managing Gopass secrets and providing selected secrets to vessels through `.envrc` files, both via a UI, as the primary example. Gopass and `.envrc` are illustrative choices rather than prescribed Fleet dependencies. The evaluation should identify the smallest useful extension contract, its boundaries, and whether Fleet should provide one at all.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A user-agent sparring captures representative extension use cases, user needs, constraints, and non-goals.
- [ ] #2 The evaluation compares viable extension approaches, including plugins and lifecycle hooks, and records their tradeoffs.
- [ ] #3 The Gopass-to-.envrc UI workflow is mapped end to end as a reference use case while keeping Gopass, .envrc, and the UI outside Fleet core.
- [ ] #4 The evaluation addresses extension discovery, configuration, lifecycle events, data exchange, error handling, compatibility, and cross-platform behavior.
- [ ] #5 Security and trust boundaries are documented, including secret exposure, subprocess execution, permissions, logging, and failure isolation.
- [ ] #6 A recommendation is documented with rationale, a minimal proposed extension contract if applicable, rejected alternatives, and explicit non-goals.
- [ ] #7 Concrete follow-up tasks are identified for any prototype or implementation work; this evaluation task itself does not require implementation.
<!-- AC:END -->
