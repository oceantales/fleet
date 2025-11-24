## 1. Specification
- [x] 1.1 Add MODIFIED requirements for status grouping, clean/unclean counts, `--deep`, and `--all` interaction.

## 2. Implementation
- [x] 2.1 Aggregate status results by manifest (root and included sub-fleets).
- [x] 2.2 Default output: one line per fleet; clean fleets hidden unless `--all`.
- [x] 2.3 Non-clean fleets show vessel names needing attention; counts are per-vessel, not per-file/commit.
- [x] 2.4 `--deep` expands fleets into grouped vessel lines; respects `--all`.
- [x] 2.5 Update CLI help/README.

## 3. Tests
- [x] 3.1 Add unit tests for grouping/`--all`/`--deep` formatting.
- [x] 3.2 Ensure existing status tests still pass.
