# Tasks: Anchor Compiled Claude Permission Patterns

## 1. Key filtering

**File:** `src/lib/object-utils.js`

- [x] 1.1 Add `isDocumentationKey(key)` returning true for a string key beginning with `_`.
      Keep it separate from `isSafeKey()` — prototype-pollution defence and an authoring
      convention are different concerns and must not share a predicate.

## 2. Pattern translation

**File:** `src/lib/config-compiler.js`

- [x] 2.1 `toClaudePathPattern()` — return a `~/`-prefixed pattern unchanged, before the
      bare-name catch-all.
- [x] 2.2 `toClaudePathPattern()` — translate a `$HOME/`-prefixed pattern to its `~/` equivalent.
      The function is currently pure and returns a string or `null`; report the warning without
      making every caller handle a second return value (a collected-warnings parameter or a
      caller-side check both work — pick one and keep the function testable).
- [x] 2.3 Warn once per `$HOME/` pattern that `~/` is the portable form, naming the pattern.
- [x] 2.4 Confirm the remaining branches are untouched: `./`, `../`, `/` → `//`, `**/`, and the
      bare-name catch-all.

## 3. Rule emission

**File:** `src/lib/config-compiler.js`

- [x] 3.1 `compileToClaude()` — drop the `Write` and `MultiEdit` calls at lines 191-193; keep
      `addClaudeRules(translated, 'Edit', agentsJson.edit)`.
- [x] 3.1a **Two further emitters, found only by inspecting the real fleet's output.** The
      compiler is not the sole source of Claude rules: `src/lib/vessel-permissions.js` emits the
      same triplets for cross-vessel topology, and `src/commands/muster.js` does so in four
      places for crew writable paths and crew denials. Fixing only the compiler left 994
      `Write(`/`MultiEdit(` rules across the reference fleet's generated files. `muster.js` now
      uses a single documented `CLAUDE_EDIT_CAPABILITIES` constant, and
      `filterTopologyWithExplicitAllows()` matches `Edit(…)` alone.
- [x] 3.2 `addClaudeRules()` — skip pattern keys for which `isDocumentationKey()` is true.
- [x] 3.3 The `bash` loop in `compileToClaude()` — skip documentation keys the same way.
- [x] 3.4 `compileToOpencode()` — skip documentation keys at the top level, and inside each
      permission map's cloned value so `_note` cannot survive under `permission.read`.

## 4. Tests

**File:** `test/config-compiler.test.js` (or the existing compiler test file)

- [x] 4.1 `~/x` compiles to `Read(~/x)`, not `Read(./**/~/x)`.
- [x] 4.2 `$HOME/x` compiles to `Read(~/x)` and produces a warning naming the pattern.
- [x] 4.3 `/x` still compiles to `//x`; `**/x`, `./x`, `../x`, and a bare name are unchanged.
- [x] 4.4 An `edit` entry yields `Edit(...)` and neither `Write(` nor `MultiEdit(`.
- [x] 4.4a Topology and writable-path rules likewise: existing assertions in
      `test/vessel-permissions.test.js` and `test/muster.test.js` updated from the triplet
      contract to `Edit`-only, with explicit "no `Write(`/`MultiEdit(`" checks.
- [x] 4.5 A top-level `_comment` appears in neither compiled output.
- [x] 4.6 A `_note` key inside `read` emits no Claude rule and no OpenCode `permission.read` key.
- [x] 4.7 OpenCode still receives `~/x` and `$HOME/x` verbatim as permission keys.

## 5. Documentation

- [x] 5.1 `README.md` — document the anchor forms accepted in `config/agents.json` and how each
      compiles, plus the `_`-prefixed documentation convention.
- [x] 5.2 `CHANGELOG.md` — breaking entry. State plainly that `~/` and `$HOME/` denies were
      previously inert and begin matching after this change, and that `Write(`/`MultiEdit(`
      entries disappear from generated Claude settings.

## 6. Verification

- [x] 6.1 `npm test`.
- [x] 6.2 `openspec validate update-permission-anchorage --strict`.
- [x] 6.3 Against the reference fleet at `~/bh`: `fleet muster --dry-run`, then a real run.
      Confirm the regenerated `config/claude-settings.json` contains `Read(~/.ssh/**)` and no
      `Write(` or `MultiEdit(` entries.
      *Verified:* the file now carries `Read(~/.aws/**)`, `Read(~/.config/**)`,
      `Read(~/.gnupg/**)`, `Read(~/.netrc)` and `Read(~/.ssh/**)`; zero `Write(`/`MultiEdit(`
      rules remain, and zero `./**/~/` rules. The run reported 5 `$HOME` warnings — one per
      distinct pattern, down from 50 before the warning was deduplicated across vessels.
- [ ] 6.4 Start a fresh Claude Code session in a vessel; confirm no "is not matched by file
      permission checks" startup warnings. *Not run:* needs a new session, which cannot be
      started from inside this one.
- [ ] 6.5 Confirm enforcement directly: a read under `~/.ssh/` is refused by rule rather than by
      the working-directory boundary. *Not run:* same reason as 6.4 — the rules take effect in
      the next session that loads the regenerated settings.
