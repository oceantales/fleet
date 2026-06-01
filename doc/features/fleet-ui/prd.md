# PRD — Fleet UI

---

```yaml
---
title: "PRD — Fleet UI"
subtitle: "Technical implementation spec for the Fleet web interface"
date: 2026-05-31
status: "Draft"
author: "Fleet Lead"
locale: en
audience: "Engineering, open-source contributors"
toc: true
toc-depth: 2
---
```

## Reading Guide

This PRD specifies the **technical implementation** of the Fleet UI. For
strategic context, hypothesis, problem, business metric, user segments, and
inherited intent see the Feature Brief; this PRD references the brief and does
not repeat it.

**Hierarchy:**

```
Feature Brief: doc/features/fleet-ui/brief.md
       ↓
**This PRD**
       ↓
Sprint tickets / Feature Spec
```

---

## Metadata

**Feature:** Fleet UI

**Parent Feature Brief:** [doc/features/fleet-ui/brief.md](doc/features/fleet-ui/brief.md)

**PRD scope sentence:** The web frontend layer that renders fleet state, exposes CLI commands as interactive controls, and persists user preferences and operation logs locally.

**Cardinality:** 1:1

**Stakeholders:** Fleet Lead (tech owner) · Internal IT/AI early adopters (feedback)

---

## 1. Overview

The Fleet UI is a local-first web application served from the user's machine. It
spawns the existing Fleet CLI as child processes, consumes structured JSON
output, and renders an interactive dashboard for browsing fleets, running
fleet-wide operations, and toggling vessel lifecycle states. No cloud backend or
SaaS infrastructure is introduced.

**Why now (Tempo driver):** The CLI is production-ready; an intuitive web UI is
the remaining blocker for internal adoption (1/7 → 5/7) and public release.

---

## 2. Execution-Level Metrics

- **Status refresh P95:** < 500 ms per fleet of ≤ 20 vessels. Measured from UI
  trigger to JSON payload rendered. *TBD: Calibrate against current `fleet
  status --json` performance on typical hardware — Owner: Fleet Lead — Due:
  before Sprint 1.*
- **CLI command failure rate:** < 2% of UI-triggered commands return non-zero
  exit codes (excluding expected failures such as dirty vessels during update).
- **UI time-to-interactive:** < 2 s from opening the app to the first fleet tab
  rendered.

---

## 3. Functional Requirements

### 3.1 Fleet Tab Management

- The UI maintains a list of open fleet tabs. Each tab references one
  `.fleet.yml` manifest path.
- Only one tab is active at a time; inactive tabs pause status polling.
- Tabs can be opened (file picker), closed (removes from UI session only), and
  reordered.
- On startup, the UI restores previously open tabs from persisted preferences.

### 3.2 Vessel List & Status Rendering

- The active tab's vessel list is built from the CLI's resolved `vessels`
  array.
- Each row displays: name, branch, git status icon (● Clean, ✕ Dirty, ▲ Ahead,
  ▼ Behind, ◌ Missing, ? Unknown, ⚠ Conflict), flagship badge (if applicable),
  and action buttons.
- Status is refreshed every 5–10 s for the active tab; background tabs pause.
- The UI caches status results per vessel with a TTL to reduce redundant git
  calls.

### 3.3 Fleet-Wide Operations

- Toolbar buttons trigger CLI commands scoped to the active fleet:
  `fleet checkout`, `fleet update`, `fleet push`, `fleet crew muster`.
- Each operation opens a collapsible log panel that streams stdout/stderr in
  real time.
- Operations that affect multiple vessels show per-vessel progress rows.
- The UI prevents concurrent operations on the same vessel (e.g., disable
  "Update" while "Commission" is running).

### 3.4 Per-Vessel Lifecycle Toggle

- Each vessel row exposes a **Sail / Anchor** toggle if the vessel has
  `scripts.start` / `scripts.stop` (or default `bin/start` / `bin/stop`).
- Clicking the toggle spawns `fleet vessel [name] sail` or `anchor`; the UI
  polls `fleet vessel [name] status` (or equivalent planned command) to confirm
  state transition.
- A **Commission** button runs `fleet vessel [name] commission` and shows a
  spinner until the bootstrap script completes.

