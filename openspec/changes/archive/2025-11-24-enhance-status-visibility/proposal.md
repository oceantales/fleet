# Proposal: Enhance fleet status visibility

## Problem
`fleet status` currently prints every vessel with minimal formatting, so repo lists get noisy and it is hard to spot the vessels that actually need attention or that diverged from the shared base (`origin/main`). The command also lacks cues around rebase readiness and offers no terminal-friendly styling.

## Desired Outcome
Introduce opt-in controls and clearer formatting so `fleet status` highlights only actionable vessels by default, adds a verbose flag to show everything, indicates vessels that need a rebase, and formats lines with bold repo names plus status colors that respect common terminal conventions (including `NO_COLOR`).

## Scope
- CLI options for verbosity filtering and rebase hints.
- Updated status computation logic (dirty, branch divergence from origin, ancestor checks).
- Output formatting helpers (bold names, color-coded state, fallbacks for monochrome).

## Out of Scope
- Fetching remotes implicitly (user instruction assumes fetch already ran).
- Altering other commands (`update`, `checkout`) or manifest schema.
- Persisting status history or per-vessel config.
