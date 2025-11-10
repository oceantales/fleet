# Proposal: Discover manifests when running inside subdirectories

## Problem
Fleet currently only looks for `.fleet.yml` in the exact working directory (or falls back straight to `~/.config/fleet/fleet.yml`). When users run `fleet` from a subdirectory of a workspace that already contains `.fleet.yml` at the root, the CLI fails to find the manifest unless they `cd` back to that root, unlike git’s upwards search for `.git`.

## Desired Outcome
Enhance configuration discovery so Fleet walks up from the current working directory toward the filesystem root, using the first `.fleet.yml` it encounters before falling back to the user config. This mirrors git’s UX and allows commands to be run anywhere within a workspace tree.

## Scope
- Update the configuration discovery requirement and spec to describe upward search semantics.
- Implement directory ascent in `FleetConfigLoader.resolveRootManifest` with safeguards against escaping outside the workspace.
- Add tests covering nested directory execution.

## Out of Scope
- Any change to manifest precedence beyond introducing the upward search.
- Automatic includes of the home manifest when a local one exists (still explicit-only).
