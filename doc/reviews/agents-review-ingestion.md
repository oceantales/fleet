# Review Ingestion: agents

**Review file:** `doc/reviews/agents-review.md`
**Output:** `doc/reviews/agents-review-ingestion.md`
**Ingested:** 2026-02-09
**Session:** OpenCode / User

---

## Summary

- **Implement now:** 17 items
- **Follow-up tasks:** 5 items
- **Disagreed:** 0 items
- **Skipped:** 3 items

---

## Implement Now

Items agreed to implement in current scope.

### 1. Apply included-manifest fleet crew to vessels without explicit crew

**Source:** `doc/reviews/agents-review.md:69`
**Original finding:**
> Included-manifest fleet crew is not applied to vessels without explicit vessel crew.

**Agreed approach:**
Persist effective crew context per vessel during config load (e.g., `vessel.fleetCrew` or `vessel.effectiveCrew`) and ensure `muster`, `status --crew`, and `logbooks` resolve using that per-vessel context; add regression tests for included-manifest crew inheritance.

---

### 2. Validate manifest and duplicate vessel names before `crew init` side effects

**Source:** `doc/reviews/agents-review.md:77`
**Original finding:**
> `crew init` performs irreversible side effects before manifest validation.

**Agreed approach:**
Load/validate manifest and check duplicate vessel names before creating directories, running git init, or committing; only scaffold after passing validations.

---

### 3. Harden cargo/assistant identifiers against path traversal

**Source:** `doc/reviews/agents-review.md:85`
**Original finding:**
> Path traversal risk through unvalidated cargo names and assistant identifiers.

**Agreed approach:**
Reject assistant/cargo identifiers containing path separators or `..` and enforce a safe identifier regex (for example `^[A-Za-z0-9._-]+$`) during config load; fail config on invalid values.

---

### 4. Validate manifest before mutating git remotes in `vessel flag`

**Source:** `doc/reviews/agents-review.md:93`
**Original finding:**
> `vessel flag` mutates git remote before manifest consistency checks.

**Agreed approach:**
Parse manifest and verify vessel entry before updating `origin`; only mutate git after passing validation.

---

### 5. Document crew provisioning commands and manifest schema in README

**Source:** `doc/reviews/agents-review-docs.md:27`
**Original finding:**
> README does not document the new crew provisioning feature set.

**Agreed approach:**
Add a README section covering `fleet crew init`, `fleet crew muster` (alias of `fleet muster`), `fleet logbooks`/`search`, `fleet vessel flag`, and `fleet status --crew`, plus a manifest `crew:` schema snippet.

---

### 6. Add a dedicated crew provisioning guide for schema and precedence

**Source:** `doc/reviews/agents-review-docs.md:76`
**Original finding:**
> Missing dedicated user guide for crew manifest schema and precedence rules.

**Agreed approach:**
Create `doc/guides/crew-provisioning.md` documenting merge model, routing rules, constraints, and an example, then link from README.

---

### 7. Document `fleet crew init` side effects and safety behavior

**Source:** `doc/reviews/agents-review-docs.md:123`
**Original finding:**
> Missing docs for `fleet crew init` side effects and safety expectations.

**Agreed approach:**
Document git init/commit behavior, manifest mutations, and conflict-preservation warnings in README and the crew provisioning guide.

---

### 8. Add minimal JSDoc for complex exported command functions

**Source:** `doc/reviews/agents-review-docs.md:152`
**Original finding:**
> Complex orchestration code lacks JSDoc/API-level documentation.

**Agreed approach:**
Add lightweight JSDoc for key exported functions in `muster`, `status`, and `crew-init` describing inputs, side effects, and return values.

---

### 9. Provide dedicated help text for `fleet vessel flag`

**Source:** `doc/reviews/agents-review-docs.md:223`
**Original finding:**
> `fleet vessel flag --help` returns generic vessel help instead of flag-specific usage.

**Agreed approach:**
Add a help handler for `vessel flag` similar to `crew init`/`crew muster` help.

---

### 10. Support `~` expansion for `crew init --target`

**Source:** `doc/reviews/agents-review-principles.md:52`
**Original finding:**
> `crew init --target` does not honor tilde path semantics.

**Agreed approach:**
Expand `~` to home before `path.resolve`, reusing the same helper used for config path resolution.

---

### 11. Guard direct symlink sources at muster time

**Source:** `doc/reviews/agents-review-principles.md:122`
**Original finding:**
> Symlink source existence is assumed at muster time for direct file/dir links.

**Agreed approach:**
Check source existence for `agents_md`, `claude_md`, and `cargo` paths before linking; warn and skip when missing.

---

### 12. Add logbooks search error-path tests

**Source:** `doc/reviews/agents-review-tests.md:45`
**Original finding:**
> Missing error-path assertion for logbook search command failures.

**Agreed approach:**
Add tests for search subprocess exit code >1 warning, stderr propagation, and missing vessel target skip behavior.

---

### 13. Add `crew init` conflict-preservation tests

