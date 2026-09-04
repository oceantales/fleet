# Proposal: Stow the Crew Repo's Generated Assistant Configs

## Why

A crew vessel is shared by a team, but each member keeps their **own** fleet manifest —
acquiring and abandoning vessels by personal interest while drawing on the same crew. Muster
compiles assistant configs from `config/agents.json` into the crew repo, and those compiled
files are currently versioned. Because they are derived from the individual's manifest, every
member's muster rewrites them differently, and the shared repo collects conflicting diffs that
carry no information.

The compilation has two stages, and only one of them is deterministic:

**Stage (a)** — `config/opencode.json` and `config/claude-settings.json`, compiled from
`config/agents.json` alone (`muster.js:757-766`). Baseline only: no topology, no per-vessel
addon. Byte-stable across members, so it does not churn on its own. It is nonetheless pure
build output — `config/agents.json` is the source, these are its compiled form.

**Stage (b)** — `apps/<vessel>/config/opencode.json` and `apps/<vessel>/config/claude-settings.json`,
compiled per vessel with cross-vessel topology (`muster.js:781-952`). These are not shareable
even in principle. `computeVesselPermissionsForVessel()` emits **absolute filesystem paths** to
sibling checkouts (`vessel-permissions.js:287`, `path.resolve(target.target)`), so two members
with byte-identical manifests still produce different files if their checkouts live at different
paths. On top of that the content depends on which vessels each member has acquired, since
topology is computed over the in-tree vessel set. Versioning them is not merely noisy, it is
incoherent.

Observed churn in the shared crew repos is confined to stage (b); stage (a) does not conflict in
practice, consistent with it being deterministic. Stage (a) is included here on principle — it
is the compiled form of a versioned source — not because it has been seen to churn.

There is a latent third route to the same two stage (a) paths, not observed in the crew repos
and recorded here only so it is not rediscovered later. When composition is disabled —
`config/agents.json` missing, or the crew root not derivable — muster falls back to legacy cargo
injection, which **merges topology into `config/opencode.json` and `config/claude-settings.json`
in place and writes them back** (`muster.js:657-695`), putting one member's machine-specific
absolute paths into a shared versioned file. Nobody has hit this; every crew repo in use has
`config/agents.json` and composes. Stowing the files makes the hazard moot regardless.

This also settles a question left open by `add-gitignore-stowage`. The handoff that prompted it
observed that `config/opencode.json` was hidden while its exact sibling
`config/claude-settings.json` was tracked — "the two halves of one generated pair had opposite
version-control status by accident." The resolution is not to track both. It is to ignore both,
deliberately.

## What Changes

- **Add the compiled assistant configs to the crew vessel's stowage region.** Four rules:

  ```gitignore
  /config/opencode.json
  /config/claude-settings.json
  /apps/*/config/opencode.json
  /apps/*/config/claude-settings.json
  ```

- **The `apps/*/` rules are globs, not enumerated paths.** Enumerating per acquired vessel would
  make the region differ between members — reintroducing exactly the churn this removes. The
  glob keeps the region identical for everyone regardless of which vessels they hold. This is a
  new rule class: fleet-authored *patterns* for generated artifacts, which must bypass the
  path-escaping introduced by `add-gitignore-stowage`.
- **The rules are conditional on `config/agents.json` existing**, not on whether this run's
  composition succeeded. Presence of that file is a versioned fact, identical for every member,
  so the region stays deterministic. When it is absent, the cargo files are hand-maintained
  sources rather than build output, and MUST stay versioned.
- **Sibling files in the same directories stay tracked.** `config/agents.json` and the per-vessel
  addon `apps/<vessel>/config/agents.json` are author-owned sources living beside their own
  output; `apps/<vessel>/config/blocks/hosts/<hostname>.md` likewise. The rules name the two
  compiled basenames exactly and never the directory — the same discipline
  `add-gitignore-stowage` applies to assistant directories.
- **Report tracked generated files.** Ignoring a tracked file changes nothing; git keeps
  tracking it. Until someone runs `git rm --cached`, the churn continues. Muster detects
  compiled configs that git still tracks and reports the exact command, once per run. Fleet does
  not run it: removing paths from the index is the repo owner's call, and it needs to happen
  once in the shared repo rather than on every member's machine.

## Impact

- Depends on `add-gitignore-stowage`; it supplies the region this change writes into.
- Affected specs: `fleet`
- Affected code:
  - `src/lib/stowage.js` — a generated-artifact pattern class alongside anchored paths
  - `src/commands/muster.js` — register compiled config paths as generated artifacts when
    `config/agents.json` is present; the tracked-artifact report
  - `README.md`, `doc/guides/crew-provisioning.md` — `config/agents.json` is the source of
    truth; the compiled files are build output
- One-time repo change: `git rm --cached` on the compiled configs, committed once by whoever
  maintains the crew repo. Every member's next pull stops the churn.
- Not addressed here: the legacy fallback's in-place mutation of its own cargo source. Stowing
  the output neutralises the hazard without fixing it. It is latent and unobserved, so it does
  not warrant its own change yet — noted in `design.md` and in task 8.1 so the code fact is not
  rediscovered as a mystery.
