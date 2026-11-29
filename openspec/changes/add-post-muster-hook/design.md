## Context

`scripts` (`bootstrap`, `start`, `stop`) is the existing convention for configurable commands. Manifest-level `scripts` are defaults inherited by every vessel. `musterVessels` is called by `fleet crew muster` only; `checkout --muster` and `acquire --checkout --muster` call `musterVessel` per cloned vessel.

## Goals / Non-Goals

**Goals:** one run per command, one code path for all three commands, no code execution from included manifests.

**Non-Goals:** see the proposal.

## Decisions

**Place the hook under `crew.hooks`.** Alternative: `scripts.post_muster`. Rejected because `scripts` are inherited by every vessel while this hook belongs to the run, and because older versions reject a manifest with an unknown `scripts` key.

**Reuse the value format of `scripts`.** A string runs in a shell, an array is one command with its arguments. Alternative: a list of commands. Rejected because the same array would mean different things in two places.

**Only the root manifest's hook runs.** Alternative: run every manifest's hook. Rejected because an include may belong to another organization, and everyone who can push to it could then execute code on the machine. A skipped hook is reported, so its absence is not a mystery.

**A failing hook does not undo or hide the distribution.** Fleet prints the summary, reports the failure on stderr and exits 1. Alternative: warn only. Rejected because scripts and CI would not notice.

**Run on partial musters too.** Alternative: only without a scope. Rejected because a newly set-up machine could miss the hook. Hooks therefore need to be safe to repeat.

**The CLI runs the hook, not `musterVessels`.** The CLI knows when a command is done; the mustering functions stay free of process execution. `checkoutVessels` returns how many vessels it mustered, so a checkout that mustered nothing runs no hook.

## Risks / Trade-offs

- A hook executes code from the root manifest → same trust as `scripts`, but it runs without being asked for by name. Documented.
- The root is whichever manifest Fleet discovers from the working directory → running Fleet inside an included fleet makes that manifest the root and runs its hook. Documented.
- Hooks must tolerate repeated runs → documented as a requirement on the hook.
