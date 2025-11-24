1. Extend the Fleet specification with a Push Command requirement covering clean-check, ahead detection, and behavior for missing/dirty vessels.
2. Implement `fleet push` (CLI wiring plus new command handler) that fetches remotes, verifies cleanliness, checks divergence, and runs `git push origin <branch>` when ahead.
3. Add integration tests demonstrating pushes occur only for clean ahead vessels and skips for others.
4. Update README/usage docs and run the full test suite.
