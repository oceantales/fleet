## Context

Crew path normalization already converts scalar values to one-element arrays, and muster already loops over source arrays. The incomplete contract is spread across configuration loading, fleet/vessel merging, conventional app overlays, target claiming, crew-state inspection, and documentation. Current resolution places vessel paths before fleet paths and muster lets the first candidate claim a target, which produces first-source-wins behavior. Vessel-level plugin paths are normalized but dropped while assembling the vessel crew object.

Muster currently infers `apps/<vessel>/agents|commands|skills|plugins` and `apps/<vessel>/AGENTS.md` for a single crew root, but status does not use that inference and crew init still writes the inferred values into every vessel. Fleet-level `agents_md` also serves three different roles: identifying a crew root, enabling config composition, and falling back as the document symlinked into vessels. The fallback role is incorrect for the conventional model; only an app-specific AGENTS file belongs in an ordinary vessel.

## Goals / Non-Goals

**Goals:**

- Preserve normalized source order from manifests through effective crew resolution.
- Interleave each crew repo's global directory and conventional vessel overlay, then apply explicit vessel sources, with later candidates winning target collisions.
- Apply identical layering rules to agents, commands, skills, and plugins.
- Select one app-specific AGENTS file consistently for muster and status without a crew-root fallback.
- Detect configuration that exactly repeats derived conventions and guide users to remove it.
- Make intentional shadowing observable without treating it as an error.

**Non-Goals:**

- Discovering or acquiring repositories referenced by crew paths.
- Merging the contents of multiple `AGENTS.md` or `CLAUDE.md` files.
- Changing included-manifest ownership of fleet crew configuration.
- Defining new precedence among files within one source directory.
- Adding UI controls for crew layers.
- Automatically editing existing manifests to remove redundant keys.

## Decisions

### Preserve scalar-or-array normalization

`normalizeCrewPathList` remains the schema boundary for all four source kinds. A scalar remains shorthand for a one-entry array; no deprecation warning is added because the shorthand is unambiguous and useful for simple fleets.

Alternative considered: require arrays universally. This creates migration work without improving behavior.

### Expand each configured directory source as one crew-repo layer

For each fleet-level `agents`, `commands`, `skills`, or `plugins` source, Fleet treats the source's parent as that kind's crew-repo root and produces up to two effective directories in place: the configured source, then `<root>/apps/<vessel>/<kind>` when that directory exists. Multiple repositories are interleaved in declaration order. For example, two skill sources produce `[hub/skills, hub/apps/api/skills, fleet/skills, fleet/apps/api/skills]`.

Explicit vessel-level directories follow all derived fleet layers. Exact duplicate paths are deduplicated while preserving their last effective position. This means later crew repos override earlier crew repos, each repo's app overlay overrides its own root assets, and explicit vessel config remains most specific.

Alternative considered: preserve first-source-wins to minimize code changes. This makes the natural `[shared, specific]` configuration read backwards and was rejected during intake.

Alternative considered: place every root directory before every app directory. That lets an app overlay from an earlier shared hub override the global layer of a later fleet-specific repo and breaks the intended repo-level ordering.

### Separate AGENTS.md root anchoring from vessel document selection

Fleet derives an ordered crew-root list primarily from fleet-level `agents` source parents, appending the parent of fleet-level `agents_md` when it identifies an additional root. The `agents_md` value remains available as a crew-root/config-composition anchor, but its root file is never inherited as a vessel document.

An explicit vessel `agents_md` remains authoritative. Otherwise Fleet searches `<crew-root>/apps/<vessel>/AGENTS.md` from last root to first and selects the last existing candidate. If none exists, ordinary muster does not create an AGENTS.md symlink or fall back to a root document. `--fit-out` creates the app-specific file in the last crew root and selects it. Host-block injection may select the corresponding `AGENTS.<host>.md`; the effective resolver exposes that selected source to status as well as muster.

Alternative considered: merge multiple AGENTS documents. Existing block injection already owns composition, while filesystem symlinks require one source; content merging is a separate capability.

### Resolve collisions by provisioned target

Muster selects candidates by their final target path. For agents and commands this includes assistant routing and the normalized Markdown filename; for skills and plugins it includes the assistant and child-directory name. A later source candidate replaces an earlier candidate for the same target. Selection happens before symlink writes so output is deterministic and each target is written once.

Same-source filename conflicts, such as a universal and assistant-suffixed file mapping to one target, remain outside this change.

Alternative considered: fail on collisions. Overrides are a core use case for fleet-specific layers, so errors would defeat the feature.

### Summarize overrides during muster

When candidate selection replaces a target from an earlier source directory, muster emits a concise override line identifying the vessel, target, previous source, and winning source. No message is emitted when no collision occurs, and intentional overrides do not affect the command exit status.

Alternative considered: silently apply precedence. This obscures accidental shadowing and makes dry-run review less useful.

### Centralize convention resolution and redundancy analysis

A shared resolver produces the effective directory layers and AGENTS source for both muster and `status --crew`. It also compares each explicitly configured vessel key with the conventional value that would apply if that key were omitted. A key is redundant only when its entire normalized value exactly matches the derived convention; a list containing custom entries is not partially redundant because removing one entry would suppress automatic derivation for that key.

`fleet status` always emits one aggregated cleanup notice when redundancies exist. `fleet crew muster` emits the same aggregated notice once before provisioning. Notices list affected vessels and keys but never rewrite the manifest. `fleet crew init` no longer writes conventional vessel keys for new scaffolds.

Alternative considered: warn once per vessel. Real fleets can contain dozens of repetitions, so per-vessel warnings obscure actionable command output.

### Discover all crew vessels for operation ordering

Checkout and update derive every distinct crew root from configured directory sources and prioritize matching vessels before dependent vessels. This preserves the existing reason for special crew-vessel ordering while extending it beyond the single root formerly inferred from `agents_md`.

### Keep path safety at the existing manifest boundary

The change does not add shell interpolation or new path expansion. Existing manifest parsing, path resolution, missing-source warnings, and protected-target handling remain authoritative. Implementation and review use the `code-security` skill because manifest-controlled paths reach filesystem operations.

## Risks / Trade-offs

- **Existing colliding arrays change winners** -> Call out the behavior in release notes and add regression tests that pin the new order.
- **Removing root AGENTS fallback can leave a vessel without AGENTS.md** -> Document the app-specific convention, report missing explicit sources normally, and offer `muster --fit-out` for deliberate stub creation.
- **Override output becomes noisy in heavily layered fleets** -> Emit output only for actual target collisions and keep each collision to one concise line.
- **Redundancy diagnostics can be noisy in legacy manifests** -> Aggregate findings into one cleanup block and never auto-edit user configuration.
- **Inferring roots from source parents assumes the documented `<root>/<kind>` layout** -> Apply app overlays only to configured kind sources and retain explicit vessel paths for non-conventional layouts.
- **Candidate planning may duplicate four distribution paths** -> Share only the smallest target-selection helper; keep asset-specific discovery and routing readable.
- **The older `add-crew-config` change is complete but unarchived** -> Keep this capability self-contained and note the relationship; archive changes in dependency order before implementation review is finalized.
