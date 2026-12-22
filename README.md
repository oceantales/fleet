# Fleet CLI

Fleet is a lightweight command-line tool for keeping an overview of your git repositories—your fleet of vessels. Install it globally to clone, inspect, and update every repository defined in a Fleet manifest.

## Requirements

- Node.js 18 or newer (ESM + fetch support)
- Git 2.34 or newer available on your `PATH`

## Installation

```bash
npm install -g @oceantales/fleet
```

Verify your install with:

```bash
fleet version
```

## Quick Start

1. Create a manifest in your workspace:

   ```bash
   fleet init
   ```

   Edit the generated `.fleet.yml` stub or replace it with your own manifest:

   ```yaml
    # .fleet.yml
    ensign: ocean-tales # Optional fleet-scoped configuration identifier
    vessels:
     - name: ocean-app
       remote: git@github.com:oceantales/ocean-app.git
       # target omitted: defaults to ./ocean-app next to this .fleet.yml
     - name: docs-site
       remote: git@github.com:oceantales/docs-site.git
       target: ~/Projects/work/docs-site
       description: Documentation portal
       shadow: true # Hide from routine status overviews, but keep in fleet operations
   ```

   Legacy manifests that still use the `boats` key are supported, but new manifests should prefer `vessels`.

2. (Optional) Layer additional manifests—for example, personal vs. work fleets:

   ```yaml
   # ~/.config/fleet/fleet.yml
   includes:
     - ~/work/team/fleet.yml
   vessels:
     - name: personal-blog
       remote: git@github.com:username/blog.git
       # target omitted: defaults to ./personal-blog next to this .fleet.yml
   ```

3. Acquire repositories as you go (remote hub or existing vessel berth) or include sub-fleets:

   ```bash
  fleet acquire git@github.com:oceantales/new-service.git "Internal API gateway" --name new-service
  fleet acquire ~/Projects/personal/blog "Personal blog" --name blog
  fleet acquire ~/platform/.fleet.yml --name platform   # include another manifest into your fleet
   ```

4. Run Fleet commands from any workspace:

   ```bash
   fleet version       # Print the CLI version and exit
   fleet ensign        # Print the manifest's declared ensign
   fleet checkout      # Clone missing vessels into their configured targets
   fleet status        # Actionable status summary per vessel (-a for all vessels)
   fleet status -v     # Add vessel berth path and remote URL lines
   fleet status lib    # Limit status to a vessel/sub-fleet/manifest path
   fleet status --deep # Group by sub-fleet and expand tree (use -a to show clean fleets)
   fleet status --with-shadow      # Admit shadow vessels under normal attention rules
   fleet status --with-shadow -a   # Show every ordinary and shadow vessel
   fleet status --backlog      # Show backlog tasks under each vessel (or set FLEET_STATUS_BACKLOG=true)
    fleet vessel app backlog tasks list --plain   # Run backlog inside a vessel (auto-detects from cwd)
    fleet vessel app commission                   # Bootstrap the vessel (DB, vendors, assets)
    fleet vessel app sail                         # Start the vessel
    fleet vessel app anchor                       # Stop the vessel
    fleet abandon app   # Remove a vessel (adrift keeps files, --scuttle deletes)
    fleet vessel app reanchor apps/              # Change vessel target path
    fleet vessel app transfer ../other/.fleet.yml # Transfer vessel to another fleet
   fleet update        # Rebase clean branches onto their origin counterpart
   fleet update --align-flags --dry-run # Preview reflagging after a Git-host migration
   fleet update --align-flags           # Confirm, reflag, then update
   fleet push          # Push clean branches that are ahead of origin
   ```

By default Fleet looks for `.fleet.yml` in the current directory. If not found, it falls back to `~/.config/fleet/fleet.yml`.

