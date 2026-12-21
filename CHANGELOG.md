# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Fixed
- Commands that rewrite the manifest no longer drop top-level keys they do not edit. `fleet acquire` (with or without `--fleet`), `fleet abandon`, `fleet vessel … reanchor` and `fleet vessel … transfer` (both manifests) used to write back only `includes`, `crew` and `vessels`. Fleet-level `ensign` and `scripts` were lost, and so was any key Fleet does not know. `acquire --fleet` and `abandon` also dropped `crew`. All of this happened silently. The manifest is now read whole and written back whole, with top-level keys in their original order. Comments and formatting are still not kept when a command rewrites the manifest.
- `fleet vessel … flag` and `fleet crew init` edit the manifest text in place and fall back to a full rewrite when that edit fails. They now accept the edited text only if it reads back as the intended manifest, and otherwise fall back. Previously `crew init` could write a manifest that no longer parsed when the vessel list was in flow style (`vessels: [...]`), or move crew keys to the top level when `crew` was in flow style. `flag` could add the remote to an unrelated list entry named like the vessel. Both fallbacks now share the writer above, so they keep every key too.
- Rewritten manifests read back the same values as before. Strings that would read back as another type (`"3.10"`, `"true"`) stay quoted. Lists that contain a string with a colon (`["8080:80"]`) are written in flow style, so they do not read back as mappings. A list entry whose first key holds a list, and empty maps and lists, no longer produce an unreadable manifest.

## [3.1.0] - 2026-09-24

### Added
- Added the optional top-level `ensign` manifest field for a declared fleet-scoped configuration namespace. `fleet ensign` prints it for scripts and exits non-zero when it is unset. Crew block sources can use `{ensign}`; new manifests should use `{host}` rather than the legacy `%host%` spelling.
- Shared agentic skills can use `~/.config/$(fleet ensign)/service.env` to select sphere-specific credentials without hardcoding a project path in the skill or exposing the credential itself to the agent.

## [3.0.0] - 2026-09-07
### Added
- Added `crew.stowage` (`gitignore` | `exclude` | `none`, default `gitignore`) and `fleet crew muster --no-stow`, which forces `exclude` for a single run. The key merges fleet→vessel with vessel values taking precedence.
- `fleet crew muster` now warns for every path its ignore rules hide that fleet did not create and git does not track, naming the `git add -f` that keeps it under version control.
- Documented `crew.excludes`, which had been undocumented since it was added.
- Keys beginning with `_` in `config/agents.json` are now treated as documentation and dropped from both compiled outputs, at the top level and inside the permission maps. JSON has no comments, so this is how a convention can be recorded beside the rules it governs.

### Changed
- **BREAKING** `fleet crew muster` writes its ignore rules to the vessel's `.gitignore` by default instead of `.git/info/exclude`, so they are visible, diffable, cloned, and identical on every machine. Set `crew.stowage: exclude` to keep them out of the tree.
- **BREAKING** The rules are now one contiguous region delimited by `# FLEET:STOWAGE:START` / `# FLEET:STOWAGE:END`, regenerated in full on every run instead of appended to. A rule fleet no longer needs — after a vessel rename, a dropped assistant, a retargeted cargo entry — stops being written on its own. Content outside the markers is never modified, and a file carrying one marker without its pair is reported and left unchanged.
- **BREAKING** Assets no longer get one rule each. The fleet-owned collection directories (`agents`, `commands`, `skills`, `plugins`) collapse to one rule per directory, globbing the directory's contents so a negation can still re-include an entry. Fleet emits such a negation for every entry it did not create that git already tracks; a native asset that is untracked is hidden until `git add -f` is run once, which is what the new warning reports.
- Vessel-level `crew.excludes` now reach muster. They were parsed and then dropped before the fleet→vessel merge, so only fleet-level entries had any effect.
- **BREAKING** Every Claude file rule Fleet writes is now an `Edit(…)` rule alone — compiled `config/agents.json` `edit` entries, cross-vessel topology rules, and crew writable-path rules alike. Fleet previously emitted `Edit`/`Write`/`MultiEdit` triplets, but Claude Code checks file permissions against `Edit(path)` and `Read(path)` alone; the other two were accepted, never consulted, and reported as unmatched at startup from Claude Code v2.1.210. A real fleet's generated files shed roughly two thirds of their rules on the next muster.

