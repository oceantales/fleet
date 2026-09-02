# Proposal: Vessel-Agnostic `agents_md` with `{vessel}` Placeholder

## Why

The fleet-level `crew` block is vessel-agnostic: it declares the *sources* of crew
members for every vessel. Four of its five source keys need one line each, but
`agents_md` cannot be expressed that way, so the per-vessel path has to be repeated in
every vessel entry — once per vessel, in fleets that can run to dozens of them.

Fleet's concept is a mandatory individual `AGENTS.md` per vessel at
`apps/{vessel}/AGENTS.md`; there is no generic org-level file to fall back to. Yet
fleet-level `agents_md` still carries three unrelated jobs — the crew-root anchor, the
config-composition enable-signal, and a generic fallback that is symlinked into vessels
that declare no file of their own. Those jobs block the placeholder and misdescribe the
model.

## What Changes

- Support `{vessel}` as a complete path segment in fleet-level `crew.agents_md` (and
  `claude_md`), substituted per vessel during crew resolution.
- Move crew-root derivation off `agents_md` and onto the existing
  `deriveCrewRootFromConfiguredPaths()` helper, which derives the root from the
  `agents`/`commands`/`skills` directory conventions and cargo layout.
- Gate config composition on a derivable crew root rather than on `agents_md` being set.
- Fix `--fit-out`, which returns early and silently does nothing whenever fleet-level
  `agents_md` is unset.
- Apply the `apps/{vessel}/AGENTS.md` convention to the crew vessel as well. It is
  currently the one vessel excluded from it and therefore the one vessel that must name
  its own instruction file explicitly.
- **BREAKING** A fleet-level `agents_md` without `{vessel}` is no longer distributed to
  vessel roots as a shared fallback. Fleet warns that the value is obsolete and ignores
  it.

## Impact

- Affected specs: `fleet`
- Affected code:
  - `src/lib/config.js` — placeholder validation and path resolution for `agents_md`
  - `src/lib/crew.js` — `resolveCrewForVessel()` substitution;
    `deriveCrewRootFromConfiguredPaths()` no longer consults `agents_md`
  - `src/commands/muster.js` — `composeVesselConfigs()`,
    `ensureVesselAgentsMdSource()`, `applyCrewInitVesselConventions()`
  - `doc/guides/crew-provisioning.md` — lines describing `agents_md` as the crew-root
    anchor and composition enable-signal
