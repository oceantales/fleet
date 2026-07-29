## 1. Configuration and Resolution Contract

- [ ] 1.1 Add crew configuration tests covering scalar and array values for fleet- and vessel-level agents, commands, skills, and plugins.
- [ ] 1.2 Preserve vessel-level plugin paths when assembling parsed vessel crew configuration.
- [ ] 1.3 Add crew resolution tests for fleet-first then vessel layering, later-source precedence, and exact-path deduplication at the last effective position.
- [ ] 1.4 Add tests for interleaved root and `apps/<vessel>/<kind>` layers across two crew repos, including missing optional app directories and explicit vessel overrides.
- [ ] 1.5 Implement a shared effective crew resolver that expands conventional app overlays and preserves scalar behavior.
- [ ] 1.6 Add AGENTS selection tests for last-existing-repo precedence, no root fallback, explicit vessel overrides, host-specific sources, and fit-out in the last repo.
- [ ] 1.7 Implement conventional AGENTS selection and expose the selected source to muster and status.

## 2. Muster Target Selection

- [ ] 2.1 Add muster integration fixtures with non-conflicting assets from multiple sources for all four crew asset kinds.
- [ ] 2.2 Add muster integration tests for later-source collisions across agents, commands, skills, and plugins, including a vessel source overriding fleet sources.
- [ ] 2.3 Change muster candidate selection so each final target is provisioned once from its last effective source while preserving existing within-source routing behavior.
- [ ] 2.4 Add tests for concise override entries containing vessel, target, replaced source, and winning source, with no override output for collision-free provisioning.
- [ ] 2.5 Implement informational override reporting for normal and dry-run muster execution.

## 3. Convention Consistency and Cleanup Guidance

- [ ] 3.1 Add redundancy-analysis tests for exact conventional keys, custom values, mixed source lists, the crew-repo vessel exception, and aggregated output.
- [ ] 3.2 Implement one aggregated redundant-config notice for every `fleet status` run and every `fleet crew muster` run without changing manifests.
- [ ] 3.3 Update `fleet crew init` and its tests so conventional vessel keys are no longer written.
- [ ] 3.4 Update crew-state tests so status recognizes the same conventional directories and host-specific AGENTS source selected by muster.
- [ ] 3.5 Replace single-crew-vessel discovery with ordered multi-crew-vessel discovery and add checkout/update ordering tests.

## 4. Documentation and Rollout

- [ ] 4.1 Update `README.md` with scalar and array syntax plus interleaved `agents-hub` and fleet-specific root/app layers.
- [ ] 4.2 Update `doc/guides/crew-provisioning.md` to document all four source kinds, AGENTS app-file selection, no root fallback, redundancy notices, and override output.
- [ ] 4.3 Add a changelog entry calling out collision precedence, root AGENTS fallback removal, scalar compatibility, and manifest cleanup guidance.

## 5. Verification

- [ ] 5.1 Apply the `code-security` skill to review manifest-controlled path handling, crew-root inference, and fit-out boundaries.
- [ ] 5.2 Run focused crew configuration, muster, status-crew, crew-init, checkout, and update tests.
- [ ] 5.3 Run the complete `npm test` suite and review the implementation against the OpenSpec scenarios.
