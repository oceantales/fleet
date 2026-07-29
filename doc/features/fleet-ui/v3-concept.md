# Fleet UI v3 — The Shipping Lanes

Design concept. Supersedes v2's archipelago map (`v2-concept.md`,
`wireframes/06-poster-atlas` … `10-quiet-signal`) with a linear metaphor,
chosen for scanability at real fleet size (30–40+ vessels) over spatial
storytelling. Keeps v2's palette, ship silhouette, and interaction model;
replaces the *canvas* entirely.

The archipelago's weakness was geometric: island layout is expressive but
doesn't scale — packing 39 islands into one glance-able frame either
shrinks everything unreadable or forces panning, which breaks the "one
glance" promise. v3 trades the map for a **list**, because a list sorts,
and sorting is what makes 39 rows scannable.

---

## 1. Metaphor

One fleet = one **harbor register**, one row per vessel, alphabetical —
like a dock ledger where every ship gets its own berth line, in order.
Each row is that vessel's **shipping lane**: a horizontal trip from home
port out to wherever the vessel currently sits. All lanes share the same
home port, so they all start at the same left edge — only their length and
the vessel's position along them differ, and that difference *is* the
git state.

- **`main`** is every vessel's **home port** — a small dot at the left end
  of every lane, vertically stacked into a single column. It's the one
  fixed point every row shares.
- **A non-`main` branch** is a **way station** roughly mid-lane — only
  vessels checked out elsewhere get one.
- **The vessel** is a ship silhouette floating above its lane, never
  touching the water. Horizontal position along the lane encodes sync
  state; the ship never leaves its row.

## 2. Layout grammar

- One row per vessel. Rows sorted **alphabetically**, fixed row height,
  no clustering, no flagship archipelago groupings (that hierarchy still
  exists — see §6 — it just isn't spatial here; a small badge next to the
  name is enough).
- A **label column** on the left holds the vessel name, right-aligned,
  ending just before the home-port dot. This is the one thing that never
  moves — you can always find a vessel by scanning down the same column,
  regardless of what its lane is doing.
- **All lanes start left-aligned** at the same x — the home-port dot column
  lines up into a continuous faint vertical guide down the whole page, the
  one fixed reference every row shares (visually, this is what "mainland"
  was in v2: now a coastline running down the *left edge* instead of
  around the map).
- **Lane length varies.** A vessel that never left `main` has a lane that's
  barely there — a stub at the dot. A vessel out on another branch has a
  lane that runs out to (and a bit past) its way station. Length is a
  direct reading of "how far from home is this vessel," before you've
  parsed a single glyph.

## 3. Stations & horizontal position

Two kinds of station, same rule applied twice.

### a. Home-port station (every row)

Sits at the fixed left x. If the vessel is checked out on `main` **and**
in sync with `origin/main`, it floats directly above the dot — dead
center, nothing to report.

### b. Way station (only rows checked out elsewhere)

A second dot placed at a fixed x roughly mid-page — the same x for every
row that has one, so way stations also line up into their own faint
vertical guide (a second coastline, this one floating mid-lane rather than
at the edge). The lane is drawn from the home-port dot out to (at least)
this point.

### c. The offset rule (applies at whichever station is current)

- **Behind** the station's remote (no ahead) → vessel sits **left** of
  the dot, still above the lane.
- **Ahead** of the station's remote (own commits on top, no behind) →
  vessel sits **right** of the dot.
- **Diverged** (both ahead and behind) → net position uses `ahead − behind`
  (log-scaled, see below), so the ship leans toward whichever is larger —
  but see §3d, position alone would hide the divergence in a near-even
  case, so it gets a second signal too.
- **In sync** → no offset, directly above the dot.

Offset magnitude scales with commit count, but linearly would either make
a 2-commit lead invisible or a 2000-commit one run off the page (both
happen in the reference fleet — see `harbor-master-index`, behind 2175).
So it's **log-scaled and capped**:

```
dx = sign(ahead − behind) × (BASE + SCALE × log2(1 + |ahead − behind|))
dx = clamp(dx, −MAX, +MAX)
```

`BASE` gives even a 1-commit difference a visible nudge; the cap keeps a
wildly diverged branch from wrecking the row's readability — past the
cap, position has already communicated "far," exact magnitude moves to
the tooltip.

### d. Divergence needs a second signal

Ahead 7 / behind 137 nets to "left" — same net direction as pure-behind-2.
Position alone can't distinguish "slightly behind" from "diverged and
messy," and that's exactly the case that most wants a flag. So: **whenever
both ahead and behind are nonzero**, the mooring tether (§4) renders in
**coral/rust**, the same reserved alert color v2 used for conflict water.
Pure ahead-only or behind-only keeps the neutral graphite tether — no
alert, just position.

## 4. Vertical grammar

**Vessels are always the same height above their lane — constant across
every row, regardless of state.** This is the one invariant that makes 39
rows read as one system instead of 39 little dioramas. What varies instead
is a thin **mooring tether** — a vertical stem dropping from the ship's
keel straight down to whatever point on the lane sits beneath its current
horizontal position:

