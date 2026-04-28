# Tasks: LSP Configuration Passthrough

## 1. Extend top-level passthrough in compileToOpencode

- [ ] 1.1 Add `lsp` to `OPENCODE_TOPLEVEL_KEYS` in `src/lib/config-compiler.js`.
- [ ] 1.2 Update the JSDoc comment on `compileToOpencode` to list `lsp` as a
  recognised top-level key and mention OpenCode-only semantics.

## 2. Tests

- [ ] 2.1 `compileToOpencode` places `lsp` block at the root of the output,
  not under `permission`.
- [ ] 2.2 `compileToOpencode` does not duplicate `lsp` under `permission`.
- [ ] 2.3 `compileToOpencode` with no `lsp` key produces no `lsp` at root.
- [ ] 2.4 `compileToClaude` ignores `lsp` (already passing — confirm no
  regression).

## 3. Reference documentation

- [ ] 3.1 Update `references/crew.md` in the fleet skill to document `lsp`
  as a supported `agents.json` top-level key for OpenCode.
