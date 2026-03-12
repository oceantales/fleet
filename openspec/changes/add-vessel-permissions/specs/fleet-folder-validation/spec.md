# Fleet Folder Validation

## ADDED Requirements

### Requirement: Warn when vessel target is outside fleet root

During `fleet crew muster`, muster SHALL check whether each vessel's resolved
target path is inside the fleet root directory (the directory containing the
manifest that defined the vessel). If a target resolves outside, muster SHALL
emit a warning and skip that vessel for permission injection.

#### Scenario: Vessel inside fleet root

- **GIVEN** a manifest at `/work/architecture/.fleet.yml`
- **AND** vessel `core` with `target: apps/core` (resolves to
  `/work/architecture/apps/core`)
- **WHEN** muster validates vessel targets
- **THEN** no warning is emitted
- **AND** `core` is included in permission injection

#### Scenario: Vessel outside fleet root

- **GIVEN** a manifest at `/work/architecture/.fleet.yml`
- **AND** vessel `ia.passwords` with `target: /home/t/ia.passwords`
- **WHEN** muster validates vessel targets
- **THEN** muster emits:
  `[warn] vessel "ia.passwords" target /home/t/ia.passwords is outside fleet root /work/architecture. Consider symlinking it into the fleet tree.`
- **AND** `ia.passwords` is excluded from permission injection (no
  `external_directory` entry is generated for it, and no other vessel gets
  an entry pointing to it)

#### Scenario: Symlinked vessel inside fleet root

- **GIVEN** a manifest at `/work/architecture/.fleet.yml`
- **AND** vessel `dotfiles` with `target: apps/dotfiles`
- **AND** `apps/dotfiles` is a symlink to `/home/t/dotfiles`
- **WHEN** muster validates vessel targets
- **THEN** the target is treated as inside the fleet root (the symlink's
  location, not its real path, determines containment)
- **AND** `dotfiles` is included in permission injection

### Requirement: Outlier vessels do not block muster

When a vessel target is outside the fleet root, muster SHALL continue
processing all other vessels normally. Only the outlier vessel is excluded
from permission injection; all other muster operations (symlinks, blocks,
cargo) proceed for that vessel as usual.

#### Scenario: Outlier vessel still gets symlinks and blocks

- **GIVEN** vessel `ia.passwords` has a target outside the fleet root
- **WHEN** muster runs
- **THEN** `ia.passwords` is excluded from permission injection
- **AND** `ia.passwords` still receives agent, command, skill symlinks and
  block injections as normal
