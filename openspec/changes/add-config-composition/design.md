# Design: Config Composition in Muster

## Context

Fleet's `muster` command distributes crew assets (agents, commands, skills,
cargo) into vessel workspaces via symlinks. For AI coding assistant
permission configs (`opencode.json`, `claude-settings.json`), the current
flow is:

1. superskills `distribute-security` reads `security/agents.json` (abstract
   policy in OpenCode permission syntax) and compiles it into
   `config/opencode.json` + `config/claude-settings.json` in each crew repo.
2. Fleet `muster` symlinks these org-level cargo files into vessels.
3. Fleet `muster` also deep-merges cross-vessel topology permissions into
   the cargo source files before symlinking.

This change moves step 1 into fleet, and adds vessel-level additive config.
After this change, the flow becomes:

1. Fleet `muster` reads `config/agents.json` from the crew repo (org-level
   baseline).
2. Fleet reads optional `apps/<vessel>/config/agents.json` (vessel addons).
3. Fleet compiles the abstract policy into per-assistant formats.
4. Fleet merges: org baseline + vessel addons + cross-vessel topology.
5. Fleet writes per-vessel `apps/<vessel>/config/opencode.json` and
   `apps/<vessel>/config/claude-settings.json`.
6. Fleet symlinks per-vessel files to vessel workspaces.

## Goals / Non-Goals

**Goals:**

- Compile `config/agents.json` (abstract OpenCode permission syntax) into
  OpenCode-native and Claude array formats during muster.
- Support optional per-vessel `config/agents.json` with additive rules.
- Generate per-vessel output files for all vessels (not just those with
  addons).
- Version generated files in git (not excluded).
- Preserve compatibility with the existing cross-vessel topology permission
  injection.
- Remove the ordering dependency on `distribute-security` for fleet-managed
  repos.

**Non-Goals:**

- Modifying superskills' `distribute-security` script.
- Handling user-wide baseline (`~/.config/opencode/opencode.json`).
- Cross-fleet vessel access.
- Cleaning up stale generated files for removed vessels.

## Decisions

### 1. Compilation logic lives in a new module

**Decision:** Create `src/lib/config-compiler.js` with functions to compile
`agents.json` format into OpenCode and Claude formats. This is a pure
translation module with no filesystem I/O.

**Rationale:** The compilation logic is well-defined and testable in
isolation. Keeping it separate from the muster orchestration makes unit
testing straightforward and allows reuse if other commands need it.

**Alternative considered:** Adding compilation to `vessel-permissions.js`.
That module already handles cross-vessel topology; mixing in the full
baseline compilation would blur its responsibility.

### 2. `config/agents.json` is the single input format