An optional top-level `ensign` is a short lowercase slug (`[a-z0-9][a-z0-9-]*`) that identifies the fleet's configuration namespace, such as `~/.config/<ensign>/`. It is declared only: Fleet never derives or defaults it from a path, remote, or display name. `fleet ensign` prints the slug for scripts and exits non-zero when it is unset.

When a vessel omits `target`, Fleet conventionally uses a folder with the same name as the vessel in the directory containing the `.fleet.yml` that defined it. For example, `name: api` in `/work/.fleet.yml` resolves to `/work/api`; `name: api` in `/work/platform/.fleet.yml` resolves to `/work/platform/api`.

A vessel may declare the strict boolean `shadow: true` to fold a supporting repository away from routine status overviews. Omission and `shadow: false` both keep ordinary visibility; strings such as `shadow: "true"` are rejected. Shadows still follow the fleet body through checkout, update, push, crew muster, logbooks, and direct vessel operations.

## Commands

- `fleet init` — scaffolds a commented `.fleet.yml` manifest in the current directory.
- `fleet acquire <remote|path> [target] [--name <name>] [--description <text>]` — acquires a vessel from a remote hub or existing vessel berth. For remote URLs, the target path is relative to the manifest directory and the vessel name is automatically appended (e.g., `acquire remote.git apps/` creates target `apps/vessel-name`). For local repository paths without an explicit target, Fleet keeps the existing berth by storing a relative path back to that repository. If that repository is already tracked by a different fleet manifest, Fleet asks whether to transfer it (default: yes; use `-y/--yes` to auto-confirm).
- `fleet acquire --launch <name> [target] [--provider gitlab|github] [--private|--public] [--default-branch <branch>]` — creates a new vessel from scratch. Initializes a local git repository and optionally creates a remote repository on GitHub or GitLab. Relative targets are stored relative to the manifest directory; when omitted, Fleet uses the vessel name as the target.
- `fleet acquire --fleet <path> [--name <name>]` — adds another Fleet manifest to the current manifest's `includes` list (accepts a directory containing `.fleet.yml` or a direct path to the file). Passing a `.fleet.yml` file without `--fleet` automatically triggers this mode.
- `fleet abandon <vessel> [--adrift|--scuttle] [-y|--yes]` — remove a vessel from the manifest; default adrift keeps files, `--scuttle` deletes the directory (prompts unless `-y`).
- `fleet vessel <vessel> reanchor <new-target> [--name <new-name>]` — move a vessel's target location within the current fleet. The vessel name is automatically appended to the target path (e.g., `reanchor apps/` moves to `apps/vessel-name/`). Files are moved automatically. Use `--name` to also rename the vessel.
- `fleet vessel <vessel> transfer <target-manifest> [new-target]` — transfer a vessel from the current fleet to another fleet manifest. The target may be a `.fleet.yml` file or a directory containing one (Fleet uses `<directory>/.fleet.yml`). The new target path is appended with the vessel name (e.g., transfer to `other/` with vessel `f.notes` becomes `other/f.notes`). Files are moved automatically.
- `fleet checkout` — clones all vessels that are not yet present at their configured targets.
- `fleet status [vessel|sub-fleet|path]` — prints bold, color-coded lines for each ordinary vessel that needs attention (missing, dirty, out-of-sync). Optionally supply a vessel name, include name, or manifest path (directory or `.fleet.yml`) to scope the report to that fleet (descendants included). Explicitly naming a shadow vessel reveals it without another flag; fleet and manifest scopes still hide shadows.
  - `-a, --all` — show every visible vessel, even if clean and in sync. This does not reveal shadows by itself.
  - `--with-shadow` — admit shadows into the normal cleanliness, grouping, deep, crew, backlog, and rebase rules. Combine with `--all` to show every configured vessel.
  - `-v, --verbose` — print each vessel's target directory and remote URL on separate lines.
  - `-c, --colors` — force color output (default: auto).
  - `--deep` — expand sub-fleets into grouped vessel listings.
  - `--show-rebase` — include rebase guidance vs origin/main.
  - `--crew` — append crew muster state and logbook counts.
  - `--backlog` / `--no-backlog` — control whether backlog task lists are rendered (or set `FLEET_STATUS_BACKLOG=true|false`).
  - Hint: keep a steady watch with `watch -c -n 5 fleet status --deep -c`.
