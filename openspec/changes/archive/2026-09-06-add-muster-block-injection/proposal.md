# Proposal: Muster Block Injection into Vessel AGENTS.md Files

> **Superseded — archived without being carried further.**
> This proposal had muster write block bodies directly into the versioned
> `apps/<vessel>/AGENTS.md`. `add-agents-md-block-directives` replaced that
> approach: the versioned file became author-owned and carries one-line
> `<!-- FLEET:BLOCK ID -->` directives, and muster renders
> `apps/<vessel>/AGENTS.<hostname>.md` on every run instead of ever writing the
> source. The problem stated below is real and was solved; only the mechanism
> here is obsolete. See `openspec/changes/add-agents-md-block-directives/` and
> `backlog/tasks/task-27`.

## Summary

Extend `fleet crew muster` to inject and refresh independently-marked content
blocks (starting with a security block) into per-vessel `AGENTS.md` files
inside the org agents hub, closing the gap where security guardrails and
organizational context were never automatically propagated to app-specific
agent instruction files.

## Background

Fleet currently distributes crew files by symlinking whole files into vessel
workspaces. The `agents_md` crew config causes the org-level `AGENTS.md` to be
symlinked as `<vessel>/AGENTS.md`, giving every vessel identical org-wide
context.

A separate per-vessel `apps/<vessel>/AGENTS.md` file exists inside the crew
repo and is symlinked to the vessel root by org-specific scripts (e.g. ia's
`bin/symlink-agents`). These files carry vessel-specific context (tech stack,
architecture notes, workflow conventions) alongside a security rules block —
but that security block was copy-pasted manually when files were originally
created and has no automatic update mechanism. Any change to the upstream
security baseline in superskills does not propagate to these files.

The `distribute-security` script in superskills already handles marker-based
block injection into org-level `AGENTS.md` files but does not reach the
per-vessel files inside the crew repo.

The org-specific `bin/symlink-agents` scripts (one per org) are also targeted
for deprecation in favour of fleet as the single generic delivery mechanism.

## Problem

- Security guardrails in per-vessel `AGENTS.md` files go stale silently when
  the org's `security/AGENTS.md` is updated.
- There is no generic mechanism to keep any shared block (security, org
  context) in sync across all vessel files without manual edits.
- The `bin/symlink-agents` pattern requires each org to maintain its own
  distribution script, duplicating logic that belongs in fleet.

## Goals

1. Introduce a `blocks` field in the fleet crew config that lists source files
   whose content should be injected into vessel `AGENTS.md` files as marked
   blocks.
2. During `fleet crew muster`, for each vessel, inject/refresh all configured
   blocks into `apps/<vessel>/AGENTS.md` inside the crew repo (not into the
   vessel root directly).
3. Use HTML comment markers (`<!-- <BLOCK_ID>:START -->` /
   `<!-- <BLOCK_ID>:END -->`) to identify and replace blocks idempotently.
4. If a vessel has no `apps/<vessel>/AGENTS.md` yet, create a stub file
   containing only the injected blocks, ready to be committed and extended with
   vessel-specific content.
5. If a vessel already has `apps/<vessel>/AGENTS.md` as a real file, inject
   blocks without touching any content outside the markers.
6. Keep the existing `agents_md` symlink behaviour unchanged — the org-level
   `AGENTS.md` continues to be symlinked to vessel roots as before.
7. Add a `blocks` path validation: warn (do not fail) if a configured block
   source file does not exist.
8. In `superskills/bin/distribute-security`: after compiling per-org configs,
   diff the org's `security/AGENTS.md` against the superskills baseline and
   emit a warning if they differ.

## Non-Goals

- Injecting blocks into the vessel root `AGENTS.md` directly (injection targets
  the crew repo's `apps/<vessel>/AGENTS.md` only; delivery to vessel roots
  remains via the existing symlink mechanism).