### 3.5 Acquire Vessel Dialog

- A guided dialog supports all three `fleet acquire` modes: remote/local path,
  launch new, and include sub-fleet.
- Input validation is performed client-side (e.g., URL format, required fields);
  the CLI performs the final validation on execution.
- A confirmation step previews the vessel name, target path, and selected flags
  before invoking the CLI.

### 3.6 Flagship Hierarchy View

- An optional tree mode groups vessels by their `flagship` chain.
- Top-level flagships show a 🚩 badge; subordinates are indented.
- Clicking a flagship name filters the list to that flagship's squadron.
- The hierarchy is sourced from `config.hierarchy.chainOf()` and
  `config.hierarchy.squadronOf()`.

---

## 4. Data Model

### 4.1 New or Changed Entities

**`FleetTab`** (new):

```
manifestPath     string   absolute path to .fleet.yml
displayName      string   derived from manifest directory or includes name
isActive         boolean  whether this tab is currently in focus
lastRefreshedAt  number   timestamp of last successful status poll
```

**`VesselView`** (UI overlay on CLI vessel object):

```
vessel           object   full vessel data from CLI (name, remote, target, branch, crew, scripts, flagship, etc.)
computedStatus   enum     clean | dirty | ahead | behind | missing | unknown | conflict | up-to-date
expanded         boolean  whether the row's detail panel is open
selected         boolean  for bulk actions
```

**`OperationLog`** (new):

```
id               uuid     unique identifier for the operation
command          string   CLI command invoked (e.g., "fleet update")
args             string[] arguments passed
stdout           string[] line-by-line stdout output
stderr           string[] line-by-line stderr output
exitCode         number   null if still running
startedAt        number   timestamp
endedAt          number   timestamp (null if running)
```

**`UiPreferences`** (new):

```
openTabs         FleetTab[] persisted across sessions
pollingInterval  number   default 5000 ms
defaultFlags     object   user-overridden CLI flags per command
theme            string   auto | light | dark
```

### 4.2 Consistency Rules

- The UI **never** writes to `.fleet.yml` directly. All manifest mutations go
  through CLI commands (`fleet acquire`, `fleet abandon`, `fleet reanchor`,
  `fleet transfer`).
- `OperationLog` entries are append-only; old entries may be truncated after a
  configurable retention limit.
- `VesselView.computedStatus` is derived from CLI output, not independently
  computed from filesystem state.

### 4.3 Migration

Greenfield — no existing UI data to migrate. Preferences and logs start empty
on first run.

---

## 5. Integration Points & API Contracts

### 5.1 Fleet CLI

- **Direction:** Outbound (UI spawns CLI)
- **Contract:** CLI commands accept a `--json` flag and emit structured JSON on
  stdout. The UI parses stdout; stderr is streamed to the operation log. Exit
  codes: `0` = success, non-zero = failure.
- **Error handling:** Non-zero exit codes surface as error toasts or red
  indicators in the operation log. The UI does not retry automatically.
- **Versioning:** The UI requires a CLI version that supports `--json` output.
  If the installed CLI is older, the UI shows a compatibility warning.

### 5.2 Local Filesystem

- **Direction:** Bidirectional
- **Contract:** The UI reads `.fleet.yml` manifests and vessel target
  directories via the CLI (`fleet status`). File-manager and terminal
  integrations open paths via OS-specific APIs (e.g., `xdg-open`, `open`).
- **Error handling:** Missing files or permissions errors are surfaced in the
  UI with actionable messages (e.g., "Directory not found — run Checkout").

### 5.3 Git (via CLI)

- **Direction:** Outbound
- **Contract:** All git operations are mediated by the CLI. The UI does not
  invoke `git` directly.

---

## 6. Acceptance Criteria

