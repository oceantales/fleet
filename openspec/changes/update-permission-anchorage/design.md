# Design: Permission Anchorage

## Context

`toClaudePathPattern()` is a five-branch function with a catch-all, and the catch-all is where the
defect lives:

| Input | Today | Correct |
|---|---|---|
| `./x`, `../x` | unchanged | unchanged |
| `/tmp/**` | `//tmp/**` | unchanged — already right |
| `**/x` | `./**/x` | unchanged |
| `~/.ssh/**` | `./**/~/.ssh/**` | `~/.ssh/**` |
| `$HOME/.ssh/**` | `./**/$HOME/.ssh/**` | `~/.ssh/**` + warning |
| `.env` | `./**/.env` | unchanged — bare names match at any depth |

Only the two home forms are wrong. The catch-all is right for bare filenames, which is what it was
written for; `~/` and `$HOME/` simply fall into it because no branch claims them.

The failure mode is what makes this worth a proposal rather than a quiet fix: a deny rule that
matches nothing looks exactly like a deny rule that matches everything it should. Nothing in
`git status`, in the generated file, or at Claude Code startup distinguishes them.

## Goals / Non-Goals

- Goals: every documented Claude anchor reachable from `config/agents.json`; no silently inert
  rule; a compiled output free of rules Claude never reads; a place to record conventions inside
  the JSON.
- Non-Goals: changing OpenCode's output shape (it takes patterns verbatim and that is correct);
  validating that patterns match real paths; a general pattern linter; per-assistant rule scoping
  (`backlog/tasks/task-24`).

## Decisions

**`$HOME/` is normalised, not dropped, and warns.**
Three options were considered. *Drop it* removes a deny the operator believes is in force —
turning a broken rule into an absent one, which is worse. *Rewrite silently* repeats the mistake
that caused this proposal: the operator never learns their config is non-portable. *Rewrite and
warn* keeps the rule working while naming the portable form. The warning fires once per pattern
during compilation, alongside fleet's other muster diagnostics.

Note the asymmetry this creates: Claude receives `~/x` while OpenCode still receives `$HOME/x`
verbatim, since `compileToOpencode()` does no translation by design. That is acceptable — the
warning tells the operator to fix the source, which fixes both.

**`Write()` and `MultiEdit()` go away rather than staying as harmless noise.**
They are not harmless: from Claude Code v2.1.210 each unmatched rule produces a startup warning,
and a reader of the generated file reasonably assumes a rule that is written is a rule that is
enforced. The trade-off is Claude Code versions before v2.1.210, where a `Write()` rule may have
been consulted. Claude's documentation states `Edit` rules apply to all built-in tools that edit
files, so `Edit()` alone is the correct expression of the intent on current versions, and this
change accepts the older behaviour as out of support.

**`_` is a reserved prefix, filtered at both levels.**
Filtering only top-level keys would leave `"_note"` inside a `read` map compiling to
`Read(./**/_note)`. Filtering only inside the maps would leave a top-level `_comment` copied into
`opencode.json`. Both levels are filtered, which makes `_` mean "documentation, never output"
everywhere in the file. The check belongs next to `isSafeKey()` in `object-utils.js`, which
already exists to reject keys that must never reach output, but stays a separate predicate: the
prototype-pollution guard and an authoring convention are different concerns and should not share
a name.

**Anchoring is a compile-time concern only.**
No migration of existing crew configs is attempted. A config carrying all three home forms keeps
working — one of them was already correct — and simply gains a working `~/` rule. Removing the
redundant forms is an operator decision, not something fleet should rewrite in someone else's
repository.

## Risks / Trade-offs

- **A previously inert deny starts biting.** A fleet that unknowingly depended on `~/...` doing
  nothing — say, an agent that reads a file under `~/.config` as part of a workflow — would see
  that access denied after the next muster. This is the change working as intended, but it can
  present as a sudden failure. The changelog entry must say so plainly.
- **Dropping `Write()` weakens nothing on supported versions, and something on unsupported ones.**
  Accepted above.
- **`_` becomes unusable as a real config key.** No current key starts with `_`, and OpenCode's
  schema has none, so the namespace is free.

## Migration

1. Next muster regenerates every vessel's `claude-settings.json`: `Write(`/`MultiEdit(` entries
   disappear, `~/` and `$HOME/` rules begin matching.
2. Operators with all three home forms may drop `$HOME/` (now warned about) and `/home/*/` if
   they only care about the current user. Optional.
3. Startup warnings about rules "not matched by file permission checks" should stop.