- **Clean** working tree → a straight tether.
- **Dirty** → the tether renders as a short zigzag instead of a straight
  line (amplitude ~scaling with diff size, capped small — a big rewrite
  and a two-line tweak both stay legible at this row height, they just get
  a slightly more agitated tether). This replaces v2's shore-distance
  metric, which doesn't have anywhere to go in v3 since horizontal position
  is already spoken for by ahead/behind.
- **Diverged** (§3d) → tether tinted coral regardless of zigzag.

This is the one deliberate addition beyond your spec — flagged here rather
than silently invented, since dirty state needed *some* channel once shore
distance was no longer available. Easy to swap for a different encoding
(e.g. a small dot on the tether) if the zigzag reads as too busy at small
sizes.

## 5. Lifecycle

Two independent binary channels, both on the hull itself:

- **Moving vs. anchored** — commit in the last 7 days (any branch) vs.
  not, same threshold as v2. Moving vessels bob and trail a wake, **more
  pronounced than v2** (larger amplitude, longer trail) since there's no
  archipelago detail competing for attention anymore. Anchored vessels get
  an anchor glyph **fused directly to the hull** (touching the keel), not
  floating beside it in the water the way v2 drew it — reads as "made
  fast," not "parked nearby."
- **Started vs. not started** — dev process / session running, or not.
  Rendered as **light vs. dark hull fill** (light sand/paper hull with a
  dark outline when started; solid dark graphite when not) rather than
  v2's amber-porthole dots. This replaces amber as a UI color entirely —
  amber had exactly one job in v2 (signal "running") and light/dark hull
  fill does that job with one less color in the palette. Coral remains,
  unchanged, for divergence/conflict only.

These two channels are independent, same as v2: a vessel can be anchored
(no recent commits) with a light hull (dev server still running).

## 6. Edge states carried over from v2, unchanged in meaning

- **No upstream tracked** → the station dot renders hollow/dashed instead
  of filled, hull rendered hazy; no horizontal offset is computed (nothing
  to offset against), so the vessel sits directly above whichever station
  it has.
- **Missing** (target directory absent) → no hull at all, a dashed ghost
  outline at the home-port mooring, same as v2 §3c.
- **Flagship hierarchy** (v2 §5) → not spatial here (no clustering to
  draw). A small flag glyph beside the vessel name in the label column is
  enough; subordinates get a lighter/smaller version of the same glyph.
  Out of scope for the first wireframe pass (no vessel in the reference
  fleet currently declares one).

## 7. Palette

Carried over from v2 with one retirement:

- Blues/graphite/broken-white base — unchanged.
- **Coral/rust** — unchanged, still the only alert color (divergence here;
  divergence + conflict there).
- **Amber** — retired. Its one job (signal "running") is now carried by
  hull light/dark fill (§5), so v3 needs one fewer reserved accent.

## 8. Chrome & interaction

Unchanged from v2 §7–8 (slim ops bar: checkout · update · push · muster;
hover → tooltip, click → modal; globe switcher + acquire icon; on-demand
legend) with one change to canvas behavior:

- **v2:** auto-fit pan/zoom map, because the archipelago is a 2D spatial
  composition.
- **v3:** an ordinary **scrolling list**. There's no 2D space to pan around
  in — it's fundamentally a sorted column of rows — so the canvas behaves
  like a page, not a map. Long fleets scroll vertically; nothing to zoom.
  This is a real behavioral divergence from v2, flagged as a decision
  rather than an oversight — a pannable canvas would fight the "find a
  vessel by its alphabetical position" affordance the whole layout is
  built around.

## 9. Shadow Fleet register

The main harbor register omits vessels configured with `shadow: true`.
A shadow remains a full fleet member; folding its row away changes only
overview visibility. The operational metaphor is that **a shadow follows
its body**: checkout, update, push, muster, and other fleet-wide actions
continue to include every shadow vessel.

When at least one shadow exists, the register chrome offers a conditional
**`Shadow Fleet (N)`** control, where `N` is the number of configured
shadows. With no shadows, the control is absent rather than disabled.
Activating it navigates to a separate Shadow Fleet register instead of
expanding rows inline.

The Shadow Fleet register:

- lists every shadow vessel alphabetically using the same shipping-lane
  state grammar as the main register;
- keeps shadows out of the main register while open or closed;
- labels itself `Shadow Fleet (N)` so the count remains legible; and
- provides a clear **`← Main Fleet`** back control that returns to the
  ordinary harbor register.

This is a navigation boundary, not a lifecycle boundary. The ops bar
continues to command the complete configured fleet from either register.

## 10. Worked examples (39 vessels, illustrative state)

A sample of what falls out of the rules above, over the illustrative
fleet the wireframes render:

