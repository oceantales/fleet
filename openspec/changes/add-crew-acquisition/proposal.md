## Why
Users want to configure crew (agent files) when acquiring new vessels or declaring an existing vessel as crew source. This streamlines the workflow of setting up agents for new projects.

## What Changes
- Add `--crew` flag to `fleet acquire --launch` to configure acquired vessel as crew source
- Add `fleet crew source <vessel>` command to declare an existing vessel as crew source
- Support using a fleet vessel as crew source (e.g., `~/f/agents` for `~/f` fleet)

## Impact
- Affected specs: `fleet` (crew acquisition)
- Affected code: `src/commands/acquire.js`, `src/commands/crew.js`
