# Crew Provisioning Guide

Fleet treats coding assistant assets as shared crew cargo. The crew lives in a dedicated agents vessel, then `muster` distributes relative symlinks into each vessel workspace.

## Crew Model and Merge Rules

- Fleet-level `crew:` applies to every vessel defined in the same manifest.
- Included manifests can define their own `crew:`; vessels in that sub-fleet use the included crew instead of the root crew.
- Vessel-level `crew:` entries merge with fleet-level crew; vessel values take precedence.

Merge behavior by key:

- `assistants`: vessel assistants must be a subset of the fleet assistants. If omitted, the fleet assistants apply.
- `agents`, `commands`: vessel paths are listed first, then fleet paths (deduplicated).
- `skills`: merged by directory name; vessel skills override same-named fleet skills.
- `cargo`: merged by name; vessel cargo overrides fleet cargo with the same key.
- `logbooks`: union of fleet and vessel lists (deduplicated).
- `agents_md`, `claude_md`: vessel values override fleet values. The fleet-level value must carry the `{vessel}` placeholder (see below); a vessel-level value must not.
- `writable_paths`: vessel paths are listed first, then fleet paths (deduplicated).
- `excludes`: union of fleet and vessel lists (deduplicated).
- `stowage`: vessel value overrides the fleet value; `gitignore` when neither is set.

## The Per-Vessel Instruction File

Every vessel has its own mandatory `AGENTS.md` inside the crew vessel at `apps/<vessel>/AGENTS.md`. There is no shared org-level file distributed to several vessels. The crew vessel is a target like any other and gets `apps/<crew-vessel>/AGENTS.md` too.

Because the fleet-level `crew:` block is vessel-agnostic, declare the file once with the `{vessel}` placeholder rather than repeating it per vessel:

```yaml
crew:
  agents:    agents/agents/
  commands:  agents/commands/
  skills:    agents/skills/
  plugins:   agents/plugins/
  agents_md: agents/apps/{vessel}/AGENTS.md
```

`{vessel}` must be a complete path segment; `AGENTS-{vessel}.md` is rejected. A fleet-level `agents_md` without the placeholder names one shared file, has no target, and is reported as obsolete and ignored.

This is also the default when `agents_md` is omitted entirely, as long as the crew root is derivable and contains an `apps/` directory.

## Blocks: Directives and the Rendered Host Variant

Shared blocks (organizational context, security guardrails, fleet topology) are not stored in the versioned instruction file. Three files are involved per vessel:

| File | Owner | Tracked | Contents |
|---|---|---|---|
| `apps/<vessel>/AGENTS.md` | author | yes | vessel prose plus one-line block directives |
| `apps/<vessel>/AGENTS.<hostname>.md` | fleet | no | the render: the file above with directives expanded |
| `<vessel>/AGENTS.md` | fleet | n/a | relative symlink to the render |

Mark where a block belongs with a directive on its own line:

```markdown
# Agent Instructions for `strategie`

Vessel-specific notes here.

<!-- FLEET:BLOCK COMMON -->
<!-- FLEET:BLOCK SECURITY -->
<!-- FLEET:BLOCK HOSTS -->
```

On every `fleet crew muster`:

- The render is written whenever the versioned file exists — host block or not. It is the verbatim file with each directive replaced by `<!-- ID:START -->` / body / `<!-- ID:END -->`. Prose and whitespace are reproduced byte-for-byte.
- The render is hidden by `**/AGENTS.*.md` in the crew vessel's stowage region (see below) and is always the symlink target.
- **Muster never writes the versioned file.** A directive naming an unconfigured block is reported and left in place. A configured block that the file places nowhere is appended to the render and reported, so a forgotten directive cannot silently drop a guardrail.
- A missing versioned file is reported; nothing is rendered and no symlink is created. `fleet crew muster --fit-out` creates it as a directive-only stub.

### Block source placeholders

Block `source` paths can use Fleet context placeholders. `{vessel}` remains for per-vessel instruction paths; block sources support `{host}` and `{ensign}`. `{ensign}` resolves only from the top-level `ensign` declared in the manifest that defines that crew, so it never guesses from a directory or remote. If no ensign is declared, a `{ensign}` source remains unresolved and muster reports the missing source.

```yaml
ensign: bh
crew:
  blocks:
    - id: FLEET_IDENTITY
      source: config/blocks/{ensign}.md
```

`%host%` remains accepted in block sources for compatibility, but new manifests must use `{host}`.

### Migrating from expanded blocks

