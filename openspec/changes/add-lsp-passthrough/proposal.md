# Proposal: LSP Configuration Passthrough in agents.json

## Why

AI coding assistants like OpenCode support Language Server Protocol (LSP)
integrations via a top-level `lsp` block in `opencode.json`. Fleet's muster
command currently compiles `config/agents.json` into `opencode.json` but
treats any key not in its known top-level passthrough set (`agent`, `model`)
as a permission entry — placing it under `permission.*` where OpenCode ignores
it.

Crew maintainers adding an `lsp` block to `config/agents.json` see it silently
dropped into `permission.lsp` after the next muster, losing LSP tool
availability. The workaround of patching `opencode.json` files directly is
fragile: the next muster overwrites those patches.

## What Changes

- **`lsp` is added to the OpenCode top-level passthrough set.** During
  `compileToOpencode()`, the `lsp` key is treated as an OpenCode-native
  top-level key and placed at the root of the generated `opencode.json`,
  alongside `$schema`, `agent`, and `model` — not nested under `permission`.

- **`lsp` is ignored by `compileToClaude()`.** The Claude compiler has no
  concept of LSP and already skips unknown keys. No change needed there.

- **Vessel-level addons work as before.** `apps/<vessel>/config/agents.json`
  can include an `lsp` block; it deep-merges on top of the org baseline via
  `mergeAgentsJson()` before compilation, so per-vessel LSP overrides are
  supported.

## Capabilities

### New Capabilities

- `lsp-config-passthrough`: Keys declared as OpenCode top-level in
  `agents.json` (currently `agent`, `model`, `lsp`) are written to the root
  of generated `opencode.json` files, not nested under `permission`.

### Modified Capabilities

- `config-compilation`: `compileToOpencode()` gains `lsp` in its
  `OPENCODE_TOPLEVEL_KEYS` set.

## Impact

- **`src/lib/config-compiler.js`** — Add `lsp` to `OPENCODE_TOPLEVEL_KEYS`.
- **`test/config-compiler.test.js`** — Add tests verifying `lsp` appears at
  the top level of compiled OpenCode output and not under `permission`.
- **Crew repos** — No migration required. Adding `lsp` to `config/agents.json`
  will now produce correct output on the next muster. Manually patched
  `opencode.json` files will be correctly regenerated.
- **Existing tests** — Unaffected; `lsp` is a new passthrough key.
