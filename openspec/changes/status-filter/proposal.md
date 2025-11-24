## Why
Users want to scope `fleet status` to a specific vessel or sub-fleet (including nested includes), or by pointing at a manifest path, to avoid noise in large fleets.

## What Changes
- Accept an optional argument to `fleet status` that can be a vessel name, a sub-fleet name, or a path to a manifest/directory; limit status output to that scope (including descendant includes).
- Preserve existing grouping/--deep/--all behavior within the filtered scope; error clearly when no match.

## Impact
- Spec: status command behavior and argument
- Code: status CLI parsing, scoping logic
- Tests/docs: examples and coverage for filtered status
