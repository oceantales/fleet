## Why

`fleet crew muster` distributes files that exist in the crew repository. Assets that a tool generates on the machine, such as skills whose content depends on an installed CLI version, cannot be distributed that way: a command has to create them first. Fleet has no hook for that, so every machine needs a manual step that nothing reminds the user of, and the assets go missing or stale.

## What Changes

- Add `crew.hooks.post_muster` to the manifest: one command, as a shell string or an argument array, like `scripts`.
- Run it once per command after all files are distributed, for `fleet crew muster`, `fleet checkout --muster` and `fleet acquire --checkout --muster`.
- Run only the root manifest's hook; report and skip hooks of included manifests.
- Exit non-zero when the hook fails, keeping what was distributed.
- Show the hook on `--dry-run` without running it.

## Capabilities

### New Capabilities

### Modified Capabilities

None in this change. The requirements for the hook are specified as capability `crew-hooks` in the OpenSpec baseline of the shipped behaviour, which is proposed separately, so this change carries no spec delta and sets `skip_specs`.

## Impact

- Code: manifest loader, CLI, `checkout`, new `src/lib/hooks.js`
- Older Fleet versions ignore unknown keys under `crew`, so a manifest with a hook still loads there, but the hook is skipped silently.
- No change for manifests without `crew.hooks`.

## Non-Goals

- Several commands per hook; a shell string or a script can chain them.
- Hooks per vessel, or for other commands such as `update`.
- The script that provides generated assets; it belongs to the crew repository.
- Sandboxing the hook. It runs with the user's permissions, like `scripts`.
