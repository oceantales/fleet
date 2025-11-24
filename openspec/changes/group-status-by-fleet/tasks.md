## 1. Specification
- [ ] 1.1 Add MODIFIED requirements for status grouping, clean/unclean counts, `--deep`, and `--all` interaction.

## 2. Implementation
- [ ] 2.1 Aggregate status results by manifest (root and included sub-fleets).
- [ ] 2.2 Default output: one line per fleet; clean fleets hidden unless `--all`.
- [ ] 2.3 Non-clean fleets show vessel names needing attention; counts are per-vessel, not per-file/commit.
- [ ] 2.4 `--deep` expands fleets into grouped vessel lines; respects `--all`.
- [ ] 2.5 Update CLI help/README.

## 3. Tests
- [ ] 3.1 Add unit tests for grouping/`--all`/`--deep` formatting.
- [ ] 3.2 Ensure existing status tests still pass.