- `fleet vessel [vessel] backlog [<args...>]` — runs the upstream `backlog` CLI inside a vessel’s target directory without manually `cd`‑ing. Provide a vessel name explicitly or run the command from a vessel directory to auto-detect it; everything after `backlog` is passed straight through to the `backlog` binary.
- `fleet vessel [vessel] commission` — bootstrap the vessel (initialize databases, install vendors, compile assets). Runs `bin/bootstrap` by default; override via `scripts.bootstrap` in the manifest.
- `fleet vessel [vessel] sail` — start the vessel and its dependencies. Runs `bin/start` by default; override via `scripts.start` in the manifest.
- `fleet vessel [vessel] anchor` — stop the vessel. Runs `bin/stop` by default; override via `scripts.stop` in the manifest.
- `fleet update [--align-flags] [--dry-run] [--yes]` — fetches and rebases clean vessels onto their remote branch, skipping dirty or missing repositories with warnings. `--align-flags` compares each checked-out vessel's local `origin` with its manifest `remote:` and reflags mismatches before fetching. It shows one plan and prompts once; use `--yes` for unattended execution. `--dry-run` previews the plan without changing remotes, fetching, or rebasing.
- `fleet version` — prints the installed Fleet version.
- `fleet push` — fetches `origin` and pushes each clean vessel whose branch is ahead of `origin/<branch>`, skipping dirty, missing, or in-sync vessels.

## Lifecycle Scripts

Vessels can define lifecycle scripts that Fleet invokes with `fleet vessel [vessel] commission|sail|anchor`. Scripts run inside the vessel's target directory with inherited stdio.

Default scripts:

- `commission` → `bin/bootstrap`
- `sail` → `bin/start`
- `anchor` → `bin/stop`

Configure defaults for the entire fleet or override per vessel:

```yaml
scripts:
  bootstrap: bin/setup
  start: docker compose up
  stop: docker compose down

vessels:
  - name: api
    remote: git@github.com:org/api.git
    scripts:
      start: [docker, compose, up, api]   # array form
```

Script values may be a string (executed in a shell) or an array of strings (executed directly). Vessel-level values override fleet-level defaults.

### Post-Muster Hook

`crew.hooks.post_muster` names one command that runs once after `fleet crew muster`, `fleet checkout --muster` or `fleet acquire --checkout --muster` has distributed all files, also when only some vessels are mustered. `fleet crew muster` runs it on every run, even when every vessel in scope is skipped; `checkout --muster` and `acquire --checkout --muster` run it only if they mustered at least one vessel. It takes the same values as `scripts` and runs in the manifest's directory. Make it safe to repeat.

```yaml
crew:
  hooks:
    post_muster: crew/bin/provide-generated-assets
    # or with arguments: [crew/bin/provide-generated-assets, --quiet]
```

If the hook fails, the distributed files stay in place and Fleet exits non-zero. `--dry-run` shows the hook without running it.

Only the root manifest's hook runs. Hooks of included manifests are reported and skipped without being validated, because an include may belong to someone else. The root is the manifest Fleet finds from the working directory: running Fleet inside an included fleet makes that manifest the root. Older Fleet versions ignore `crew.hooks` silently.

### Vessel Flagship Hierarchy

Vessels can declare a `flagship` to establish ownership chains within a single
manifest. A vessel without a `flagship` is itself a flagship (top of its
chain). Flagships are looked up only within the manifest that defines the
vessel and are orthogonal to `crew.coupled`.