| # | Scenario | Given | When | Then |
|---|----------|-------|------|------|
| 1 | Open fleet in new tab | A `.fleet.yml` exists at `~/work/.fleet.yml` with 5 vessels | User clicks "Open Fleet" and selects the file | A new tab labeled "work" appears, listing all 5 vessels with current git status icons (●, ✕, ▲, etc.) |
| 2 | Update fleet with progress | The active fleet has 5 vessels; 2 are "Behind" and 3 are "Clean" | User clicks "Update Fleet" | A progress log panel opens; the 2 "Behind" vessels show "Updating…" then transition to "Clean"; the 3 "Clean" vessels show "Skipped" |
| 3 | Sail a vessel | A vessel named "web" has a `bin/start` script and is currently "Anchored" | User clicks the "Sail" toggle on the web vessel row | The status icon changes to ⛵, the button label changes to "Anchor", and the operation log streams the `bin/start` stdout |
| 4 | Acquire vessel from remote | User is viewing an active fleet | User opens "Acquire Vessel", enters `https://github.com/org/repo.git`, checks "Clone now", and confirms | A new vessel row appears with status "Missing"; after clone completes, status transitions to "Clean" and the operation log shows `git clone` output |
| 5 | View flagship hierarchy | The fleet has "api" (flagship) with subordinates "web" and "mobile" | User toggles "Hierarchy view" | The vessel list renders as a tree: "api" 🚩 with "web" and "mobile" indented beneath; clicking "api" expands/collapses its squadron |

---

## 7. Rollout & Monitoring

### 7.1 Rollout Strategy

**Phased internal rollout:**

1. **Internal alpha** (late June 2026): Ship to the single internal adopter
   (1/7) for dogfooding and CLI `--json` schema validation.
2. **Internal beta** (late July 2026): Roll out to the full IT/AI department.
   Collect feedback for 2 weeks.
3. **Code review complete** (mid-August 2026): Full codebase security and
   quality review gates public release.
4. **Public release** (September 2026): Publish to npm and GitHub; announce
   to open-source channels.

### 7.2 Monitoring

- **Performance:** Track P95 status refresh latency via browser DevTools or
  simple `performance.now()` logging in the UI.
- **Reliability:** Track CLI command failure rate by recording exit codes in
  `OperationLog`.
- **Adoption:** Manual headcount check against the Feature Brief primary metric
  (1/7 → 5/7).

### 7.3 Rollback Plan

- **UI regression:** Revert to the previous UI build. The UI is stateless
  (aside from preferences and logs); no data migration is needed.
- **CLI regression:** Revert to the previous `@oceantales/fleet` CLI version.
- **No feature flags** required — this is a local tool; users control updates.

---

## 8. Risks

| Risk | Likelihood / Impact | Mitigation | Owner |
|------|---------------------|------------|-------|
| JSON schema drift between CLI and UI | High / High | Document schemas in PRD appendix; add integration tests that assert CLI `--json` output matches expected shape | Fleet Lead |
| Large fleet performance (>50 vessels) | Med / High | Lazy-load off-screen vessels; debounce rapid actions; cache status with TTL | Fleet Lead |
| Cross-platform spawn differences (Windows, NixOS, Debian, ArchLinux, macOS) | Med / Med | Test on all target platforms before public release; `execa` is already a dependency and handles most cross-platform edge cases | Fleet Lead |

---

## 9. Open Questions (TBDs)

- **TBD (Fleet Lead):** Define stable JSON output schema for all CLI commands
  consumed by UI — Due: before Sprint 1
- **TBD (Fleet Lead):** Evaluate OpenTUI integration (local server approach)
  vs. SDK approach (programmatic API) for future TUI support — Due: after MVP
  beta

---

## 10. Appendix

- UI Design & Interaction Specification: `tmp/fleet-ui.md`
- Feature Brief: `doc/features/fleet-ui/brief.md`
- Fleet CLI source: `src/cli.js`, `src/lib/config.js`
- Related ADRs: (to be added)

---

## Definition of Ready

Before sprint planning consumes this PRD, confirm:

- [x] Parent Feature Brief is in Ready state
- [x] Execution metrics named with thresholds (or marked TBD with owner)
- [x] Functional requirements cover every scope bullet in the brief
- [x] Data model migration strategy stated (greenfield)
- [x] Integration contracts identified for each external system
- [x] ≥ 3 acceptance criteria written in Given/When/Then form
- [x] Rollout strategy and rollback plan stated
- [x] Technical risks (2–3) have named owners and mitigations
- [x] All TBDs have owner and decision deadline