### Fixed
- Home-directory patterns in `config/agents.json` now compile to rules that match. `~/` is one of Claude's four anchors, but Fleet had no case for it, so `"~/.ssh/**": "deny"` fell through to the bare-name catch-all and became `Read(./**/~/.ssh/**)` — a rule matching no path on any machine. `$HOME/…`, which is not an anchor in either syntax, was mangled the same way and is now compiled as its `~/` equivalent with a warning. **Such rules were inert and begin taking effect after the next muster**; a fleet that unknowingly relied on a home-directory deny doing nothing will see that access denied.
- Ignore rules derived from paths fleet wrote are now root-anchored and escaped. They were emitted as gitignore *patterns*, and a slash-free pattern matches that basename at any depth, so the rule for the root `AGENTS.md` render also hid every `apps/<vessel>/AGENTS.md` crew source, and `opencode.json` hid `config/opencode.json` and `apps/*/config/opencode.json`. Those files had never been committed and nothing in `git status` said why.
- On the first run in `gitignore` mode, muster removes the unmarked `.git/info/exclude` lines an earlier version appended for paths it emits now, matching byte-exactly against both the anchored and the legacy unanchored form. Every other line is preserved. Precedence alone would not do: the legacy unanchored lines keep hiding files whatever `.gitignore` says, and no negation can rescue a file under an excluded directory.

## [2.0.0] - 2026-09-03
### Added
- Fleet-level `crew.agents_md` and `crew.claude_md` now accept the `{vessel}` placeholder as a complete path segment, so the mandatory per-vessel instruction file is declared once instead of repeated in every vessel entry.
- Added the block directive `<!-- FLEET:BLOCK <ID> -->`. Authors place it in `apps/<vessel>/AGENTS.md` to mark where a block belongs, and `fleet crew muster` renders `apps/<vessel>/AGENTS.<hostname>.md` with the bodies filled in.

### Changed
- **BREAKING** A fleet-level `agents_md` without `{vessel}` names one shared file, is reported as obsolete, and is no longer distributed to vessel roots. Every vessel now has its own mandatory instruction file; add `{vessel}` to keep one fleet-level declaration.
- **BREAKING** `fleet crew muster` no longer writes `apps/<vessel>/AGENTS.md`. Block bodies live only in the rendered host variant, which is always the symlink target. An expanded `<!-- ID:START -->…<!-- ID:END -->` pair left in a versioned file is reported and passed through verbatim — never refreshed, emptied, or stripped — and counts as that block's placement. Replace each pair with its directive to resume updates; repos can migrate one vessel at a time.
- The rendered host variant is now produced whenever the versioned file exists, not only when a host-specific block resolves, and is always the vessel's `AGENTS.md` symlink target.
- The crew repository root is derived from the configured crew source paths (`agents`, `commands`, `skills`, or a `config/` cargo source) rather than from `agents_md`. This also enables config composition and `--fit-out` for fleets that set no fleet-level `agents_md`.
- The crew vessel is no longer excluded from the `apps/<vessel>/AGENTS.md` convention; it is a distribution target like any other vessel.
- `fleet crew muster --fit-out` writes a directive-only stub instead of one with expanded block bodies.
- `fleet crew muster --dry-run` now reports unplaced blocks and un-migrated legacy pairs instead of only logging the planned render.