```yaml
vessels:
  - name: api-gateway
    remote: git@github.com:org/api-gateway.git

  - name: auth-service
    remote: git@github.com:org/auth-service.git
    flagship: api-gateway

  - name: user-service
    remote: git@github.com:org/user-service.git
    flagship: api-gateway

  - name: billing-worker
    remote: git@github.com:org/billing-worker.git
    flagship: user-service
```

Fleet warns (but does not fail) if a `flagship` references an unknown vessel
name or if a cyclic chain is detected.

The `content-hub` vessel uses this same hierarchy to designate the fleet's
content overlay: set `flagship: <vessel>` on `content-hub`. The command
`fleet flagship bearings` emits the stable JSON contract consumed by Content
Intelligence tools: `mode`, `base_root`, `overlay_root`, and
`flagship_vessel`. A missing `content-hub` yields legacy mode; a content-hub
without a flagship yields valid base-only split mode. An unknown direct
reference is a hard error for bearings. The command only consults this
fleet's manifest. This four-key JSON and its error exit behavior are the
stable consumer contract pinned by superskills' `content-overlay-schema`.

## Crew Provisioning

Fleet can provision and distribute coding assistant assets (agents, commands, skills, logbooks) across your vessels. The crew flow centers on an agents vessel that holds shared files, then uses `muster` to distribute symlinks into each vessel workspace.

Core commands:

- `fleet crew init` — scaffold a new agents vessel, initialize git with a starter commit, acquire it into the manifest, and wire default crew paths.
- `fleet crew muster` (alias: `fleet muster`) — distribute crew assets into vessel workspaces by creating relative symlinks.
- `fleet logbooks` — list configured logbook berths per vessel.
- `fleet logbooks search <pattern>` — search across configured logbook directories.
- `fleet vessel <vessel> flag <url> [--push]` — assign a vessel's remote origin and update the manifest entry.
- `fleet status --crew` — show crew distribution state, assistant count, and logbook existence per vessel.

Manifest schema (fleet-level `crew:`):

```yaml
crew:
  assistants:
    - claude
    - opencode
    - codex
    - gemini
  agents: crew/agents/
  commands: crew/commands/
  skills: crew/skills/
  agents_md: crew/apps/{vessel}/AGENTS.md
  claude_md: crew/apps/{vessel}/CLAUDE.md
  writable_paths:
    - apps/{vessel}/skills/**
    - openspec/**
  cargo:
    openspec: crew/cargo/openspec
    opencode:
      source: crew/config/opencode.json
      target: opencode.json
    claude_settings:
      source: crew/config/claude-settings.json
      target: .claude/settings.local.json
  coupled:
    - [core, dogwatch]
    - [core, lanyard]
  logbooks:
    - doc/research
    - doc/reviews
  blocks:
    - id: SECURITY
      source: config/security.md
  hooks:
    post_muster: crew/bin/provide-generated-assets
  stowage: gitignore
  excludes:
    - tmp/*.log
```

Crew repos should include `config/agents.json` as the abstract permission baseline (same syntax used by OpenCode permissions). During `fleet crew muster`, Fleet composes this baseline into per-vessel generated files:

- `apps/<vessel>/config/opencode.json`
- `apps/<vessel>/config/claude-settings.json`

Each vessel may add optional overrides in `apps/<vessel>/config/agents.json`; Fleet merges them on top of the org baseline before compilation. Fleet locates the crew repo root from the configured crew source paths — the `agents`, `commands`, or `skills` directory conventions, or a `config/` cargo source.

#### Path anchors in `agents.json`

OpenCode receives `read` and `edit` patterns verbatim. Claude anchors patterns differently, so Fleet translates them — write the abstract form on the left and Fleet emits the right:

| In `agents.json` | Compiled for Claude | Matches |
|---|---|---|
| `/tmp/**` | `Read(//tmp/**)` | absolute, from the filesystem root |
| `~/.ssh/**` | `Read(~/.ssh/**)` | the home directory |
| `./src/**`, `../core/**` | unchanged | relative to the vessel |
| `**/*.pem`, `*.env` | `Read(./**/*.pem)` | that name at any depth |

