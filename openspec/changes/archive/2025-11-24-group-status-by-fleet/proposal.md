## Why
Status output lists every vessel flat, which gets noisy for fleets with included sub-fleets. Users want a one-line overview per (sub)fleet and an optional expanded view grouped by sub-fleet.

## What Changes
- Add grouped status output: one line per manifest (root and included) showing clean vs unclean vessel counts; clean groups hide unless `--all`.
- For unclean groups, list the vessels needing attention (without per-file/commit counts).
- Add `--deep` to expand each group into a tree showing its vessels (respects `--all`).

## Impact
- Spec: status command behavior and flags
- Code: status command formatting/aggregation
- Tests/docs: updated to describe grouped output and new flag
