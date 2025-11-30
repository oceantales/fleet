## 1. CLI + Dependency Wiring
- [x] 1.1 Add `backlog.md` to package.json dependencies and ensure the binary is exposed when Fleet runs.
- [x] 1.2 Remove freight command registration from `src/cli.js` and delete supporting command modules/tests.
- [x] 1.3 Implement `fleet vessel [vessel] backlog ...` command that locates the vessel (argument or CWD), runs the `backlog` binary in its target directory, and propagates exit codes/output.

## 2. Status Backlog Integration
- [x] 2.1 Add `--backlog` and `--no-backlog` flags plus `FLEET_STATUS_BACKLOG` env parsing to configure backlog rendering defaults.
- [x] 2.2 When backlog rendering is enabled, execute `backlog tasks list --plain` per vessel and print the result under the vessel’s status line.
- [x] 2.3 Independently of the toggle, compute counts of `To Do` and `In Progress` tasks per vessel and append non-zero counts to each vessel summary line (e.g., `, 2 To Do, 1 In Progress`).
- [x] 2.4 Handle vessels without backlog data (e.g., backlog not installed, command errors, missing repo) with graceful fallbacks logged once per vessel.

## 3. Documentation & Tests
- [x] 3.1 Update README/help docs to describe `fleet vessel ... backlog` usage and remove freight references.
- [x] 3.2 Extend status command tests (or add new ones) that cover env/flag precedence and backlog output injection.
- [x] 3.3 Add tests for the vessel command wrapper and backlog parsing helpers.
- [x] 3.4 Run the existing test suite and lint checks, adjusting fixtures as needed.