Write a **single** leading slash for absolute paths; the `//` form is Fleet's output, not its input. `$HOME/…` is not an anchor in either syntax — Fleet compiles it as the `~/` equivalent and warns, so prefer `~/`.

Only `Read(…)` and `Edit(…)` rules are emitted. Claude consults those two for file permissions and ignores `Write`/`MultiEdit` path rules, reporting them as unmatched at startup.

Because JSON has no comments, any key beginning with `_` is treated as documentation and dropped from both compiled outputs — at the top level and inside the permission maps. Use it to record conventions next to the rules they govern:

```json
{
  "_comment": "Absolute paths take one leading slash; fleet emits Claude's //.",
  "read": { "~/.ssh/**": "deny" }
}
```

`crew.agents_md` and `crew.claude_md` declare the mandatory per-vessel instruction file. At fleet level they carry the `{vessel}` placeholder so one line serves every vessel; a value without it names a single shared file, has no target, and is reported as obsolete. Blocks are not stored in that file: mark their position with `<!-- FLEET:BLOCK <ID> -->` and Fleet renders `apps/<vessel>/AGENTS.<hostname>.md` with the bodies filled in, symlinking the render into the vessel. See `doc/guides/crew-provisioning.md`.

### Stowage: the Fleet-Owned Ignore Region

Everything muster symlinks into a vessel is generated, so it has to be ignored. Fleet maintains those rules as one contiguous region delimited by `# FLEET:STOWAGE:START` / `# FLEET:STOWAGE:END`, rewritten in full on every muster. Content outside the markers is never touched, and a rule fleet no longer needs simply stops being written — there is no pruning step.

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

Paths fleet writes are root-anchored and escaped, so `/AGENTS.md` cannot also hide `apps/<vessel>/AGENTS.md`. The four fleet-owned collection directories (`agents/`, `commands/`, `skills/`, `plugins/`) collapse to one rule each instead of one rule per asset; the assistant directory itself is never ignored, so `.claude/settings.json` stays committed. The region is sorted and host-independent, so every machine mustering the same fleet renders identical bytes.

- `crew.stowage` — `gitignore` (default), `exclude`, or `none`. `gitignore` writes the region to the vessel's `.gitignore`; `exclude` writes the identical region to `.git/info/exclude`, keeping the rules out of the tree; `none` writes no rules at all. Merges fleet→vessel with vessel values taking precedence. `fleet crew muster --no-stow` forces `exclude` for a single run.
- `crew.excludes` — extra ignore patterns, written into the region verbatim in declaration order. Unlike derived paths these are patterns by intent, so they are neither anchored nor escaped.

Crew assets conventionally live in the crew vessel. A native asset kept beside the mustered ones is supported but is not the convention: subtree rules glob directory *contents*, so fleet emits a negation for any entry git already tracks. Negations come from `git ls-files`, never from a directory scan — a brand-new native asset is therefore hidden until `git add -f <path>` is run once. Muster warns for every path the region hides that fleet did not create and git does not track, naming that command.

`crew.writable_paths` grants narrowly scoped edit access inside that crew repo. Entries are relative to the crew repo root, may use the `{vessel}` placeholder, and may end in `/**`. Fleet emits both relative and absolute OpenCode rules after the broad crew deny; for Claude it emits deny-first-compatible rules that keep every other crew branch blocked.

Crew paths resolve relative to the manifest that defines them. Vessel-level `crew:` entries merge with the fleet crew (vessel values take precedence). Included manifests can define their own fleet crew, which applies to vessels defined in that sub-fleet.

`crew.coupled` declares groups of vessels that should keep write access to each other when Fleet composes cross-vessel permissions during `fleet crew muster`. Groups can contain two or more vessel names; a group of N names expands into N*(N-1)/2 pairs. By default, all vessels get read access to sibling vessel directories via generated `external_directory` permissions. Vessels that are not listed in any coupled group are generated as read-only (`edit: deny`) in `opencode.json` and with `Edit` denies in `claude-settings.json`.

