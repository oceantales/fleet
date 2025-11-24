# Proposal: Add fleet push for ahead clean vessels

## Problem
Fleet currently lacks a command to push local work after `fleet update` or manual commits. Users must `cd` into each vessel and run `git push`, even when they only need to push branches that are already clean and ahead of their origin counterpart.

## Desired Outcome
Provide a `fleet push` command that iterates over vessels, ensures their working trees are clean, checks whether the configured branch is ahead of `origin/<branch>`, and pushes only those that need it. Vessels that are missing, dirty, or already in sync should be reported but not pushed.

## Scope
- New CLI command wiring and help text.
- Git helper reuse (or light extensions) to detect ahead-of-origin state and perform pushes safely.
- Output summarizing pushes and skipped vessels.

## Out of Scope
- Force pushes or handling non-origin remotes.
- Automatically fetching remotes on behalf of other commands (handled elsewhere).
