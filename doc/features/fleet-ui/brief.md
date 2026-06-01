# Feature Brief — Fleet UI

---

```yaml
---
title: "Feature Brief — Fleet UI"
subtitle: "Web interface for multi-repo fleet management with per-vessel agent harnessing"
date: 2026-05-31
status: "Draft"
author: "Fleet Lead"
locale: en
audience: "Engineering, internal early adopters, open-source contributors"
toc: true
toc-depth: 2
---
```

## Metadata

**Feature name:** Fleet UI

**Stakeholders:** Internal IT/AI early adopters · Open-source contributors

**Parent Initiative:** Standalone (within `~/fleet`, Fleet CLI + Fleet UI constitute the initiative)

**PRD Cardinality:** 1:1

---

## 1. Hypothesis

> Fleet — a CLI-first multi-repo management tool with an optional web UI and per-vessel AI agent harnessing — will reduce the friction of synchronizing 3+ projects for developers and non-technical users, increasing the share of IT/AI department developers actively using Fleet on their own machine from 1/7 (~14%) to 5/7 (~71%) by end of Q3 2026, assuming that per-vessel agent harnessing and unified fleet oversight are measurably faster and more accessible than manual git + global agent configuration workflows.

### Intent

- **Principle:** Nautical terminology (vessels, crew, flagship, muster) lowers cognitive load and creates memorable mental models for multi-repo management.
- **Decision rationale:** A web UI alongside the existing CLI maximizes accessibility — developers keep CLI power, non-technical users get visual onboarding.
- **Inherited constraint:** Fleet must remain local-first; no cloud backend or SaaS infrastructure.

---

## 2. Success Metrics

**Primary metric:**

> Increase the share of developers in the IT/AI department actively using Fleet on their own machine from 1/7 (~14%) to 5/7 (~71%), achievable via an intuitive web UI that supplements the existing CLI, relevant to validating Fleet as a viable open-source project, by end of Q3 2026.

**Secondary indicators** *(not primary, but tracked):*

- GitHub stars: target 100 within 6 months of public release
- npm weekly downloads: target 25 within 3 months of public release

---

## 3. Problem Statement

Fleet began as a private, single-maintainer repository with no community traction, making it risky to propagate within a team. Meanwhile, developers everywhere are overwhelmed by a constant influx of new AI-era tools, so any new tool must fit intuitively into existing workflows or it is ignored. Beyond any single company, developers and knowledge workers manage dozens of git repositories across disconnected contexts (work, freelance, personal finance, side projects), and the rise of AI assistants adds another layer of complexity: untargeted agent harnesses grant too much noise and permission, degrading trust and efficiency. There is no lightweight, structured way to supervise and lead an entire fleet of repositories and their AI crews from a single vantage point.

**Evidence source:** Maintainer observation (1/7 internal adoption), qualitative feedback on AI tooling fatigue, competitive analysis of multi-repo tools (missing per-vessel agent scoping).

---

## 4. Scope

**In Scope — MVP:**

- Open and browse multiple `.fleet.yml` manifests in a tabbed web UI, seeing per-vessel git status at a glance.
- Run fleet-wide operations (checkout, update, push, muster crew) from the UI with live progress logs.
- Start/stop individual vessels (sail/anchor) with a single click/toggle, without opening a terminal.
- Acquire new vessels (from remote, local path, or launch new) via a guided dialog — no terminal required.
- View and manage flagship hierarchies (parent-child vessel relationships) in a tree or filtered view.

**Non-Goals:**

- **No cloud / SaaS backend** — Fleet UI runs locally, reads local filesystem. No hosted service, no user accounts, no server-side fleet state.
- **No multi-user collaboration or team permissions** — Each account manages its own fleets independently, even on shared machines.
- **No built-in code editor or IDE features** — Vessels can be opened in external editors/terminals, but Fleet UI does not edit files.
- **No CI/CD pipeline orchestration** — Fleet manages local repo state, not remote build/test/deploy pipelines.
- **No per-vessel AI crew asset configuration via UI** — Crew muster is triggered from the UI, but editing individual agent skills/commands per vessel remains CLI-only for MVP.

