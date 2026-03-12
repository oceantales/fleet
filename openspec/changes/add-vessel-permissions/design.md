# Design: Cross-Vessel Permissions in Muster

## Context

AI coding assistants (OpenCode, Claude Code, Codex, Gemini) enforce
`external_directory` permissions to control which paths outside the current
working directory the assistant can access. In a fleet of sibling
repositories, an assistant running in vessel `core` cannot read files in
vessel `dogwatch` unless `../dogwatch/**` is explicitly allowed.

Today, this is handled by a hand-written env-var pattern
(`{env:IA_ARCHITECTURE_DIR}/apps/**`) in the ia org's `config/opencode.json`.
This has several problems:

- Not portable — the env var name is org-specific and must be set on every
  developer machine.
- No read vs write distinction — the pattern grants full access.
- Not generated — the pattern is manually maintained and can drift from the
  actual vessel topology.
- Claude equivalent missing — `config/claude-settings.json` has no
  corresponding entries.

Fleet already knows the complete vessel topology from `.fleet.yml`. The
`distribute-security` script (in superskills) writes the security baseline
into `config/opencode.json` and `config/claude-settings.json`. Muster then
symlinks these cargo files into vessel workspaces.

## Goals / Non-Goals

**Goals:**

- Auto-generate `external_directory` allows for all fleet vessels so every
  vessel can read every other vessel by convention.
- Support `crew.coupled` pairs and groups to declare which vessels may also
  write to each other. Groups of N vessels are expanded to all pairs.
- Generate entries for both OpenCode (`opencode.json`) and Claude
  (`claude-settings.json`).
- Validate that vessel targets reside inside the fleet root (fleet folder
  convention).
- Preserve compatibility with the existing `distribute-security` workflow
  (muster runs after, entries are additive).

**Non-Goals:**

- Per-vessel scoped permission files. The shared cargo model means all
  vessels in a fleet get the same permission set. Per-vessel granularity
  (where `core` sees different permissions than `ci`) requires a separate
  cargo-per-vessel mechanism, deferred to a future change.
- Replacing `distribute-security`. That script continues to own the security
  baseline. Muster only adds topology-aware vessel entries on top.
- Handling cross-fleet vessel access. A vessel in the `ia` fleet cannot
  access a vessel in the `personal` fleet via this mechanism.

## Decisions

### 1. Permission injection happens in muster, not in distribute-security

**Decision:** Muster modifies the cargo source JSON files before symlinking.

**Rationale:** Muster already has a write-file precedent (block injection
into AGENTS.md). It has the full vessel topology in memory. Moving this to
`distribute-security` would require superskills to parse fleet manifests,
creating a tight coupling between repos.

**Alternative considered:** A separate `fleet crew permissions` command. This
would add another step to the workflow. Since permission injection is a
natural part of muster's "prepare the vessel workspace" responsibility, it
fits better as an integrated step.

### 2. Relative paths derived from vessel targets

**Decision:** For each pair of vessels, compute
`path.relative(vesselA.target, vesselB.target)` and use that as the
`external_directory` pattern (e.g. `../core/**`).

**Rationale:** Relative paths are portable across machines and don't require
env vars. The fleet folder convention ensures all vessels share a consistent
directory structure, so relative paths resolve correctly from any vessel.

**Alternative considered:** Using vessel names as symbolic references
resolved at assistant runtime. No current assistant supports this; relative
paths work today with no assistant changes.

### 3. Read: convention (external_directory allow). Write: coupled (edit deny for non-coupled)

**Decision:**
- All vessels get `external_directory: {"../<name>/**": "allow"}` for every
  other vessel.
- Non-coupled vessels also get `edit: {"../<name>/**": "deny"}`, making them
  read-only.
- Coupled vessels have no edit deny; the existing `edit: *: allow` baseline
  covers writes.

**Rationale:** The security baseline sets `edit: *: allow` (you can edit any
file in an accessible directory). To make a sibling read-only, we need an
explicit `edit: deny` for its path. More specific patterns override broader
ones in both OpenCode and Claude's permission models.

**Alternative considered:** Only using `external_directory` without edit
denies (all siblings writable). This is simpler but doesn't honour the
read vs write distinction the user expects.

### 4. Deep-merge into shared cargo source files

**Decision:** Muster reads the existing `config/opencode.json` and
`config/claude-settings.json`, deep-merges the computed entries, and writes
them back before creating cargo symlinks.

**Rationale:** This follows the same merge semantics as `distribute-security`.
The cargo is a single file shared by all vessels. Security-baseline entries
are already present from `distribute-security`; vessel entries are new keys
that don't conflict.

**Ordering contract:** `distribute-security` (via `bin/distribute` in
superskills) MUST run before `fleet crew muster`. This is the existing
documented workflow.

### 5. Claude format translation

**Decision:** For Claude's `claude-settings.json`:
- Read access: emit `Read(../<name>/**)` into the `allow` array.
- Write access (coupled): emit `Edit(../<name>/**)`,
  `Write(../<name>/**)`, `MultiEdit(../<name>/**)` into the `allow` array.
- Read-only: emit `Edit(../<name>/**)`, `Write(../<name>/**)`,
  `MultiEdit(../<name>/**)` into the `deny` array.

**Rationale:** Claude uses explicit allow/deny arrays with tool-prefixed
glob patterns. The translation follows the same conventions used by
`distribute-security`.

### 6. Fleet folder convention: warn, don't fail

**Decision:** Muster warns if a vessel target resolves outside the fleet root
but does not fail. Outlier vessels are skipped for permission injection (they
get no `external_directory` entries and no other vessel gets entries pointing
to them).

**Rationale:** Failing would block muster entirely. Warning + skip is
consistent with how muster handles other non-critical issues (missing cargo
sources, broken symlinks).

### 7. Idempotency via marker keys

**Decision:** Vessel-generated permission entries use a consistent key format
(`../<name>/**`) that is deterministic from the manifest. Running muster
twice produces the same keys with the same values — no drift.

Previously-generated entries for vessels that have been removed from the
manifest will remain in the JSON file (deep-merge never removes keys). A
`--clean` flag or manual removal is acceptable for now.

## Risks / Trade-offs

**[Shared cargo = org-wide permissions]** → All vessels in a fleet get the
same permission set. A coupled vessel (e.g. `core`) is writable from ALL
vessels, not just its declared partner. **Mitigation:** Coupling is a
deliberate opt-in; the number of coupled vessels is typically small. Prose
rules in AGENTS.md can further restrict behaviour.

**[Ordering dependency on distribute-security]** → If muster runs before
`distribute-security`, the security baseline may be overwritten by a
subsequent `distribute` run. **Mitigation:** Document the ordering contract.
Consider adding a timestamp or marker to detect stale baselines in a future
change.

**[Stale entries on vessel removal]** → Removing a vessel from the manifest
does not remove its permission entries from the cargo JSON. **Mitigation:**
Entries are harmless (they point to non-existent directories). A future
`--clean` mode could remove entries for vessels not in the current manifest.

**[Outlier vessels get no permissions]** → Vessels with targets outside the
fleet root are skipped entirely. They can't read siblings and siblings can't
read them. **Mitigation:** The fleet folder convention is enforced by
warning. Operators are expected to migrate outlier targets to symlinks inside
the fleet tree.