**Source:** `doc/reviews/agents-review-tests.md:66`
**Original finding:**
> `crew init` conflict-preservation paths are not validated.

**Agreed approach:**
Add tests for preserving existing `crew.*` values with warnings and duplicate vessel-name rejection.

---

### 14. Ensure deterministic temp-dir cleanup in tests

**Source:** `doc/reviews/agents-review-tests.md:90`
**Original finding:**
> Temporary directory cleanup is not centralized or guaranteed.

**Agreed approach:**
Introduce a shared cleanup helper and register temp paths for `rm -rf` in teardown hooks across new test files.

---

### 15. Consolidate repeated test helpers

**Source:** `doc/reviews/agents-review-tests.md:109`
**Original finding:**
> Repeated test utilities could be consolidated.

**Agreed approach:**
Create shared test helpers for temp dir lifecycle, path existence checks, and output capture, then reuse across test files.

---

### 16. Implement stricter OpenSpec behavior: URL validation, manifest preservation, status --crew configured output

**Source:** `doc/reviews/agents-review-principles.md` (multiple findings)
**Original finding:**
> OpenSpec proposals specify URL validation for `vessel flag`, comment-preserving manifest writes, and configured output in `status --crew`, but current implementation does not match.

**Agreed approach:**
Add URL validation in `vessel flag` (reject obviously invalid URLs), use targeted text replacement for manifest writes to preserve comments/formatting, and ensure `status --crew` displays configured vs effective crew state per spec.

---

### 17. Warn and skip unknown assistant suffixes during muster

**Source:** `doc/reviews/agents-review.md` (unknown suffix finding)
**Original finding:**
> Files with unrecognized assistant suffixes (e.g. `agent.something.md`) are silently distributed as universal files.

**Agreed approach:**
During muster, detect files matching `name.suffix.md` where `suffix` is not a known assistant (claude, opencode, codex, gemini). Log a warning and skip distribution. Files without any assistant suffix (`name.md`) remain universal.

---

## Follow-up Tasks

Items to be addressed in separate tickets.

### 1. Memoize crew link planning and stream logbooks search for scale

**Source:** `doc/reviews/agents-review.md:101`
**Original finding:**
> `status --crew` and logbook search scale linearly with repeated full scans.

**Ticket:** TBD (backlog task)
**Reason for deferral:** Performance optimization across large fleets is larger scope than current feature delivery.

---

### 2. Extract shared vessel scoping helpers out of `status.js`

**Source:** `doc/reviews/agents-review-architecture.md:32`
**Original finding:**
> Scope resolution is coupled to `status` command module.

**Ticket:** TBD (backlog task)
**Reason for deferral:** Architectural refactor not required for current correctness issues.

---

### 3. Centralize crew link planning for muster/status

**Source:** `doc/reviews/agents-review-architecture.md:57`
**Original finding:**
> Crew link planning is duplicated across muster and status.

**Ticket:** TBD (backlog task)
**Reason for deferral:** Refactor touches multiple commands and can be staged after correctness fixes.

---

### 4. Consolidate manifest parsing/serialization into a shared module

**Source:** `doc/reviews/agents-review-architecture.md:86`
**Original finding:**
> Manifest serialization/parsing is duplicated and divergent.

**Ticket:** TBD (backlog task)
**Reason for deferral:** Larger refactor with ripple effects; can follow after stabilization.

---

### 5. Decompose CLI parser/orchestration in `src/cli.js`

**Source:** `doc/reviews/agents-review-architecture.md:118`
**Original finding:**
> CLI orchestration is accumulating parser and workflow responsibilities.

**Ticket:** TBD (backlog task)
**Reason for deferral:** Structural rework not required for current functionality or bug fixes.

---

## Disagreed

Items where user/implementer disagrees with the review finding.

(none)

---

## Skipped

Items not applicable or already resolved.

### 1. OpenSpec tasks claim README updates did not happen

**Source:** `doc/reviews/agents-review-docs.md:55`
**Reason:** Covered by Implement Now item 5 (README updates planned in this scope).

---

### 2. `update-vessel-name-scoping` change is included but not implemented

**Source:** `doc/reviews/agents-review-docs.md:179`
**Reason:** Explicitly deferred per branch context; not a finding for this scope.

---

### 3. Qualified vessel-name scoping spec not implemented

**Source:** `doc/reviews/agents-review-principles.md:28`
**Reason:** Explicitly deferred per branch context; not a finding for this scope.

---

## Open Questions

All resolved.

1. **OpenSpec mismatch handling** — **Decision:** Implement stricter behavior as written. Add URL validation in `vessel flag`, manifest comment preservation (targeted text edits), and `status --crew` configured output per spec.
2. **Unknown assistant suffix** — **Decision:** Warn and skip distribution. Log a warning about the unrecognized suffix and do not distribute the file.

---

## Next Steps

- [ ] Implement agreed items (see "Implement Now" section, items 1–18)
- [ ] Create backlog tasks for deferred items
