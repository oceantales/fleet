# Documentation Review: agents

**Branch:** `agents`
**Base:** `origin/main`
**Date:** 2026-02-09
**Reviewer:** review-docs agent
**Model:** gpt-5.3-codex

---

## Summary

**Total findings:** 7
- Critical: 2 (major missing user documentation, incomplete OpenSpec change)
- Important: 4 (spec/help mismatches, missing reference docs)
- Minor: 1 (code-level documentation quality)

**Key concerns:**
1. `README.md` was not updated for the new crew provisioning command surface (`crew init`, `crew muster`, `logbooks`, `vessel flag`, `status --crew`).
2. One OpenSpec change (`update-vessel-name-scoping`) is present in the branch but clearly not implemented and left with unchecked tasks, making the docs set internally inconsistent.
3. Several OpenSpec/task assertions overstate current behavior (for example, `status --crew` coverage and vessel flag validation semantics).

---

## Existing Documentation Issues

### Finding 1: README does not document the new crew provisioning feature set

**Location:** `README.md:66`, `README.md:83`, `README.md:85`

**Issue:** The command overview and quick-start sections do not include the new crew-first workflows added by this branch (`fleet crew init`, `fleet crew muster` aliasing, `fleet logbooks`, `fleet vessel ... flag`, `fleet status --crew`).

**Impact:** Users can install a build with these commands but have no canonical usage docs in the primary entrypoint documentation.

**Evidence:** `git diff origin/main...HEAD` shows no changes to `README.md` while command surface expanded in `src/cli.js`.

**Suggested fix:**
```markdown
Add a "Crew Provisioning" subsection to README with:
- fleet crew init [--name] [--target]
- fleet crew muster [scope] [--dry-run] (and note that fleet muster is alias)
- fleet logbooks [scope]
- fleet logbooks search <pattern> [scope]
- fleet vessel [vessel] flag <url> [--push]
- fleet status --crew

Add a manifest snippet documenting `crew:` keys:
assistants, agents, commands, skills, agents_md, claude_md, cargo, logbooks.
```

**Category:** Critical

---

### Finding 2: OpenSpec tasks claim README updates that did not happen

**Location:** `openspec/changes/add-logbooks-search/tasks.md:52`, `openspec/changes/add-muster-command/tasks.md:54`

**Issue:** Both task files mark README-related documentation work as complete (`[x]`), but the branch does not modify `README.md`.

**Impact:** OpenSpec progress tracking is misleading; reviewers and maintainers cannot trust completion state for documentation deliverables.

**Suggested fix:**
```markdown
Either:
1) update README to match checked tasks, or
2) uncheck those tasks and leave a follow-up ticket reference.
```

**Category:** Important

---

## Missing Documentation

### Finding 3: Missing dedicated user guide for crew manifest schema and precedence rules

**Context:** Crew schema and merge behavior are implemented in `src/lib/config.js` and `src/lib/crew.js`, but only represented in OpenSpec artifacts.

**Location:** `src/lib/config.js:193`, `src/lib/crew.js:78`

**Missing documentation:**
1. Fleet-level vs vessel-level precedence for `agents`, `commands`, `skills`, `cargo`, and `assistants`.
2. Agent filename routing (`<name>.<assistant>.md`) and suffix behavior.
3. Constraints such as `logbooks` requiring relative paths.

**Suggested location:** `doc/guides/crew-provisioning.md` (plus a concise README pointer).

**Suggested content:**
```markdown
## Crew Configuration

Use `crew:` in `.fleet.yml` to define assistant provisioning sources.

### Merge model
- Fleet-level `crew` provides defaults.
- Vessel-level `crew` overrides/extends per vessel.
- `assistants` on a vessel must be a subset of fleet assistants.

### Agent routing
- `name.md` -> all assistants
- `name.opencode.md` -> only `.opencode/agents/name.md`

### Example
crew:
  assistants: [claude, opencode, codex, gemini]
  agents: agents/
  commands: commands/
  skills: skills/
  agents_md: AGENTS.md
  claude_md: CLAUDE.md
  cargo:
    openspec: openspec/
  logbooks:
    - doc/research
    - doc/reviews
```

**Category:** Important

---

### Finding 4: Missing docs for `fleet crew init` side effects and safety expectations

**Context:** `fleet crew init` performs non-trivial side effects (filesystem scaffolding, `git init`, initial commit, manifest rewrites).

**Location:** `src/commands/crew-init.js:249`, `src/commands/crew-init.js:290`, `src/commands/crew-init.js:364`

