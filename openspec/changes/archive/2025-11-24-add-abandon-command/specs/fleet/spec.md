## ADDED Requirements
### Requirement: Abandon Command
Fleet SHALL provide `fleet abandon <vessel>` to remove a vessel from the nearest manifest.

- Mode selection:
  - Default is **adrift**: remove the vessel entry from the manifest; leave the local directory intact.
  - `--adrift` flag enforces the default.
  - `--scuttle` flag removes the vessel entry and deletes the local target directory.
- Confirmation:
  - When `--scuttle` is used without `-y|--yes`, Fleet MUST prompt for confirmation before deletion.
  - When `-y|--yes` is provided, Fleet SHALL delete without prompting.
- Errors:
  - If the vessel name is not found, Fleet MUST exit with a clear error listing known vessels.
  - If deletion fails, Fleet MUST report the error but still remove the manifest entry.
- Output:
  - On success, print whether the vessel was set adrift or scuttled (and whether deletion was skipped due to confirmation denial).

#### Scenario: Set vessel adrift (manifest only)
- **GIVEN** a manifest containing vessel `api` and its working directory exists
- **WHEN** the user runs `fleet abandon api --adrift`
- **THEN** Fleet removes `api` from the manifest without deleting the working directory and prints a confirmation message

#### Scenario: Scuttle with confirmation
- **GIVEN** vessel `api` exists in the manifest and on disk
- **WHEN** the user runs `fleet abandon api --scuttle -y`
- **THEN** Fleet removes `api` from the manifest, deletes the working directory, and prints that the vessel was scuttled without prompting