Fleet used to inject block bodies directly into `apps/<vessel>/AGENTS.md`. An expanded `<!-- ID:START -->…<!-- ID:END -->` pair left over from that is reported on each run and otherwise left completely alone — never refreshed, emptied, stripped, or reordered. It counts as that block's placement, so nothing is appended alongside it and the render carries it verbatim, stale body included.

Migrate a file by replacing each expanded pair with its one-line directive. Repos can be migrated one vessel at a time; a partly migrated file renders correctly. The one state to avoid is a directive *and* a legacy pair for the same block, which renders it twice and is reported as a duplicate.

## Stowage: the Fleet-Owned Ignore Region

Everything muster distributes is generated and has to be ignored. Fleet maintains those rules as one contiguous region:

```gitignore
# FLEET:STOWAGE:START — managed by fleet crew muster; do not edit
/AGENTS.md
/CLAUDE.md
/opencode.json
/.claude/settings.local.json
/.claude/agents/*
/.claude/commands/*
/.claude/skills/*
!/.claude/skills/deploy-runbook/
/.opencode/agents/*
/.opencode/commands/*
/.opencode/skills/*
tmp/*.log
# FLEET:STOWAGE:END
```

### How the region is maintained

- **Regenerated in full, every run.** Nothing is appended, so a rule fleet no longer needs disappears on its own when a vessel is renamed, an assistant dropped, or a cargo entry retargeted. Content outside the markers is never modified.
- **Anchored and escaped.** A path fleet wrote becomes `/AGENTS.md`, not `AGENTS.md` — a slash-free pattern would match that basename at *any* depth and hide `apps/<vessel>/AGENTS.md` too. Gitignore metacharacters in a derived path are escaped. Patterns from `crew.excludes` are written verbatim: those are patterns by intent.
- **One rule per collection, not per asset.** `agents/`, `commands/`, `skills/` and `plugins/` under an assistant directory are wholly fleet-owned, so each becomes a single rule. A real fleet distributes hundreds of files; enumerating them in a committed file would impose exactly the bookkeeping fleet exists to remove. The assistant directory itself is never ignored — `.claude/settings.json` and cargo targets beside it are legitimately committed.
- **Deterministic.** Sorted, host-independent, and derived only from the manifest plus the files git tracks, so every machine mustering the same fleet renders identical bytes. Nothing host-derived may enter it; note that `**/AGENTS.*.md` is host-agnostic even though the file it hides is not.
- **Unpaired markers are refused, not repaired.** A hand-edited file carrying one marker without its pair is reported and left exactly as written.
- **Non-git vessels are skipped**, as they always have been.

### Where the region is written

`crew.stowage` names the destination:

| Value | Destination | When to use it |
|---|---|---|
| `gitignore` (default) | `<vessel>/.gitignore` | The rules are visible, diffable, cloned, and reviewable. |
| `exclude` | `<vessel>/.git/info/exclude` | Keep fleet's rules out of a tree shared with people who do not use fleet. |
| `none` | nowhere | Manage every ignore rule yourself. |

`fleet crew muster --no-stow` forces `exclude` for a single run. When the effective mode stops targeting a file that carries a region, fleet removes the region from it — the surrounding content stays.

On the first run in `gitignore` mode, fleet also prunes the unmarked `.git/info/exclude` lines an older version appended for paths it emits now. The match is byte-exact against both the anchored and the legacy unanchored form; everything else, including anything a human added, is left alone. Precedence alone would not be enough: the legacy unanchored lines keep hiding files no matter what `.gitignore` says, and no negation can rescue a file under an excluded directory.

### Native assets beside mustered ones

The conventional shape is one crew vessel carrying the crew and cargo for the whole fleet. A vessel that keeps its own skill or agent beside the mustered ones is *supported* — fleet permits it rather than restricting you — but it is not the convention, and it takes one deliberate step:

1. Subtree rules glob directory *contents* (`/.claude/skills/*`), never the directory, because git cannot re-include a file whose parent directory is excluded. That leaves negation available.
2. Fleet emits a negation for every entry inside a stowed collection that it did not create **and that git already tracks**. Negations come from `git ls-files`, never from a directory scan: an untracked local file must not change the bytes another machine renders.
3. So a brand-new native asset is hidden until you run `git add -f <path>` once. After that it is tracked, the negation appears, and it stays visible.

Muster warns about exactly this case:

```
[warn] api: .claude/skills/deploy-runbook is hidden by fleet's stowage region and not tracked.
       Crew assets conventionally live in the crew vessel. To keep it here: git add -f .claude/skills/deploy-runbook
```

Coarse rules are what keep the region small enough to commit; this report is what keeps them safe. A file silently missing from `git status` was the original failure — the warning makes it loud.