---

## 5. Users & Jobs

| Segment | Job Story | Pain |
|---------|-----------|------|
| **Solo Developer / Builder** | When I switch between my work, freelance, and personal projects, I want to see all my repos' statuses in one view so that I don't waste time checking each one manually. | Context switching, manual overhead |
| **AI-Assisted Developer** | When I work on a feature branch, I want my agent skills and commands to stay in a separate crew repo so that I don't pollute my feature branch with AI config changes. | Branch pollution, context switching |
| **Non-Technical Captain** (e.g., content manager, designer) | When I need to set up a new project, I want to acquire and launch it through a visual interface so that I don't have to use the terminal or ask a developer for help. | Terminal dependency, barrier to entry |

---

## 6. Assumptions & Risks

| Assumption | Validation | Risk if wrong | Authority |
|-----------|------------|---------------|-----------|
| Developers with 3+ repos will prefer Fleet's unified overview over manual git workflows. | Internal adoption metric (1/7 → 5/7) by end of Q3 2026. | Tool fails to displace existing habits; adoption stalls. | Feature Lead |
| Per-vessel agent harnessing (separate crew repo) reduces branch pollution enough to be compelling. | Qualitative feedback from IT/AI developers on crew workflow. | Users keep using global agent configs; crew feature is ignored. | Feature Lead |
| Non-technical users can successfully acquire vessels via the UI without terminal help. | Usability test with 2–3 non-technical users attempting vessel acquisition. | UI complexity leaks through; non-technical audience is lost. | Feature Lead |

---

## 7. IA Scoring Evidence

| Dimension | Evidence from this brief |
|-----------|--------------------------|
| Reach & Revenue | Fleet targets any developer or knowledge worker managing 3+ repos; open-source model with no direct revenue, but ecosystem growth drives adoption. |
| Trust Deepening | Per-vessel agent harnessing reduces noise and over-permissioning, increasing trust in AI-assisted workflows. |
| RI Alignment | N/A — personal open-source project, not a consulting or intelligence-layer role. |
| Tempo | AI tooling saturation creates urgency; Fleet must establish mindshare before larger players dominate multi-repo agent management. |
| Strategic Enablement | Success unblocks Devbox-server integration and positions Fleet as the standard multi-repo + agent harness tool. |
| Data Moat | Fleet usage generates anonymizable manifest patterns and agent skill adoption data (if opted in). |
| Readiness | CLI is production-ready; web UI MVP is the primary gap; no external dependencies blocking development. |

---

## 8. PRD Cardinality

**Declared cardinality:** 1:1

One PRD will specify the technical implementation of the Fleet UI, covering the web frontend layer, its contract with the existing CLI, data model for fleet state, and rollout plan.

---

## 9. Dependencies & Timeline

**Dependencies:** None external — all work is self-contained in `~/fleet`.

**Milestones:**

- Design complete: mid-June 2026
- Engineering start: late June 2026
- Internal beta: late July 2026
- Metric review: end of September 2026

---

## 10. Appendix

- UI Design & Interaction Specification: `tmp/fleet-ui.md`
- Fleet CLI repository: `~/fleet` (this repo)
- Related decisions / ADRs: (to be added as they arise)

---

## Definition of Ready

**Scoring gate:**

- [x] Parent Initiative linked (standalone declared)
- [x] Hypothesis follows the formula and is falsifiable
- [x] Primary metric has baseline, target, mechanism, deadline
- [ ] If a guardrail is named, it has a threshold and a consequence (no guardrail declared)
- [x] Problem statement anchored to the primary metric gap
- [x] Non-goals close specific known misunderstandings
- [x] IA Scoring Evidence row filled for all 7 dimensions
- [x] PRD cardinality declared

**Engineering gate:**

- [x] Users & Jobs: 1–3 segments with Job Stories
- [x] Assumptions: each has a validation plan and an authority level
- [x] Dependencies and milestones named
- [ ] If 1:1 or 1:n cardinality: PRDs linked or scheduled
