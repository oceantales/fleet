1. Capture requirements for filtering, verbose flag, rebase indicator, and formatting updates in spec deltas; validate with `openspec`.
2. Update CLI argument parsing to accept `-v|--verbose` and `--show-rebase`, wiring them into `status` command execution.
3. Extend git helper(s) to detect branch sync state vs. `origin/<branch>` and ancestry relative to `origin/main`.
4. Rework `status` reporting to format repo names in bold, apply color-coded status labels (with `NO_COLOR` fallback), and filter default output to dirty or unsynced vessels unless verbose.
5. Add or update automated tests covering new helper logic and command behavior (filtering, formatting toggles, rebase indicator).
6. Document the new flags in README/usage help if applicable.