| vessel | station | reading |
|---|---|---|
| `astrolabe` | main, in sync | dead center on the dot, anchored (51d) |
| `jetsam` | main, ahead 1 | small right offset, moving (commit today) |
| `grapnel` | main, behind 2 | small left offset, anchored (30d) |
| `dinghy.dotfiles` | main, ahead 2 / behind 8 | left-leaning, **coral tether** (diverged) |
| `harbor-master-index` | main, ahead 1 / behind 2175 | offset **capped** far left, coral tether, moving — position alone would suggest "just behind," coral is doing the real work here |
| `anchor-watch` | main, behind 14, dirty 50 files | left offset, **wide zigzag** tether (large diff), moving |
| `fathom` | main, in sync | dead center, deeply anchored (4 years quiet — an extreme, useful stress-test of the anchored state) |
| `capstan-server` | branch `sandbox-cli`, in sync | way station appears, vessel dead-center on it, moving |
| `bilge` | branch `keystore-fix-sandbox`, ahead 3 / behind 1 | way station, slight right lean, coral tether (diverged) |
| `bowsprit` | branch `PROJ-101-…`, ahead 7 / behind 137 | way station, offset capped left, coral tether, anchored (48d) |
| `sextant` | branch `PROJ-102-…`, ahead 41 | way station, offset capped right, no divergence (behind 0) |
| `ebbtide` | main, no upstream | hollow dot, hazy hull, no offset, moving |
| `leeward-smart-title` | branch, no upstream for that branch | hollow way-station dot, hazy hull |

Full dataset used in the wireframe: `wireframes/11-shipping-lanes/index.html`.

---

## Confirmed decisions

1. **Rows:** one per vessel, alphabetical, fixed height, no spatial
   flagship clustering.
2. **Lane length:** stub at home port if never left `main`; runs out to
   (and a little past) the way station otherwise.
3. **Offset formula:** log-scaled `ahead − behind`, capped — confirmed
   necessary once the sample showed both single-digit and 4-digit deltas
   in the same fleet.
4. **Divergence signal:** coral tether, independent of net position, so a
   near-even diverge doesn't read as "barely behind."
5. **Dirty signal:** tether zigzag, replacing v2's shore-distance metric
   (flagged in §4 as new ground, not from your original spec — open to
   a different treatment if it reads as too busy).
6. **Amber retired**, folded into hull light/dark for started/not-started.
7. **Canvas:** ordinary scroll, not pan/zoom — the layout is a sorted
   column, not a 2D space.
8. **Shadows:** omitted from the main register, reachable through a
   conditional `Shadow Fleet (N)` control, and shown in a separate register
   with explicit back navigation; fleet-wide operations still include them.

## Open questions

- Dirty-tether zigzag vs. an alternative (e.g. a small marker dot, or a
  short color wash) — needs eyes on the actual wireframe before locking.
- Flagship glyph treatment in the label column — deferred, no vessel in
  the reference fleet exercises it yet.
- Whether way-station branch *name* should render as a label near its dot
  on every row, or only on hover (kept to hover-only in the wireframe, to
  avoid a wall of branch-name text down the middle of the page).

Next: gather reactions on `wireframes/11-shipping-lanes/index.html`
against the confirmed decisions above.

---

## Variant explorations (№ 12–16)

Five art directions of the № 11 grammar — same data, same lane rules,
different rendering, hover paradigm, and detail surface. All add a
**way-station label**: ticket-ID branches shorten to their ID
(`PROJ-101-host-dependent-start-stop` → `PROJ-101`), everything else
truncates at ~12 chars (`keystore-fix…`). All animate more assertively
than № 11 (pitch/heave rotation, wakes, per-variant flourishes).

| № | name | palette | started ⇄ not | hover | detail surface |
|---|---|---|---|---|---|
| 12 | Cobalt Semaphore | cobalt / white / signal orange | solid ⇄ outlined hull | row spotlight, rest dims | right slide-in panel |
| 13 | Night Passage | near-black / starlight / lamplight amber | portholes lit ⇄ dark | cursor searchlight | bottom tide-table sheet |
| 14 | Tide Ledger | laid paper / iron-gall ink / red ink | hatched ⇄ open sail | handwritten marginalia in the row | rotated, rubber-stamped card |
| 15 | Paper Regatta | cream / candy blue / buoy red | orange ⇄ yellow boat | speech-bubble tooltip | springy pop modal |
| 16 | Traffic Control | graphite grid / acid phosphor / alarm red | filled ⇄ hollow marker | fixed HUD readout | inline row expansion, no modal |

Two implementation notes that apply to any final build, learned the hard
way in these wireframes:

- **Hit areas.** An SVG `<g>` only receives pointer events on painted
  pixels — a thin-lined ship is nearly unclickable. Every vessel group
  needs an invisible `pointer-events:all` hit rect.
- **CSS transforms on SVG children** default to `transform-box:
  view-box`, so any `scale()`/`rotate()` keyframe on a sub-element
  (smoke, bubbles) silently scales from the canvas origin and inflates
  the group's bounding box off-screen. Always pair animated SVG children
  with `transform-box:fill-box; transform-origin:center`.
