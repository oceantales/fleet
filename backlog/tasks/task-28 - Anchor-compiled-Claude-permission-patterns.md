---
id: TASK-28
title: Anchor compiled Claude permission patterns
status: Done
assignee: []
created_date: '2026-09-06 20:46'
updated_date: '2026-09-06 20:52'
labels: []
dependencies: []
priority: high
type: feature
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Implement OpenSpec change update-permission-anchorage. toClaudePathPattern() in src/lib/config-compiler.js has no case for '~/', so a home-anchored deny such as "~/.ssh/**" compiles to Read(./**/~/.ssh/**) and matches nothing; $HOME/ is mangled the same way. Also stop emitting Write()/MultiEdit() rules, which Claude Code never consults and warns about at startup, and reserve _-prefixed keys in config/agents.json as documentation so the file can carry a _comment. See openspec/changes/update-permission-anchorage/{proposal,design,tasks}.md.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A '~/' pattern compiles to Read(~/...) rather than Read(./**/~/...)
- [x] #2 A '$HOME/' pattern compiles to its ~/ equivalent and warns that ~/ is the portable form
- [x] #3 Existing anchors are unchanged: /x becomes //x, and a bare name still becomes ./**/name
- [x] #4 An edit entry emits Edit() only, with no Write() or MultiEdit() rule
- [x] #5 Keys beginning with _ are excluded from both compiled outputs, at top level and inside permission maps
- [x] #6 README and CHANGELOG document the anchor forms and state that ~/ denies were previously inert
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implemented as OpenSpec change update-permission-anchorage. Verified against the ~/bh reference fleet: generated claude-settings.json now carries Read(~/.ssh/**) etc., zero Write(/MultiEdit( rules, zero ./**/~/ rules. $HOME warnings deduplicated to one per distinct pattern per run (5, down from 50 across 9 vessels). Still unverified because it needs a fresh session: absence of 'not matched by file permission checks' startup warnings, and direct enforcement of the ~/ denies (tasks 6.4/6.5).
<!-- SECTION:NOTES:END -->
