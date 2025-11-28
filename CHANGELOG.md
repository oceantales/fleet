# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]
### Changed
- `fleet acquire` now uses a single `--name` option for both vessel entries and included sub-fleets; positional name arguments and `--fleet-name` are deprecated.
- Passing a `.fleet.yml` file directly to `fleet acquire` automatically switches to sub-fleet mode, removing the need for `--fleet` in that case.

## [1.0.0] - 2025-11-13
### Added
- Project relicensed publicly with an MIT `LICENSE` file.
- Added publishing metadata (`repository`, `bugs`, `homepage`, and `files`) to `package.json`.
- Documented installation requirements, troubleshooting tips, and contribution guidelines.
- Introduced the `fleet version` command along with README references and automated tests.
- Added community docs (`CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`) and a default `.gitignore`.

[1.0.0]: https://github.com/oceantales/fleet/releases/tag/v1.0.0
