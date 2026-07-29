## 1. Manifest Classification

- [x] 1.1 Add configuration tests for omitted, true, false, and non-boolean vessel `shadow` values.
- [x] 1.2 Parse `shadow` as a strict boolean and expose a normalized boolean on every in-memory vessel.
- [x] 1.3 Add a regression test confirming canonical fleet vessel collections retain shadows for non-status command consumers.

## 2. Status Selection and CLI

- [x] 2.1 Add CLI argument tests for `--with-shadow`, its combination with `--all`, and unknown status options.
- [x] 2.2 Add status tests proving hidden shadows are excluded before git, backlog, and crew inspection and before fleet aggregation totals are computed.
- [x] 2.3 Implement a status working-set filter that excludes shadows for unscoped, sub-fleet, and manifest-path scopes unless `--with-shadow` is active.
- [x] 2.4 Add and satisfy tests for default output, `--all`, `--with-shadow`, `--with-shadow --all`, `--deep`, and grouped fleet totals.
- [x] 2.5 Add and satisfy tests proving an explicitly named shadow vessel is visible without `--with-shadow` while a fleet-scoped request still hides shadows.
- [x] 2.6 Update status help and top-level command summaries to document `--with-shadow` and its independent composition with `--all`.

## 3. Operational Invariant

- [x] 3.1 Verify checkout, update, push, crew muster, logbooks, and direct vessel command entry points continue receiving the unfiltered vessel collection.
- [x] 3.2 Add focused regression coverage at any command boundary where status scoping reuse could otherwise hide shadow vessels.

## 4. Documentation and UI Concept

- [x] 4.1 Document `shadow: true`, default status visibility, explicit targeting, `--with-shadow`, and non-status operational behavior in `README.md`.
- [x] 4.2 Update `doc/features/fleet-ui/v3-concept.md` without discarding concurrent concept work: add a conditional `Shadow Fleet (N)` control, separate shadow register, back navigation, and the “shadow follows its body” operational metaphor.
- [x] 4.3 Add a changelog entry for the manifest field and status flag.

## 5. Verification

- [x] 5.1 Apply the `code-security` skill to review strict manifest validation and status selection boundaries.
- [x] 5.2 Run focused configuration, CLI, status, and affected command tests.
- [x] 5.3 Run the complete `npm test` suite and review behavior against every OpenSpec scenario.
