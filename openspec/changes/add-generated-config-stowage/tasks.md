# Tasks: Stow the Crew Repo's Generated Assistant Configs

Depends on `add-gitignore-stowage`. Do not start before that change is applied — it supplies the
region, the rule builder, and the hidden-path report this change extends.

## 1. Generated-artifact rule class

**File:** `src/lib/stowage.js`

- [ ] 1.1 Extend `buildStowageRules({ targets, trackedEntries, excludes })` with a
      `generatedPatterns` input: fleet-authored patterns emitted verbatim, bypassing
      `escapeIgnorePath()`. Distinct from `excludes` (operator-authored) so the two can be
      ordered and documented separately.
- [ ] 1.2 Place generated patterns after the anchored paths and before `excludes`, sorted, so
      region order stays deterministic.

## 2. Registering the compiled configs

**File:** `src/commands/muster.js`

- [ ] 2.1 Add `CREW_GENERATED_PATTERNS = ['/config/opencode.json', '/config/claude-settings.json', '/apps/*/config/opencode.json', '/apps/*/config/claude-settings.json']`.
- [ ] 2.2 Emit them into the crew vessel's region when `<crewRepoRoot>/config/agents.json`
      exists — the check is file presence, deliberately *not* `composeVesselConfigs()`'s
      `enabled` result, which depends on crew-root derivability and therefore on the
      individual's manifest.
- [ ] 2.3 Identify the crew vessel by comparing `vessel.target` against the derived crew repo
      root; ordinary vessels get no compiled-config rules.
- [ ] 2.4 Register the four compiled paths (and the per-vessel ones actually written) in the
      fleet-created set that the hidden-path report consults, so muster does not warn about its
      own output.

## 3. Tracked-artifact report

**File:** `src/commands/muster.js`

- [ ] 3.1 After writing the region, query `runGit(['ls-files', '-z', '--', <compiled paths>], { cwd: crewRepoRoot })`.
- [ ] 3.2 For each hit, warn that the file is compiled output but still tracked, naming
      `git rm --cached <path>`. One line per file, once per run.
- [ ] 3.3 Never modify the index.

## 4. Tests

**Files:** `test/stowage.test.js`, `test/muster.test.js`

- [ ] 4.1 `buildStowageRules()` emits generated patterns verbatim — `/apps/*/config/opencode.json`
      keeps its `*` and gains no escaping.
- [ ] 4.2 Two vessel sets over the same crew repo render byte-identical regions.
- [ ] 4.3 Crew repo with `config/agents.json` gets the four rules; without it, none.
- [ ] 4.4 An ordinary vessel's region gets none of them.
- [ ] 4.5 `config/agents.json` and `apps/<vessel>/config/agents.json` are not ignored by the
      resulting rule set.
- [ ] 4.6 No hidden-path warning for compiled output.
- [ ] 4.7 A tracked `config/opencode.json` produces the `git rm --cached` warning; an untracked
      one produces none; the index is unchanged either way.

## 5. Documentation

- [ ] 5.1 `doc/guides/crew-provisioning.md` — `config/agents.json` is the source of truth;
      `config/*.json` and `apps/*/config/*.json` are its compiled form. Include the shared-crew /
      individual-manifest scenario as the reason.
- [ ] 5.2 `README.md` — note in the crew schema that compiled configs are not versioned.
- [ ] 5.3 `CHANGELOG.md` entry.

## 6. Repo migration (once, in the shared crew repo)

- [ ] 6.1 `git rm --cached config/opencode.json config/claude-settings.json 'apps/*/config/opencode.json' 'apps/*/config/claude-settings.json'`
- [ ] 6.2 Commit, and tell the team to pull before their next muster.

## 7. Verification

- [ ] 7.1 `npm test`.
- [ ] 7.2 `openspec validate add-generated-config-stowage --strict`.
- [ ] 7.3 In the real `agents` repo: muster, `git rm --cached` the four path groups, muster
      again, and confirm `git status` is clean on a second and third run.
- [ ] 7.4 Confirm on a machine with a different checkout path that the region is byte-identical
      while `apps/<vessel>/config/opencode.json` legitimately differs.

## 8. Noted, not scheduled

- [ ] 8.1 Record in `doc/` or a backlog task that the legacy fallback at `muster.js:657-695`
      merges machine-specific absolute topology paths into `config/opencode.json` and
      `config/claude-settings.json` in place. **Latent and unobserved** — it requires composition
      to be disabled, which no crew repo in use does, and the observed churn was entirely in
      stage (b). Stowing the output makes it moot. Written down only so the code fact is not
      rediscovered as a mystery; no change proposal is warranted on current evidence.
