# Design: Block Directives and an Always-Rendered Host Variant

## Context

Three files matter per vessel:

| File | Owner | Tracked | Today | After |
|---|---|---|---|---|
| `apps/{vessel}/AGENTS.md` | author | yes | prose + expanded COMMON/SECURITY/FLEET, host blocks stripped out | prose + directive lines only |
| `apps/{vessel}/AGENTS.<host>.md` | fleet | no (`**/AGENTS.*.md`) | written only when a host block resolves; seeded by copying the versioned file | always written; the single render |
| `<vessel>/AGENTS.md` | fleet | n/a | symlink to the host variant if present, else to the versioned file | symlink to the render, always |

The existing host-file path already proves the split works — it copies the versioned file
and injects host blocks into the copy. This change generalises that copy step to all
blocks and makes it unconditional.

Every crew repository in use today carries expanded bodies in its versioned vessel
files, so all of them need migrating.

## Goals / Non-Goals

- Goals: end block-body duplication across vessel files; make the versioned file
  author-owned so fleet never rewrites committed content; keep one generated artifact per
  host; guarantee guardrail blocks reach every vessel.
- Non-Goals: changing block *sources* or the `blocks` config schema; changing the
  `%host%` source placeholder; auto-migrating existing files; renaming
  `AGENTS.<hostname>.md`.

## Decisions

**Directive syntax: `<!-- FLEET:BLOCK <ID> -->` on its own line.**
Chosen over an empty `START`/`END` marker pair. The pair would have reused
`injectBlock()` untouched and made the render a pure fill-in, but it costs two lines per
block in a file whose whole point is to be short and hand-edited. The directive is one
line and reads as an instruction rather than as an empty container. Cost: new parsing,
and a directive-to-pair mapping in the render.

**The render is a line-level substitution, not a re-serialisation.**
Read the versioned file, replace each directive line with the expanded block, write the
result. Everything else — prose, whitespace, legacy pairs, unknown directives — passes
through byte-for-byte. This keeps the render trivially auditable (`diff` the two files
shows only block bodies) and means fleet never needs to understand the document's
structure.

**Rendered blocks keep the `START`/`END` markers.**
The render is what an assistant actually reads, and the markers tell a reader (human or
agent) that the content is generated and where it came from. It also keeps
`stripBlock()`/`injectBlock()` usable against the render for debugging.

**A configured block the file places nowhere is appended to the render and reported.**
Explicit placement is the intent, but a vessel silently losing SECURITY because an author
forgot a line is a worse failure than an implicit append. The append happens only in the
generated file, so the author's file stays exactly as written and the report tells them
where to add the directive.

**A legacy expanded pair counts as a placement and suppresses that append.** Found during
verification against a real crew repo: without this, every not-yet-migrated file renders
each block twice — once passed through as the legacy pair, once appended — which roughly
doubled the size of every render on the first run. Treating the pair as the placement
makes the pre-migration state render exactly as it did before the change.

**Legacy pairs are reported and passed through, never rewritten.**
Fleet stops managing content inside `START`/`END` pairs in versioned files entirely. It
does not refresh, empty, strip, or reorder them. This is a deliberate reversal of the
current behaviour and the direct answer to the silent rewrite that motivated the change:
the only way a committed file changes is an author editing it. The warning names the
block and the file so migration is mechanical.

**Migration is manual, per crew repo, at the author's pace.**
No `--strip-blocks` flag, no auto-emptying. A repo mid-migration still works: directives
expand, legacy pairs pass through, and the render is correct in both cases. Duplicate
content (a directive *and* a legacy pair for the same block) is the one broken state, and
it is warned about explicitly.

## Risks / Trade-offs

- **Stale content survives in renders during migration.** A legacy pair whose body has
  drifted from its source keeps shipping the drifted text until an author replaces it with
  a directive. → The per-file, per-block warning fires on every muster run; three repos and
  45 vessel files are affected, and the edit is a delete-and-insert.
- **Duplicate placement.** A directive plus a legacy pair for the same block puts the
  block in the render twice. → Warned about specifically, separately from the plain legacy
  warning.
- **The `AGENTS.<hostname>.md` name becomes slightly misleading**, since the file is now
  produced on every host rather than only hosts with host-specific blocks. → Keeping the
  name preserves the existing `**/AGENTS.*.md` exclude rule and every reader's muscle
  memory; the render genuinely is host-specific whenever a host block exists, and
  per-host renders remain necessary for checkouts shared between machines.
- **No stub means no guardrails.** A vessel with no versioned file gets nothing at all,
  not even SECURITY. → Intended: the file is mandatory per vessel, and `--fit-out` is the
  one-command fix.

## Migration Plan

1. Ship the change. All three crew repos keep working: legacy pairs pass through.
2. Per crew repo, per vessel: replace each expanded pair with a one-line directive. The
   muster warning enumerates exactly what to replace.
3. Re-run `fleet crew muster` and confirm the render is unchanged apart from block
   ordering, and that `git status` in the crew repo shows only the intended edits.

Rollback: revert the change. Versioned files that have already been converted to
directives lose their expanded bodies, so the previous code would re-append the blocks at
end of file — degraded placement, not data loss.

## Open Questions

None.
