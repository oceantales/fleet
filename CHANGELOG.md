# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]
### Added
- Added `fleet update --align-flags` for safely reflagging a migrated fleet from manifest remotes before its normal fetch/rebase. The workflow supports `--dry-run` previews and `--yes` for non-interactive use, and aligns explicit origin push URLs as well as fetch URLs.
- Integrated the `backlog.md` CLI, exposing it via `fleet vessel [vessel] backlog …` so backlog commands run inside each vessel’s working tree.
- Added `--backlog` / `--no-backlog` flags plus the `FLEET_STATUS_BACKLOG` environment variable to control whether `fleet status` prints inline backlog task lists. Vessel summary lines now append counts of open `To Do` / `In Progress` backlog items.
- Implemented backlog count caching for `fleet status`: the first run shows approximate task totals and spins up a background refresh, later runs reuse cached To Do / In Progress / Done counts (TTL 8h, configurable via `FLEET_BACKLOG_CACHE_TTL`).

### Changed
- `fleet acquire` now uses a single `--name` option for both vessel entries and included sub-fleets; positional name arguments and `--fleet-name` are deprecated.
- Passing a `.fleet.yml` file directly to `fleet acquire` automatically switches to sub-fleet mode, removing the need for `--fleet` in that case.

### Removed
- Deprecated `fleet freight:*` commands and their supporting FREIGHT.md tooling in favor of invoking the upstream backlog CLI directly.
- `fleet vessel <vessel> rechristen <new-name>` has been removed. Use `fleet vessel <vessel> reanchor . --name <new-name>` instead.

## [1.0.0] - 2025-11-13
### Added
- Project relicensed publicly with an MIT `LICENSE` file.
- Added publishing metadata (`repository`, `bugs`, `homepage`, and `files`) to `package.json`.
- Documented installation requirements, troubleshooting tips, and contribution guidelines.
- Introduced the `fleet version` command along with README references and automated tests.
- Added community docs (`CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`) and a default `.gitignore`.

[1.0.0]: https://github.com/oceantales/fleet/releases/tag/v1.0.0