- Automatically syncing org `security/AGENTS.md` back to the superskills
  baseline — sync remains a manual / agent-assisted task.
- Supporting block injection for file types other than `AGENTS.md`.
- Removing or migrating `bin/symlink-agents` in existing orgs — deprecation
  is a separate migration effort per org.
- Injecting the `ORG_CONTEXT` block — deferred to a follow-up change once the
  `org-context/AGENTS.md` convention is established in org hubs.

## Design

### Crew config extension

```yaml
crew:
  blocks:
    - id: SECURITY
      source: security/AGENTS.md   # relative to manifest dir
```

Multiple blocks are supported; each has an `id` (used as the marker prefix)
and a `source` path. The `id` must be a safe identifier
(`[A-Z][A-Z0-9_]*`).

### Marker format

```
<!-- SECURITY:START -->
...injected content...
<!-- SECURITY:END -->
```

Markers are preserved verbatim in the file. Content between them is replaced
on every muster run.

### Stub file created for new vessels

When no `apps/<vessel>/AGENTS.md` exists in the crew repo:

```markdown
# Agent Instructions for `<vessel>`

<!-- Add vessel-specific instructions here. -->

<!-- SECURITY:START -->
...security block content...
<!-- SECURITY:END -->
```

### Injection behaviour for existing files

- If both markers are present: replace the content between them.
- If only one marker is present: warn and skip that block for this file
  (do not corrupt the file).
- If neither marker is present: append the block at the end of the file.

### Muster summary

Injection results are reported alongside symlink results in the muster
summary output (e.g. `blocks_injected=3 blocks_skipped=1`).

### distribute-security drift warning

After writing the per-org `config/opencode.json` and `config/claude-settings.json`,
`distribute-security` checks whether `<org>/security/AGENTS.md` exists and, if
so, diffs it against `superskills/security/AGENTS.md`. If they differ, it prints:

```
[distribute-security] warn: <org>/security/AGENTS.md differs from superskills baseline.
  Review and sync manually, or update the baseline.
```

## Acceptance Criteria

- `fleet crew muster` injects each configured block into
  `apps/<vessel>/AGENTS.md` files inside the crew repo.
- Injection is idempotent: running muster twice produces no diff.
- Content outside markers is never modified.
- A vessel file with no existing markers gets the block appended.
- A vessel file with mismatched markers (one missing) gets a warning; the
  file is not modified for that block.
- A new vessel with no `apps/<vessel>/AGENTS.md` gets a stub file created
  with the block injected.
- A missing block source file emits a warning; muster continues for other
  vessels and blocks.
- The `blocks` crew config field is optional; omitting it preserves existing
  muster behaviour exactly.
- Muster summary output includes `blocks_injected` and `blocks_skipped` counts.
- `--dry-run` shows planned block injections without modifying files.
- `distribute-security` emits a warning when the org's `security/AGENTS.md`
  differs from the superskills baseline; it does not fail.
- All existing muster acceptance criteria continue to pass.

## Rollout & Monitoring

- Purely additive: `blocks` is an optional crew config field; existing fleet
  configs need no changes.
- Org adoption: add `security/AGENTS.md` to the crew repo and add `blocks`
  entry to `.fleet.yml`. Run `fleet crew muster` to propagate.
- ia org: after adoption, `apps/*/AGENTS.md` security blocks will be kept in
  sync automatically; the `distribute-security` drift warning will surface any
  deviation in the org's security file from the superskills baseline.

## References

- `doc/security-and-context-distribution.md` in superskills — architecture
  overview of the full security + context distribution pipeline.
- `superskills/security/agents.json` and `superskills/security/AGENTS.md` —
  baseline sources.
- `superskills/bin/distribute-security` — existing compiler; drift warning
  to be added here.
- `fleet/src/commands/muster.js` and `fleet/src/lib/crew.js` — implementation
  targets.
- `fleet/src/lib/config.js` — crew config parser; `blocks` field to be added.