## Routing Rules for Agents

Agent files in `crew.agents` follow suffix routing:

- `name.md` is universal and ships to every configured assistant.
- `name.<assistant>.md` ships only to the matching assistant; the suffix is stripped during distribution.
- Unknown suffixes (for example `name.custom.md`) are skipped with a warning.

Supported assistants:

- `claude`
- `opencode`
- `codex`
- `gemini`
- `hermes` — fleet skills are symlinked into `$HERMES_HOME/skills/` (global); no per-vessel `.hermes/skills/` directory is created

## Constraints and Path Resolution

- Assistant and cargo identifiers must match `^[A-Za-z0-9._-]+$` and cannot include path separators or `..`.
- Relative crew paths resolve against the manifest that defines them. Absolute paths and `~` are allowed.
- Missing crew source paths emit warnings but do not block config load; muster skips missing direct sources for `agents_md`, `claude_md`, and `cargo`. Use `fleet crew muster --fit-out` to create missing per-vessel crew stubs before symlinking; today this fits out `apps/<vessel>/AGENTS.md` as a directive-only stub.
- The crew repository root is derived from the configured crew source paths — the `agents`, `commands`, or `skills` directory conventions, or a `config/` cargo source. It is never derived from `agents_md`, which is templated at fleet level and points two segments below the root at vessel level.

## Cross-Vessel Permissions

When `crew.coupled` is defined, `fleet crew muster` automatically injects cross-vessel permission entries into the OpenCode and Claude cargo config files (e.g. `opencode.json` and `claude-settings.json`). This enables AI assistants in one vessel to read and, for coupled pairs, write files in sibling vessel directories.

**Two operating modes:**

- **Config composition (recommended):** Place a `config/agents.json` baseline in the crew repo root. Fleet compiles it into per-vessel `opencode.json` and `claude-settings.json` files under `apps/<vessel>/config/`, merges vessel-level addons from `apps/<vessel>/config/agents.json`, and injects cross-vessel topology permissions — all in one `fleet crew muster` run. Enabled whenever the crew repo root is derivable and holds a readable `config/agents.json`.
- **Legacy injection (fallback):** If `config/agents.json` is absent or invalid, fleet falls back to reading the existing cargo files pointed to by `crew.cargo.opencode` and `crew.cargo.claude_settings`, then deep-merging topology permission entries into them directly. This is the pre-composition behavior and is preserved for backward compatibility.

### Permission Baseline Format

The `config/agents.json` file uses an abstract permission format compiled by fleet into assistant-specific configs. Supported top-level keys:

| Key | Description | Accepted levels |
|-----|-------------|-----------------|
| `read` | File read patterns (path globs) | `allow`, `deny`, `ask` |
| `edit` | File edit/write patterns (compiled to `Edit`/`Write`/`MultiEdit` in Claude) | `allow`, `deny`, `ask` |
| `bash` | Bash command prefix patterns (trailing `*` only) | `allow`, `deny`, `ask` |
| `external_directory` | External directory access patterns | `allow`, `deny` |

Example org-level baseline (`config/agents.json`):

```json
{
  "read": {
    "*": "allow",
    "*.env": "deny"
  },
  "edit": {
    "*": "allow",
    "*.env": "deny"
  },
  "bash": {
    "git status*": "allow",
    "git commit*": "allow",
    "npm test*": "allow",
    "curl*": "ask"
  },
  "webfetch": "allow"
}
```

Example vessel addon (`apps/<vessel>/config/agents.json`):

```json
{
  "bash": {
    "curl*": "allow"
  }
}
```

The vessel addon is deep-merged on top of the org baseline (addon values win on conflicts). Fleet then compiles the merged result and injects cross-vessel topology permissions before writing the per-vessel config files.

### Crew-Relative Write Access

Config composition can grant restricted write access back into the authoritative crew repository:

```yaml
crew:
  agents: crew/agents/
  writable_paths:
    - apps/{vessel}/skills/**
    - openspec/**
```

Entries resolve relative to the crew repository root (see *Constraints and Path Resolution* for how that root is derived). They may use `{vessel}` as a complete path segment and may end in `/**`; absolute paths, traversal with `..`, and other wildcard forms are rejected. A vessel-level list is merged before the fleet-level list.

Fleet emits relative and canonical absolute exceptions for OpenCode after its broad crew deny, matching OpenCode's last-rule-wins behavior. Claude uses deny-first evaluation, so Fleet replaces the broad deny with concrete denies for non-writable crew branches instead of relying on allow ordering. Explicit external edit allows in a vessel addon remain effective as additional exceptions.

