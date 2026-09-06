# Proposal: Anchor Compiled Claude Permission Patterns

## Why

Fleet has been emitting home-directory deny rules that match nothing, and nobody could see it.

`toClaudePathPattern()` (`src/lib/config-compiler.js:10-28`) translates a `config/agents.json`
pattern into Claude's rule syntax. It handles `./`, `../`, a leading `/`, and `**/`, and sends
everything else through a catch-all that prefixes `./**/`. Claude's own anchors are `//absolute`,
`~/home`, `/settings-relative`, and bare — so `~/` is a form Claude supports and fleet never
emits. A crew config declaring

```json
"read": { "~/.ssh/**": "deny" }
```

compiles to `Read(./**/~/.ssh/**)`, which matches no path on any machine. The same happens to
`$HOME/...`, which is not an anchor in either syntax. Both forms are in the reference fleet's crew
config today, and both are inert in its generated `config/claude-settings.json`.

The rules survive only by accident: that config also lists a third form, `/home/*/.ssh/**`, which
does compile correctly to `Read(//home/*/.ssh/**)`. An operator who wrote only the `~/` form —
the one Claude documents and the one most people would reach for — would have no protection and
no warning.

Two smaller defects sit beside it.

**Every `edit` rule emits two rules that Claude never reads.** `compileToClaude()` fans `edit`
out into `Edit()`, `Write()`, and `MultiEdit()` triplets (`config-compiler.js:191-193`). Claude
Code checks file permissions against `Edit(path)` and `Read(path)` only; a path rule written for
`Write`, `MultiEdit`, `NotebookEdit`, or `Glob` is accepted but never consulted, and from Claude
Code v2.1.210 it warns at startup. Fleet therefore writes roughly twice the rules it needs into
every vessel and produces a startup warning in each one.

**The abstract config cannot be commented.** `config/agents.json` is JSON, so the only way to
record a convention next to the rules it governs is a key — but unrecognised top-level keys are
copied verbatim into `opencode.json`, and an unrecognised key inside `read`/`edit`/`bash` becomes
a bogus pattern. There is no reserved namespace for a note.

## What Changes

- **Emit Claude's home anchor.** A pattern beginning `~/` compiles unchanged, so
  `"~/.ssh/**": "deny"` becomes `Read(~/.ssh/**)` instead of `Read(./**/~/.ssh/**)`.
- **Normalise `$HOME/` and say so.** `$HOME/x` compiles as `~/x` rather than falling through the
  catch-all, and fleet warns once per offending pattern that `~/` is the portable form. Silently
  dropping it would remove a deny rule the operator believes is in force; silently rewriting it
  without a warning is how the original defect stayed invisible.
- **BREAKING** **Stop emitting `Write()` and `MultiEdit()` rules.** `edit` entries compile to
  `Edit()` alone. This halves the emitted rule count and removes the startup warning.
- **Reserve `_`-prefixed keys for documentation.** Keys beginning with `_` are dropped from both
  compiled outputs, at the top level and inside the permission maps, so `config/agents.json` can
  carry a `_comment` explaining its own conventions without leaking into generated config.

## Impact

- Affected specs: `fleet`
- Affected code:
  - `src/lib/config-compiler.js` — `toClaudePathPattern()`, `compileToClaude()`,
    `compileToOpencode()`, `addClaudeRules()`
  - `src/lib/object-utils.js` — key filtering beside `isSafeKey()`
  - `README.md`, `CHANGELOG.md`
- Every vessel's generated `claude-settings.json` changes on the next muster: `Write(` and
  `MultiEdit(` entries disappear, and any `~/` or `$HOME/` rule starts matching for the first
  time. A fleet that relied on a home-directory deny being inert would see it take effect —
  which is the point.
- Crew configs carrying all three redundant forms (`~/`, `$HOME/`, `/home/*/`) can drop the ones
  they no longer need, but nothing forces them to.
