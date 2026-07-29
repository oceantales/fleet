# Fleet UI v2 — The Archipelago

Design concept. Supersedes the five v1 wireframe directions
(`wireframes/01-chart-room` … `05-abyss`) with a single new metaphor, chosen
for overview-first clarity over decorative variety.

---

## 1. Metaphor

One fleet = one ocean. Branches are land:

- **`main`** is the **mainland** — always present, always the largest fixed
  landmass, anchoring the composition on one side of the frame.
- **Every other branch** is an **island**. Island size scales with **diff
  size vs. `origin/main`** (files touched + magnitude of changed lines) — a
  stale one-line branch is a sandbar; a long-lived feature branch with a
  sprawling diff is a proper island. Island *shape* is procedurally varied,
  seeded from the branch name, so no two branches render as the same blob.
- **Vessels are repos.** Each vessel belongs to whichever branch-land it's
  currently checked out on, and moors, drifts, or sails near that land
  according to its git state.

The whole scene is a **single glance status board**: land layout tells you
branch topology, water tells you git state, ship tells you activity and
process state. Nothing needs to be read as text unless you click in.

## 2. Visual system

**Palette** — restrained but not monochrome: several tones of **blue** (sea,
depth-graded) and **grey/graphite** (land, ships), on a **broken white**
ground (sky, and reused as ocean foam / highlight, never pure `#fff`). Two
reserved accents, used sparingly and never for decoration:

- **Amber/gold** — lights on a running vessel.
- **Coral/rust** — conflict or alert state only.

No gradients-as-glow, no drop shadows, no blur. Flat fills, clean edges, thin
outline strokes where land meets water. Illustration, not skeuomorphism —
think flat travel-poster map, not a rendered 3D ocean.

**Typography** — humanist serif for the one big label (fleet/ocean name, the
"title" of the scene), clean geometric sans for everything else: vessel
labels, tooltips, modal content, toolbar. The serif gives the scene warmth
without leaking into the UI chrome, which stays quiet and neutral.

**Vessels** — one uniform ship silhouette at one size for every vessel. All
variation is state-driven (position, sail, lights), never decorative —
keeps the water scannable at a glance even with 20+ vessels.

## 3. Spatial grammar

Three independent visual channels, layered on the same vessel:

### a. Distance from shore — working-tree cleanliness

- **Clean** → moored at port, touching the land edge.
- **Dirty** → drifted out to sea; distance scales with diff size of the
  uncommitted change (files touched + magnitude of changed lines, same
  metric family as island sizing). A one-line tweak sits just off the dock;
  a sprawling half-finished refactor drifts toward the horizon.

### b. Water condition — sync state vs. remote

Layered on top of (a), independent of shore distance:

- **Ahead** → vessel sits at the harbor mouth, prow turned outward, loaded
  and ready to depart (has something to push).
- **Behind** → a low fog bank drawn between vessel and shore (remote has
  moved on without it; needs to pull).
- **Diverged / conflict** → choppy water texture around the hull in
  **coral/rust**, the one place color deviates from blue/grey.
- **Unknown** (no upstream) → vessel rendered slightly hazy/desaturated.

### c. Special silhouettes — existence state

- **Missing** (target dir absent) → no ship at all; a dashed ghost outline
  sits at the empty mooring slot.

These three channels combine freely — e.g. a vessel can be far from shore
(dirty) *and* fogged (behind) *and* choppy (conflict) at once, exactly
mirroring real git state.

## 4. Activity & lifecycle

- **Sail up + moving** — any commit in the last 7 days (any branch). Subtle
  looping animation: gentle bob + a thin wake/ripple trail behind the hull.
  Communicates "alive," not urgency.
- **Sail down + anchored** — no recent activity. A simple anchor glyph drawn
  in the water beside the hull, vessel static.
- **Lights on** — the vessel (or its dev process / OpenCode Web session) is
  currently running. A few small amber dots (portholes), flat fill, no
  glow/bloom.
- **Lights off** — not running. Hull rendered in dark graphite, no amber
  present at all.

Sail state and lights state are independent (a vessel can be anchored with
lights on — an idle-but-running dev server).

## 5. Flagship hierarchy

**Archipelago clustering.** A flagship's island is the largest in a tight
cluster; its subordinates render as smaller islets in the same stretch of
water, grouped by proximity only — no drawn bridges/causeways. Reads as "this
little group of land belongs together" without extra linework competing with
the water detail.

## 6. Fleet switching

No tabs. A single small **globe icon**, top-right corner, opens a switcher
to change which fleet's ocean is currently rendered. The main canvas always
shows exactly one ocean at a time — keeps the "one glance, one fleet" promise
of the overview principle.

## 7. Interaction model

- **Hover** → lightweight tooltip: vessel name, branch, one-line status.
  No modal, no navigation — just enough to confirm what you're looking at.
- **Click** → modal overlay, map dims behind it. Full vessel detail (git
  status detail, branch, flagship badge if any) plus actions (sail/anchor
  toggle, commission, open in editor/terminal). Matches "overview by
  default, detail only on demand."

## 8. Chrome

Kept minimal on purpose, so the water/land composition stays the dominant
visual:

- Slim top bar: fleet-wide ops (checkout · update · push · muster), icon +
  label, no persistent toolbar chrome competing with the map.
- Top-right corner: **globe icon** (fleet/ocean switcher) next to a **+
  icon** (acquire vessel). Acquire opens straight into the guided dialog —
  no horizon sail-in animation; the new vessel simply appears at its
  mooring once acquisition completes.
- No permanent legend on-canvas — a small "?" affordance reveals the state
  legend on demand for new users, then gets out of the way.

## 9. Canvas behavior

Auto-fit by default — the whole ocean is visible on load, no scrolling
required for typical fleets. Pan and zoom are always available (not gated
behind a vessel-count threshold), so a big fleet or a deliberately close
look at one cluster is one scroll/drag away at any time.

---

## Confirmed decisions

1. **Canvas:** auto-fit on load, pan/zoom always available.
2. **Acquire vessel:** `+` icon beside the globe switcher, opens the guided
   dialog directly — no map animation.
3. **Dirty-distance metric:** diff size (files + changed-line magnitude),
   confirmed.
4. **Island shape:** procedurally varied, seeded per branch name; size
   driven by diff size vs. `origin/main`.

Next: scaffold a clickable wireframe (`wireframes/06-archipelago/`) matching
this spec.
