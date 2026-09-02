---
id: TASK-27
title: Block directives and an always-rendered host variant for AGENTS.md
status: To Do
assignee: []
created_date: '2026-09-02 11:15'
updated_date: '2026-09-02 22:04'
labels: []
dependencies:
  - TASK-26
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Implement OpenSpec change add-agents-md-block-directives. Stop duplicating block bodies into every apps/{vessel}/AGENTS.md. The versioned file becomes author-owned and carries one-line <!-- FLEET:BLOCK ID --> directives; muster renders apps/{vessel}/AGENTS.<hostname>.md on every run as a verbatim copy with the directives expanded, and only that render is symlinked into the vessel root. Legacy expanded START/END pairs are reported and passed through untouched -- never refreshed, emptied or stripped. Removing the versioned-file write also removes the last default-path stub creation, which closes task-25. See openspec/changes/add-agents-md-block-directives/{design,tasks}.md.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A normal muster run leaves apps/{vessel}/AGENTS.md byte-identical.
- [ ] #2 AGENTS.<hostname>.md is rendered whenever the versioned file exists, even with no host block configured, and is the only symlink target.
- [ ] #3 Author prose is reproduced byte-for-byte; only directive lines are substituted.
- [ ] #4 A legacy expanded START/END pair is warned about and passed through verbatim; a directive plus a legacy pair for the same block reports a duplicate.
- [ ] #5 A configured block with no directive is appended to the render and reported, so guardrails cannot be silently dropped.
- [ ] #6 An unknown directive id is warned about and left in place.
- [ ] #7 Missing versioned file: warn, render nothing, symlink nothing, create nothing; --fit-out creates a directive-only stub.
- [ ] #8 **/AGENTS.*.md remains in the crew repo git exclude; git status shows no new untracked render.
- [ ] #9 npm test passes; verified against a live crew repo with a real muster run, before and after migrating its vessels to directives.
<!-- AC:END -->