### Fixed
- Fixed crew repo root derivation when only per-vessel `agents_md` values were configured. The vessel path was treated as the crew root, so blocks were written to `apps/<vessel>/apps/<vessel>/AGENTS.md`, host variants were never rendered, and vessel `AGENTS.md` symlinks broke.
- The fleet topology block no longer reports `Agents/crew repo: not configured` for fleets that declare their crew root through directory conventions rather than `agents_md`.
- `fleet crew muster --fit-out` no longer returns silently without creating a stub when no fleet-level `agents_md` is set.
- A vessel is no longer symlinked to a host variant that was never rendered, which previously left a broken `AGENTS.md` link when a host had no block source.
- Block directives are now recognised in CRLF files.
- An unpaired `<!-- ID:START -->` or `<!-- ID:END -->` marker is reported again. The older marker-injection path warned about `mismatched-markers`; the render pass had dropped that, so a half-written pair passed silently. The block is still appended so it reaches the vessel.

## [1.9.1] - 2026-07-30
### Fixed
- Claude permission compilation now preserves filesystem-root paths such as `/tmp/**` by emitting Claude's `//tmp/**` absolute-path syntax.

## [1.9.0] - 2026-07-29
### Added
- Added the strict boolean vessel manifest field `shadow` for folding supporting repositories away from routine status overviews without excluding them from fleet operations.
- Added `fleet status --with-shadow`, which composes independently with `--all`, grouping, deep output, crew, backlog, and rebase reporting; explicit shadow vessel targets remain directly visible.

## [1.8.0] - 2026-07-27
### Added
- Added `fleet update --align-flags` for safely reflagging a migrated fleet from manifest remotes before its normal fetch/rebase. The workflow supports `--dry-run` previews and `--yes` for non-interactive use, and aligns explicit origin push URLs as well as fetch URLs.

## [1.7.0] - 2026-07-13
### Added
- Added `fleet flagship bearings`, which emits the stable `mode`, `base_root`, `overlay_root`, and `flagship_vessel` JSON contract used by Content Intelligence tooling.
- Added base-only split-mode guidance for fleets whose `content-hub` has no flagship.

### Changed
- Fleets without a Fleet configuration now report legacy bearings instead of failing resolution.

## [1.6.0] - 2026-06-10
### Added
- Added vessel lifecycle commands: `fleet vessel <vessel> commission`, `sail`, and `anchor`, with fleet-level defaults and per-vessel script overrides.
- Added the `flagship` vessel hierarchy, including validation for missing references and cyclic ownership chains.
- Added Hermes to the default coding-assistant crew initialized by Fleet.

### Changed
- `fleet checkout` now clones repositories and their submodules recursively.
- `fleet checkout` and `fleet update` prioritize the crew vessel before the rest of the fleet.

### Fixed
- Crew muster now follows symlinks while distributing skills and plugins and skips broken symlinks instead of failing.

## [1.5.0] - 2026-05-19
### Added
- Added OpenCode `agent`, `model`, and `lsp` passthrough during configuration compilation.
- Added static `crew.excludes` entries for generated `.git/info/exclude` files.
- Added `fleet muster --fit-out` to scaffold missing per-vessel `AGENTS.md` files.
- Added assistant-suffixed command routing, host-specific block discovery, plugin distribution, and Hermes crew support.

### Changed
- Vessel targets now default to folders beside the manifest that defines them.
- `fleet update` skips rebasing vessels that are already on their target branch and reports them as up to date.

## [1.4.0] - 2026-04-07
### Added
- Added object-form cargo entries for placing crew assets at explicit vessel subpaths.
- Added baseline Claude and OpenCode configuration scaffolding to `fleet crew init`.
- Added per-vessel `AGENTS.md` block injection during muster.
- Added automatic cross-vessel read permissions and coupled write permissions.
- Added vessel configuration composition and compilation during muster.
- Added colorized muster output and verbose status details for vessel berths and remotes.

### Fixed
- Added guards against cargo path traversal and prototype-pollution keys in generated permissions.
- Improved crew path resolution, generated symlink cleanup, and nested fleet status handling.

## [1.3.0] - 2026-02-16
### Added
- Added `fleet vessel reanchor` and `fleet vessel transfer` for moving vessels within and between fleet manifests.
- Added `fleet acquire --launch` for creating local vessels and optional GitHub or GitLab repositories.
- Added `.env` fallback defaults for vessel launch settings.