**Decision:** Fleet reads only the OpenCode permission syntax format (the
same format as superskills' `security/agents.json`). No fleet-specific
extensions to the format.

**Rationale:** Using the same format means crew repos can use the same file
that `distribute-security` currently writes, or maintain their own copy.
Fleet doesn't need to invent a new schema.

**Format reference:**
```json
{
  "read":  { "*": "allow", "*.env": "deny", ... },
  "edit":  { "*": "allow", "*.env": "deny", ... },
  "bash":  { "*": "ask",   "git status*": "allow", ... },
  "external_directory": { ... },
  "webfetch": "allow",
  "doom_loop": "ask"
}
```

### 3. Vessel addons use the same format, merged additively

**Decision:** `apps/<vessel>/config/agents.json` uses the identical format.
During compilation, vessel addons are deep-merged on top of the org
baseline before per-assistant translation. For object values, keys are
merged (vessel wins on conflict). For scalar values, vessel overrides org.

**Rationale:** One format, one merge semantic. Vessel maintainers don't need
to learn a different syntax. The merge is conceptually "org baseline + vessel
overrides", same as how vessel-level crew config overrides fleet-level.

**Example:** An infrastructure vessel that needs `curl` as `allow`:
```json
{
  "bash": {
    "curl*": "allow"
  }
}
```
This merges on top of the org baseline where `curl*` is `ask`, changing it
to `allow` for that vessel only.

### 4. Per-vessel output for all vessels

**Decision:** Every vessel gets a generated
`apps/<vessel>/config/opencode.json` and `apps/<vessel>/config/claude-settings.json`,
even if the vessel has no addons. Vessels without addons get org baseline +
cross-vessel topology.

**Rationale:** Consistent output makes the system predictable. Every
vessel's config is self-contained and inspectable. No special-case logic
for "does this vessel have addons?".

**Alternative considered:** Only generating per-vessel files for vessels with
addons; others symlink the org-level file directly. This saves disk space
but adds complexity and makes it harder to see what a vessel's effective
config is.

### 5. Generated files are versioned

**Decision:** Per-vessel `config/opencode.json` and
`config/claude-settings.json` are committed to git, not excluded.

**Rationale:** Fleet is evolving rapidly; generated output may differ between
fleet versions. Versioning the output provides reproducibility and makes
diffs visible in code review. The files are small JSON, so storage cost is
negligible.

### 6. Cargo symlinks target per-vessel files

**Decision:** Muster updates cargo symlink targets from
`config/opencode.json` (org-level) to
`apps/<vessel>/config/opencode.json` (per-vessel). The crew config's cargo
entries continue to declare `opencode` and `claude_settings`; muster
internally redirects to per-vessel paths when `config/agents.json` exists.

**Rationale:** No crew config changes needed. The redirect is transparent.
Inspecting the symlink reveals whether the vessel has a per-vessel or
org-level config.

**Fallback:** When `config/agents.json` doesn't exist in the crew repo,
muster falls back to the existing behaviour: symlink the org-level cargo
files as-is. This preserves backward compatibility.

### 7. Claude format translation follows distribute-security conventions

**Decision:** The OpenCode → Claude translation uses the same rules as
`distribute-security`:

| OpenCode | Claude |
|---|---|
| `bash: "git status*": "allow"` | `Bash(git status:*)` in allow |
| `read: "*.env": "deny"` | `Read(./**/*.env)` in deny |
| `edit: "*.env": "deny"` | `Edit(./**/*.env)`, `Write(./**/*.env)`, `MultiEdit(./**/*.env)` in deny |
| `webfetch: "allow"` | (scalar, no Claude array equivalent) |

**Rationale:** Consistency with the existing compiled output. Vessel
maintainers can compare fleet-generated files with distribute-security
output and see identical patterns.

### 8. Compilation order: baseline → addons → topology

**Decision:** The merge order is:

1. Read `config/agents.json` (org baseline, abstract format)
2. Deep-merge `apps/<vessel>/config/agents.json` on top (vessel addons)
3. Compile merged abstract config → OpenCode format
4. Compile merged abstract config → Claude format
5. Deep-merge cross-vessel topology permissions on top of each
6. Write per-vessel output files

**Rationale:** Vessel addons should be able to override org baseline rules.
Cross-vessel topology is always additive (it only adds
`external_directory` allows and `edit` denies for sibling paths). Compiling
before topology merge ensures the topology entries use the same key
structure as the compiled baseline.

## Risks / Trade-offs

**[Generated files in git]** → Repository size grows slightly with each
vessel. **Mitigation:** The files are small JSON (~5-10 KB). The benefit of
visibility and reproducibility outweighs the cost.

**[Vessel addon conflicts]** → A vessel addon could override a security
baseline rule (e.g. changing `sudo*: deny` to `sudo*: allow`).
**Mitigation:** This is by design — vessel addons are maintained by the
same crew repo owners who maintain the baseline. Code review catches
unwanted overrides. A future lint step could flag dangerous overrides.

**[distribute-security drift]** → If distribute-security continues to run
for fleet-managed repos, it may overwrite fleet-generated files.
**Mitigation:** Once fleet handles compilation, distribute-security should
stop writing to those crew repos. The migration is documented but not
enforced by fleet.

**[Backward compatibility during migration]** → Crew repos that haven't
created `config/agents.json` yet continue to work with the existing cargo
symlink path. Fleet falls back gracefully.
