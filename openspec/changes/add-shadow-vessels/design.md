## Context

Fleet currently loads every vessel into one canonical collection and `fleet status` scopes that collection before inspecting repositories and formatting grouped output. The `--all` flag controls attention filtering after inspection; it is not a visibility or lifecycle flag. Planned UI concepts likewise assume that every vessel appears in the main register.

Shadow vessels must remain ordinary fleet members for operations while being absent from routine overview surfaces. The metaphor is that a shadow follows the fleet body: hiding the shadow must never detach it from checkout, update, push, muster, or direct vessel operations.

## Goals / Non-Goals

**Goals:**

- Add a validated, backward-compatible vessel classification.
- Exclude shadows from default status inspection, output, groups, and totals.
- Compose shadow visibility predictably with existing status flags and scopes.
- Define a distinct Shadow Fleet destination in the planned UI concept.

**Non-Goals:**

- Linking a shadow to a specific non-shadow vessel.
- Changing selection for any non-status command.
- Implementing the Fleet UI.
- Adding lifecycle, archival, or deletion semantics.

## Decisions

### Store a strict boolean on each vessel

The manifest loader accepts only `true`, `false`, or omission for `vessel.shadow`. Omission normalizes to `false` on the in-memory vessel. This keeps downstream selection simple and rejects ambiguous YAML strings or numeric values.

Alternative considered: support a `shadow_of` relationship. The fleet itself is the body in this model, so a parent link adds unsupported hierarchy semantics.

### Filter only the status working set

The loader continues returning every vessel in `fleet.vessels`. `reportStatus` derives a status working set after resolving the requested scope but before git, backlog, or crew inspection. Unless `withShadow` is true, it removes shadow vessels from non-vessel scopes. Aggregation and formatting therefore receive no hidden shadow entries and naturally exclude them from counts.

Alternative considered: filter in the configuration loader. This would silently remove shadows from operational commands and violate the core invariant.

### Treat an exact vessel target as explicit visibility

If the positional status argument uniquely matches a vessel name, that vessel remains in the working set even when it is a shadow. Sub-fleet names and manifest paths are collection scopes, not explicit shadow requests, so shadows in those scopes still require `--with-shadow`.

Alternative considered: always require `--with-shadow`. Explicit names already represent strong user intent and should not need a redundant flag.

### Keep shadow and attention filters independent

`--with-shadow` controls membership in the status working set. Existing `--all`, `--deep`, rebase, crew, backlog, grouping, and cleanliness rules run unchanged afterward. Consequently, a clean shadow requires `--with-shadow --all` in an unscoped report, while an attention-needing shadow appears with `--with-shadow` alone.

`--all` never implies `--with-shadow`.

Alternative considered: make `--with-shadow` print all shadows. That duplicates `--all` semantics and makes flag combinations harder to reason about.

### Document a separate Shadow Fleet register

The v3 UI concept gains a `Shadow Fleet (N)` control only when the fleet contains shadows. It navigates away from the main register to a separate register containing every shadow vessel, with clear navigation back. The concept must state that fleet-wide operations still include those vessels even while their rows are folded away.

Alternative considered: inline disclosure under the main register. A separate view better matches the archived-conversation interaction requested during intake.

### Validate manifest input at the existing boundary

No new path or command execution is introduced. Implementation and review still apply the `code-security` skill so malformed manifest values fail closed and cannot alter command selection unexpectedly.

## Risks / Trade-offs

- **A dirty shadow is invisible by default** -> This is the requested contract; document `--with-shadow` prominently and keep explicit targeting available.
- **Users may assume hidden means operationally excluded** -> State in CLI and UI documentation that shadows follow all fleet-wide operations.
- **Filtering after expensive inspection would preserve output but waste work** -> Derive the working set before git, backlog, and crew inspection and test that hidden shadows are not inspected.
- **Future UI implementation may diverge from the concept** -> Pin the separate-view behavior and count semantics in the OpenSpec now, while keeping UI code out of this implementation.