### Changed
- Consolidated vessel renaming into `fleet vessel reanchor --name` and organized movement commands under the `vessel` namespace.

### Removed
- Removed `fleet vessel <vessel> rechristen <new-name>` in favor of `fleet vessel <vessel> reanchor . --name <new-name>`.

### Fixed
- Allowed duplicate vessel names in separate manifests while preserving name uniqueness within each manifest.
- Added explicit errors for unknown CLI options and made manifest writes atomic during vessel moves.

## [1.2.0] - 2026-02-13
### Added
- Added the `fleet crew` namespace and `fleet crew init` for provisioning shared coding-assistant assets.
- Added `fleet muster` for distributing agents, commands, skills, cargo, and instruction files across vessels.
- Added fleet-wide logbook listing and search.
- Added `fleet status --crew` for reporting crew distribution state.
- Added `fleet vessel <vessel> flag` for assigning vessel remotes and updating manifest entries.
- Added vessel-name scoping across crew and vessel commands.

## [1.1.0] - 2025-11-30
### Added
- Added `fleet acquire` for registering remote repositories, existing working trees, and included sub-fleets.
- Added `fleet abandon` with adrift and scuttle modes.
- Added named sub-fleets, grouped `--deep` status output, and status filtering by vessel, sub-fleet, or manifest path.
- Added direct backlog CLI access through `fleet vessel [vessel] backlog ...`.
- Added optional backlog task summaries and cached task counts to `fleet status`.

### Changed
- `fleet acquire` now uses a single `--name` option for both vessel entries and included sub-fleets; positional name arguments and `--fleet-name` are deprecated.
- Passing a `.fleet.yml` file directly to `fleet acquire` automatically switches to sub-fleet mode, removing the need for `--fleet` in that case.
- Renamed manifest terminology from boats to vessels while retaining legacy manifest support.

### Removed
- Deprecated `fleet freight:*` commands and their supporting FREIGHT.md tooling in favor of invoking the upstream backlog CLI directly.

## [1.0.0] - 2025-11-14
### Added
- Added the initial Fleet CLI with manifest initialization, checkout, status, update, and push workflows.
- Project relicensed publicly with an MIT `LICENSE` file.
- Added publishing metadata (`repository`, `bugs`, `homepage`, and `files`) to `package.json`.
- Documented installation requirements, troubleshooting tips, and contribution guidelines.
- Introduced the `fleet version` command along with README references and automated tests.
- Added community docs (`CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`) and a default `.gitignore`.

[Unreleased]: https://gitlab.com/tim-heinsohn/fleet/-/compare/v1.9.1...main
[1.9.1]: https://gitlab.com/tim-heinsohn/fleet/-/compare/v1.9.0...v1.9.1
[1.9.0]: https://gitlab.com/tim-heinsohn/fleet/-/compare/v1.8.0...v1.9.0
[1.8.0]: https://gitlab.com/tim-heinsohn/fleet/-/compare/v1.7.0...v1.8.0
[1.7.0]: https://gitlab.com/tim-heinsohn/fleet/-/compare/v1.6.0...v1.7.0
[1.6.0]: https://gitlab.com/tim-heinsohn/fleet/-/compare/v1.5.0...v1.6.0
[1.5.0]: https://gitlab.com/tim-heinsohn/fleet/-/compare/v1.4.0...v1.5.0
[1.4.0]: https://gitlab.com/tim-heinsohn/fleet/-/compare/v1.3.0...v1.4.0
[1.3.0]: https://gitlab.com/tim-heinsohn/fleet/-/compare/v1.2.0...v1.3.0
[1.2.0]: https://gitlab.com/tim-heinsohn/fleet/-/compare/v1.1.0...v1.2.0
[1.1.0]: https://gitlab.com/tim-heinsohn/fleet/-/compare/v1.0.0...v1.1.0
[1.0.0]: https://gitlab.com/tim-heinsohn/fleet/-/tags/v1.0.0