**Important:** being listed in a coupled group makes a vessel writable from *all other fleet vessels*, not just its declared group partners. Coupled status is org-wide — per-vessel write scoping is not currently supported.

For portable relative paths, keep vessel targets inside the same fleet directory tree. Muster warns when a vessel target sits outside its fleet root and skips that vessel for permission injection.

If `config/agents.json` is missing or invalid, Fleet falls back to the legacy cargo-file injection flow and warns.

Pass `--dry-run` to `fleet crew muster` to preview composition, symlink, and stowage changes — including the region it would write and the legacy exclude lines it would prune — without writing anything.

`fleet crew init` side effects:

- Creates an agents vessel directory with starter templates and subdirectories.
- Initializes a git repo and creates a scaffold commit.
- Updates the manifest by adding the agents vessel plus default crew wiring.
- Preserves any existing `crew.*` or vessel `crew.*` values and logs warnings instead of overwriting.

See `doc/guides/crew-provisioning.md` for the full crew provisioning guide, merge rules, and examples.

## Backlog Summaries

Fleet bundles the [`backlog.md`](https://www.npmjs.com/package/backlog.md) CLI so you can inspect and manage vessel task lists without leaving Fleet:

- Run `fleet vessel <name> backlog …` (or just `fleet vessel backlog …` from inside a vessel directory) to proxy any backlog command within the vessel’s working tree.
- When backlog summaries are enabled (either via `FLEET_STATUS_BACKLOG=true` or `--backlog`), the first `fleet status` run stays fast by showing an approximate placeholder like `(~6 tasks)` based on the number of files in `backlog/tasks/`. Fleet then refreshes exact `To Do` / `In Progress` / `Done` counts in the background and caches them for subsequent runs.
- Cached backlog data lives under `~/.cache/fleet/backlog-counts.json` with an 8-hour TTL. Override the lifetime via `FLEET_BACKLOG_CACHE_TTL=<hours>`. Use `--backlog` to bypass the cache (fetch immediately) or `--no-backlog` to suppress both placeholders and detailed backlog output.

### YAML Parser Notes

Fleet includes a purpose-built YAML reader optimized for small manifests. It intentionally omits some YAML 1.2 features:

- No anchors or references (`&` / `*`)
- No multi-line strings
- Limited nested structure depth (scalars, mappings, sequences)

These restrictions keep the CLI dependency-free while still covering typical manifest needs. If you hit a limitation, split data across multiple manifests and use the `includes` feature.

## Development

Install dependencies and run the test suite:

```bash
npm install
npm test
```

Use `npm link` during development to test the global executable locally:

```bash
npm link
fleet status
```

Keep dependencies minimal so that global installs stay fast. The CLI relies on the system `git` executable; ensure it is available on your PATH.

## Troubleshooting

- **Git not found** – Ensure Git is installed and the `git` executable is on your `PATH` (run `git --version` to confirm).
- **Network timeouts during clone** – Retry once your VPN or internet connection is stable; Fleet surfaces Git's own error output.
- **Permission denied** – Confirm your SSH keys or access tokens allow cloning the remote defined in the manifest.

## Environment Variables

Fleet supports the following environment variables:

- `FLEET_DEFAULT_PROVIDER` — Default provider for `--launch` (set to `gitlab` or `github`).
- `FLEET_DEFAULT_VISIBILITY` — Default visibility for remote repos (set to `public` or `private`).
- `FLEET_DEFAULT_BRANCH` — Default git branch name (default: `main`).

See `.env.sample` for a template (copy to `.env` and run `chmod 600 .env`).

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for setup instructions, coding standards, and how to report issues. Please also review the [Code of Conduct](./CODE_OF_CONDUCT.md).

## License

Fleet is released under the [MIT License](./LICENSE).