**Missing documentation:**
1. It creates and commits a new local repository automatically.
2. It mutates top-level and per-vessel `crew` manifest sections.
3. Conflict handling behavior (warn-and-keep existing values).

**Suggested location:** `README.md` command reference + `doc/guides/crew-provisioning.md` operational details.

**Suggested content:**
```markdown
`fleet crew init` side effects:
- creates scaffold files/directories
- runs `git init`, `git add .`, and creates an initial commit
- adds a new vessel (default `agents`) to manifest
- writes/merges `crew:` configuration
- preserves pre-existing `crew.*` values and prints warnings on conflicts
```

**Category:** Important

---

## Code Documentation Quality

### Finding 5: Complex orchestration code lacks JSDoc/API-level documentation

**Location:** `src/commands/status.js:299`, `src/commands/muster.js:288`, `src/commands/crew-init.js:249`

**Issue:** High-complexity exported functions are largely undocumented (no JSDoc describing inputs, side effects, and return contracts).

**Impact:** Maintenance and onboarding cost increase; behavior expectations are inferred from implementation and tests only.

**Suggested improvement:**
```js
/**
 * Distributes crew resources to one vessel.
 *
 * @param {object} vessel - Resolved vessel config (name, target, source).
 * @param {object|null} fleetCrew - Fleet-level crew configuration.
 * @param {{dryRun?: boolean}} options
 * @returns {Promise<{created:number,updated:number,skipped:number,removed:number}>}
 */
export async function musterVessel(...) { ... }
```

**Category:** Minor

---

## OpenSpec Completeness and Consistency

### Finding 6: `update-vessel-name-scoping` change is included but not implemented

**Current location:** `openspec/changes/update-vessel-name-scoping/tasks.md:5`

**Issue:** This change contains only unchecked tasks and no corresponding implementation evidence in changed runtime behavior.

**Impact:** The branch documentation package is internally inconsistent: it includes a major proposal/spec that appears intentionally deferred.

**Suggested location:**
- Keep as draft-only OpenSpec change outside this implementation branch, or
- complete implementation/tests before including it in this branch review scope.

**Migration plan:**
1. Move unfinished change to a separate branch or mark clearly as deferred.
2. Align proposal/spec wording with actual delivery scope of this branch.
3. Ensure tasks reflect true completion state before merge.

**Category:** Critical

---

### Finding 7: Some OpenSpec statements overstate current behavior

**Location:**
- `openspec/changes/add-logbooks-search/proposal.md:44`
- `openspec/changes/add-vessel-flag/proposal.md:29`
- `openspec/changes/add-vessel-flag/specs/fleet/spec.md:78`

**Issue:**
1. `status --crew` is described as indicating whether crew is configured (yes/no), but output currently suppresses crew info when not configured (`src/commands/status.js:117`).
2. Proposal says remote URL format is validated, but implementation checks only non-empty string (`src/commands/vessel.js:67`).
3. Spec says only `remote` changes and other manifest content/comments are preserved; implementation reserializes via parse/serialize and does not preserve comments/formatting guarantees (`src/commands/vessel.js:116`, `src/commands/add.js:123`).

**Suggested fix:**
```markdown
Tighten proposal/spec wording to match shipped behavior OR implement the stricter behavior and add tests.
```

**Category:** Important

---

## CLI Help Text Coverage

- Top-level and command help in `src/cli.js` is generally clear and includes examples for `vessel` plus complete flags for `status`.
- Help is not fully comprehensive for nested `vessel` subcommands; `fleet vessel flag --help` currently returns generic vessel help instead of flag-specific usage details.
- Recommend adding dedicated help topics for `vessel flag` and `vessel backlog` similar to the existing `crew init` and `crew muster` help handling.

---

## Positive Observations

- OpenSpec coverage is broad: each major feature has proposal/spec/tasks and one change includes design notes.
- CLI usage texts are internally consistent with command names and nautical language.
- Tests provide strong executable documentation for crew config parsing, muster behavior, logbook search, and vessel flag workflows.

---

## Recommendations

**Priority order:**
1. Update `README.md` for the full crew provisioning command surface and config schema.
2. Resolve OpenSpec inconsistency (defer or implement `update-vessel-name-scoping`; correct overstated claims).
3. Add a focused crew provisioning guide under `doc/guides/` and link it from README.
4. Add minimal JSDoc to high-complexity exported command functions.

**Estimated effort:** Moderate