The field applies only in config composition mode because legacy injection writes one shared cargo file and cannot resolve `{vessel}` differently per workspace.

### Read Access (Default)

Every in-tree vessel gets read access to every sibling vessel via `external_directory` entries in `opencode.json` and `Read(...)` entries in `claude-settings.json`. No configuration is needed beyond having multiple vessels under the same fleet root.

### Write Access (Coupled)

`crew.coupled` is a list of vessel name groups. Any two vessels in the same group receive write access to each other:

```yaml
crew:
  coupled:
    - [core, dogwatch]        # two-vessel pair
    - [core, lanyard, billing] # three-vessel group (all three pairs get write access)
```

Groups of N names expand to N*(N-1)/2 pairs. **Note:** being listed in a coupled group makes a vessel writable from *all other fleet vessels*, not just its declared group partners. Per-vessel write scoping is not currently supported; coupled status is binary (writable from all, or read-only from all).

Vessels not listed in any coupled group are generated as read-only (`edit: deny` in `opencode.json`, `Edit`/`Write`/`MultiEdit` denies in `claude-settings.json`).

### Fleet Folder Convention

Vessel targets must sit inside the fleet root directory tree (i.e. inside or below the directory containing `.fleet.yml`). This ensures that muster can compute portable relative paths between sibling directories. Vessels outside the fleet root are warned and excluded from permission injection.

### Ordering and Deep-Merge

**Config composition mode (recommended):** When `config/agents.json` is present in the crew repo, fleet owns the full compilation pipeline. Fleet reads the abstract baseline, applies per-vessel addons, compiles cross-vessel topology permissions, and writes the generated files to `apps/<vessel>/config/`. Do not run an external distribution script after `fleet crew muster` — it would overwrite the fleet-generated files and lose the topology entries.

**Legacy injection mode (fallback):** When `config/agents.json` is absent or invalid, fleet falls back to injecting permissions directly into the cargo files specified by `crew.cargo.opencode` and `crew.cargo.claude_settings`. In this mode, run your security baseline distribution script (e.g. `bin/distribute`) before `fleet crew muster`. Muster deep-merges entries into the existing cargo files; running muster first and then the baseline script will preserve muster's entries only if the baseline script also deep-merges.

### Stale Entries

When a vessel is removed from the manifest, its permission entries remain in the cargo files. This is intentional — stale entries are read-only grants that are harmless in practice, but they do accumulate over time. A future `fleet crew muster --clean` flag is planned for pruning removed vessels.

### Idempotency

`fleet crew muster` is idempotent: running it multiple times on the same manifest produces the same cargo file contents.

## Post-Muster Hook

`crew.hooks.post_muster` runs one command after mustering, for assets that have to be generated on the machine. It belongs to the manifest's `crew`; vessels cannot declare hooks, and hooks of included manifests never run. See the README for values, failure handling and trust.

## Commands

- `fleet crew init` scaffolds the agents vessel and wires default crew paths.
- `fleet crew muster` (alias: `fleet muster`) distributes symlinks into vessels; add `--fit-out` to create missing per-vessel crew stubs under the crew repo `apps/` directory.
- `fleet logbooks` lists configured logbook berths per vessel.
- `fleet logbooks search <pattern>` searches across logbook directories.
- `fleet vessel flag <url> [--push]` assigns a vessel's remote and updates the manifest.
- `fleet status --crew` reports configured state, muster state, assistant count, and logbook counts.

## Examples

Fleet-level crew with vessel overrides:

```yaml
crew:
  assistants:
    - claude
    - opencode
  agents: crew/agents/
  commands: crew/commands/
  skills: crew/skills/
  logbooks:
    - doc/research

vessels:
  - name: api
    remote: git@example.com:api.git
    target: repos/api
    crew:
      agents: crew/apps/api/agents/
      logbooks:
        - doc/worklogs
```

Included manifest with its own crew:

```yaml
# root .fleet.yml
includes:
  - platform/fleet.yml
```

```yaml
# platform/fleet.yml
crew:
  assistants:
    - claude
  agents: crew/platform/agents/

vessels:
  - name: portal
    remote: git@example.com:portal.git
    target: repos/portal
```

## Crew Init Side Effects

`fleet crew init` performs the following actions:

- Creates the agents vessel directory structure with starter templates.
- Initializes a git repo and creates a scaffold commit.
- Updates the manifest by adding the agents vessel and default `crew:` paths.
- Preserves existing `crew.*` and vessel `crew.*` values; conflicts log warnings instead of overwriting.

Review the manifest changes after `crew init`, especially if you already manage crew paths manually.
