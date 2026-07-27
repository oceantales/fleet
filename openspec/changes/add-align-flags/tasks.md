## 1. CLI contract

- [x] 1.1 Parse `fleet update --align-flags`, `--dry-run`, and `--yes`, reject invalid combinations, and document the options in CLI help.

## 2. Flag alignment

- [x] 2.1 Implement a safe, two-phase planner that inspects `origin` fetch and explicit push URLs for every checked-out vessel.
- [x] 2.2 Implement preview, one-time confirmation, non-interactive `--yes` handling, and application of the approved reflag plan without shell interpolation.
- [x] 2.3 Run normal fetch/rebase only for vessels with an already aligned or successfully aligned flag; preserve ordinary update behavior.

## 3. Verification and documentation

- [x] 3.1 Add integration-style tests for fetch/push alignment, dry run, confirmation/non-interactive behavior, failure isolation, and unchanged ordinary update behavior.
- [x] 3.2 Update the README and Fleet command reference with the Gitea-migration workflow and option semantics.
- [x] 3.3 Run the focused and full test suites, then validate the OpenSpec change.
