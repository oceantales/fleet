1. Update the Update Command requirement with a scenario stating every present vessel fetches remotes regardless of cleanliness.
2. Modify `src/commands/update.js` to run `git fetch origin` before checking for a clean working tree, logging failures and continuing to the next vessel.
3. Add or adjust tests (if present) or notes to cover the new behavior, ensuring dirty vessels still skip rebases but after fetching.
4. Run the test suite to confirm no regressions.
