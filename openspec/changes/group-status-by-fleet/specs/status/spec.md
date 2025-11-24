## MODIFIED Requirements
### Requirement: Status Command
The `fleet status` command SHALL summarize vessels grouped by their manifest (root fleet and included sub-fleets). By default it prints one line per fleet showing clean vs. unclean vessel counts; fleets that are entirely clean are omitted unless `-a|--all` is supplied. Fleets whose manifest is the active/root manifest or the home manifest SHALL continue to emit detailed per-vessel lines instead of aggregation; all other included manifests (regardless of path) SHALL be aggregated.

- A fleet line MUST be marked clean when all vessels in that manifest are clean/in sync (and rebase-safe when `--show-rebase` is used).
- A fleet line MUST list the vessels needing attention when any are unclean/missing/out-of-sync/rebase-needed. The line MUST avoid per-file or per-commit counts.
- When `-a|--all` is provided, clean fleet lines SHALL be shown alongside unclean ones.
- Aggregation (one-line fleet summary) SHALL apply to all included sub-fleet manifests except the active/root manifest and the home manifest.

The command MUST support a `--deep` flag that expands fleet entries into grouped sections of their vessels.

- In `--deep` mode, fleet lines appear as above followed by child lines for vessels in that fleet.
- Child vessel lines SHALL honor `-a|--all`: show all vessels when `--all` is set; otherwise only vessels needing attention.

Existing flags (`-a|--all`, `--show-rebase`) MUST continue to work in combination with grouping and `--deep`.

Fleet includes MAY provide a `name` alongside `path`; when present, status output MUST prefer the name for the fleet label (falling back to the path when missing).
