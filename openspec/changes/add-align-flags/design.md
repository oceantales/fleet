## Context

Fleet treats each vessel's manifest `remote:` as its declared home port, while Git stores the current fetch and optional push URLs in the checked-out repository. `fleet update` presently fetches the local `origin` without checking whether it still matches the manifest. A Git-host migration can therefore leave a whole fleet fetching and pushing to its previous host.

## Goals / Non-Goals

**Goals:**

- Provide an opt-in, manifest-driven batch reflagging operation as part of `fleet update`.
- Make mutations reviewable through a single interactive confirmation, automatable through `--yes`, and side-effect-free through `--dry-run`.
- Align both the fetch URL and any explicitly configured `origin` push URL while retaining the normal Git default of using the fetch URL for pushes when no explicit push URL exists.
- Continue normal update processing only after flags are aligned successfully or already match.

**Non-Goals:**

- Change the manifest schema, modify manifest entries, or infer replacement hosts/paths.
- Rename, remove, or alter remotes other than `origin`.
- Reconcile branch tracking configuration, credentials, SSH host keys, or repository access.
- Add remote-mismatch checks to `fleet status`.

## Decisions

### Use `fleet update --align-flags`

`--align-flags` keeps the operation close to the existing fleet-wide update flow and reuses Fleet's established meaning of a vessel's flag as its home-port remote. Plain `fleet update` remains non-interactive and does not change remote configuration. A separate command group would be discoverable but would split a migration operation from the immediate fetch/rebase that follows it.

### Plan before changing any vessel

Fleet will inspect every present Git vessel first, determine whether its `origin` fetch URL or explicitly configured push URL differs from `remote:`, and display the planned changes. One confirmation covers the entire plan. This prevents a partially reviewed sequence of individual prompts and supports fleets that include sub-manifests.

An absent `origin` is planned as an `origin` addition. A non-Git repository or a failed Git inspection is reported per vessel and does not block planning for other vessels.

### Treat explicit push URLs as part of a flag

Fleet will always align `origin`'s fetch URL. When Git config contains one or more explicit `remote.origin.pushurl` values, Fleet will replace them with the manifest remote as well. When no push URL is explicit, Fleet leaves no push URL configured so Git naturally uses the newly aligned fetch URL. This avoids leaving a migrated fleet able to fetch from Gitea while still pushing to GitLab.

### Safety and non-interactive behavior

`--dry-run` prints the complete plan without changing remotes, fetching, or rebasing. With changes to make, interactive terminals require confirmation; non-interactive executions require `--yes`. A declined confirmation stops the command before fetch/rebase, avoiding an unintended fetch from an old home port. `--yes` and `--dry-run` are valid only together with `--align-flags`.

## Risks / Trade-offs

- [A manifest URL is incorrect] → The preview and confirmation expose every planned target; `--dry-run` provides an automation-safe review step.
- [A vessel uses an intentional distinct push URL] → Fleet only replaces an explicit push URL when the operator opted into alignment; this behavior is documented and can be reversed with Git configuration.
- [A vessel cannot be inspected or reflagged] → Fleet reports the vessel-specific error and continues with other vessels; it does not attempt the normal update for vessels whose flag could not be aligned.
- [Automation has no TTY] → It fails safely with instructions to rerun using `--yes` rather than silently changing home ports.

## Migration Plan

1. Operators update each vessel's `remote:` value in the relevant fleet manifests.
2. Run `fleet update --align-flags --dry-run` to review proposed reflagging.
3. Run `fleet update --align-flags` and approve the single confirmation, or use `--yes` in managed automation.
4. If a remote was entered incorrectly, correct the manifest and rerun alignment; no destructive Git history operation is involved.
