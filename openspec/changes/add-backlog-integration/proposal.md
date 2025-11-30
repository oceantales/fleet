## Why
The freight subsystem duplicates work tracking that already exists inside each vessel. Maintaining `FREIGHT.md` editors, commands, and specs has become costly, yet teams already track work in backlog.md files with the `backlog` CLI. We need a direct way to interact with those tasks from Fleet without persisting another task format, and status output should surface outstanding work in the same view we already use to decide what to work on.

## What Changes
- Remove `fleet freight:*` commands in favor of invoking the upstream `backlog` CLI inside a vessel via a new `fleet vessel` command.
- Install the `backlog.md` npm dependency so Fleet can spawn its `backlog` binary.
- Add `fleet status --backlog/--no-backlog` flags plus the `FLEET_STATUS_BACKLOG` environment switch to control whether backlog summaries render under each vessel line.
- Always append aggregated counts of open backlog items (To Do, In Progress) to vessel summary lines, respecting the above flag for detailed output.
- Update docs and help text to reflect the new `vessel` workflow and to remove freight references.

## Impact
- Specs: `fleet` (new vessel command requirement), `status` (backlog summaries and toggles).
- Code: CLI entry point, command registry, status renderer, subprocess execution helpers, and documentation.
- Dependencies: introduce runtime dependency on `backlog.md` package.
