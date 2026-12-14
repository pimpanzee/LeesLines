# Deep Line: Spec

Working rules are in `CLAUDE.md`. This file is the product and geometry spec.

## 1. Goal

A mobile-first, offline PWA that tells a bowler three things for a given line:

- **where to put their feet** (starting position and slide position),
- **where to look** (the visual target, at a distance the bowler chooses), and
- **where their focal point is**, even when it falls off the lane.

The primary user is a right-handed, one-handed, no-thumb, rev-dominant bowler who often plays deep inside lines. The app must still support both hands and all styles.

---

## 2. Glossary (binding)

Use each term for one measurement only, in code, UI, and tests alike.

| Term | Definition | Where it comes from |
|---|---|---|
| **Starting position** | Board under the inside edge of the slide foot at address, on the approach | User input or derived: slide position − drift |
| **Drift** | Signed lateral movement of the slide foot from start to finish. Positive means toward the far gutter (inside, higher handed x), so `slide = start + drift`. A bowler who starts on 30 and slides on 25 has drift −5 | Profile (measured) |
| **Slide position** | Board under the inside edge of the slide foot at the foul line | User input or derived |
| **Laydown offset** | Boards between the slide position and the ball's laydown point. For a normal delivery it is positive (laydown is on the ball side of the slide foot) | Profile (measured). **No default value** |
| **Laydown point** | Board where the ball first touches the lane, at y ≈ 0 | Derived: slide position − laydown offset |
| **Visual target** | The point on the lane the bowler looks at. It has both a board and a distance | Geometry |
| **Exit point** | The board where the ball should be when it reaches the end of the oil, at y = pattern length. This is a *planning* point | Geometry, or Kegel default (§3) |
| **Focal point** | The downlane reference that sets launch direction: a pin part, a board on the deck, the gutter, or a point beyond the lane. It always has its own (x, y); see §5 for how y is set | Geometry or user choice |
| **Launch line** | The straight line laydown → visual target → exit point → focal point | Geometry |
| **Actual breakpoint** | Where the ball was *observed* to make its strongest move toward the pocket | Recorded observation only. Never computed |
| **Arrow crossing** | The board the ball was *observed* to cross at the arrows | Recorded observation only |

Rules:
- Never feed the actual breakpoint into the geometry as an exit point, and never display one as the other.
- "Target at the arrows" (y ≈ 15 ft) and "visual target at 20 ft" are different measurements. Always show the distance next to the board.

---

## 3. What Kegel's published method contains

Source: Kegel Training Center, *Understanding 3 Point Targeting with Quiet Eye in 7 Easy Steps* (Rick Wiltse), https://www.kegel.net/articles/3-point-targeting-with-quiet-eye. Notation from Wiltse's later BTM work: lines are written as **slide-arrow-focal**, e.g. `25-15-11`.

The canonical steps:
1. Get the pattern length (PL).
2. **Exit point = board (PL − 31) at distance PL.** Examples: PL 43 → board 12, PL 40 → board 9. Kegel picks this board for margin of error. It is *not* a predicted breakpoint. For PL < 32 the board is 0 or below, which is off the lane: keep the value unclamped, label its location, and warn that the rule doesn't fit patterns this short (decision T).
3. **Focal point:** extend the line to the pins and pick a pin part: inside edge, center, outside edge, inside base, or outside base. In Kegel's 43 ft example that is the outside edge of the 3-pin, about board 12. Kegel's rough guide for righties is 10-pin for short patterns, 6-pin for medium, 3-pin for long; for lefties it is 7, 4, 2. The guide gives no lengths for short, medium and long, so the app shows it as reference text only and the user picks the pin (decision J).
4. **Visual target:** trace the line back from the focal point to a visible mark (an arrow or a dot).
5. **Slide position:** inside edge of the slide foot 6 boards inside the exit board (board 18 for exit 12). The starting position then comes from drift: `start = slide − drift`.
   - *Interpretation (user-supplied, decision B):* this rule is for playing straight up. It treats the laydown point as the exit board and puts the slide foot 6 boards inside the laydown. So in Kegel canonical mode `laydown = exit board` and `slide = laydown + 6`, which is an implied laydown offset of 6 that applies **in Kegel canonical mode only**. Extended mode still needs a measured laydown offset (§2: no default).
   - The real Kegel line usually doesn't cross the foul line exactly at the exit board (T1: 11.71, not 12). The app shows that gap as an app extension: "Kegel feet assume laydown 12.0; this line lays down at 11.7 (0.3 off)".
6. Quiet eye routine: look at the focal point for about 2 s, then the visual target for about 2 s, then bowl.
7. Correct for drift. Make "2 and 1" style moves when you miss.

The app has two modes:
- **Kegel canonical:** applies steps 2, 3, and 5 as written, with every rule labeled "Kegel default".
- **Extended:** the user sets any exit board, target distance, laydown offset, and focal point, including focal points off the lane. Kegel's article doesn't cover deep angles or off-lane focal points, so label these as app extensions built on the same straight-line geometry. Don't attribute them to Kegel.

---

## 4. Coordinate system and lane constants

**Handed coordinates.** x is measured in boards from the bowler's *ball-side* gutter, so board 1 is the right edge for a rightie and the left edge for a leftie. All math uses handed x. Convert to absolute x only for rendering: `x_abs = 40 − x` for lefties.

- x is continuous. Board *n*'s center is at x = n, the ball-side lane edge is at x = 0.5, and the far edge is at x = 39.5.
- x < 0.5 is the ball-side gutter, then the capping, then the adjacent lane. x > 39.5 is the same on the other side. **Never clamp x.**
- **Location labels** (decisions C, D, F): 0.5 ≤ x ≤ 39.5 is on the lane, edges included. Off the lane, the distance past the edge is measured from the lane edge (0.5 or 39.5), not from x = 0, and the message uses handed words: T3's focal at −3.80 is "4.3 boards into the ball-side gutter". The UI may append "(right)" or "(left)". While the capping width is unset, anything past the gutter is labeled "beyond gutter (capping width not set)". The adjacent lane is not modeled as ending.
- y is distance downlane in feet. The foul line is y = 0. Approach positions use y < 0 for display only.

Constants live in one config module, can be overridden in settings, and are shown on an assumptions screen:

| Constant | Default |
|---|---|
| Board width | 41.5 in / 39 = 1.0641 in |
| Gutter width | 9.25 in ≈ 8.69 boards (ball-side gutter spans x 0.5 → −8.19) |
| Capping/divider to the adjacent lane | configurable. **Unset** (no default) until I give a measured value |
| Arrow distances | configurable **per arrow** (they form a V). The per-arrow defaults are in the Arrows row below (decision U). In v1 the visual target distance is a plain number and "at the arrows" is a 15 ft preset. Solving where the line crosses the V waits for measured values (decision O) |
| Arrows | boards 5, 10, 15, 20, 25, 30, 35. Distances (user-supplied diagram, decision U): 5/35 at 12 ft, 10/30 at 13 ft, 15/25 at 14 ft, 20 at 15 ft |
| Lane dots | boards 3, 5, 8, 11, 14 and 26, 29, 32, 35, 37, at 7.5 ft (user-supplied diagram, decision U) |
| Range finders | boards 10 and 30 from 40 to 43 ft; boards 15 and 25 from 34 to 37 ft (user-supplied photo, decision U) |
| Foul-line and approach dots | boards 5, 10, 15, 20 (larger), 25, 30, 35, at the foul line and in rows 12 ft and 15 ft behind it (user-supplied diagram, decision U) |
| Headpin center | y = 60 ft, x = 20 |
| Pin spacing | 12 in center to center (11.277 boards). Row spacing 0.866 ft. Rows at y = 60, 60.866, 61.732, 62.598 |
| Pin max diameter | 4.766 in (radius 2.2395 boards). Pin parts: center ± radius for the edges |
| Pin base width | 2 boards (user-supplied, decision G): inside and outside base are center ± 1 board |
| Pin zone | center ± 3 boards: the base plus 2 boards each side still count as that pin (user-supplied). Used only to label a computed focal point, e.g. "3-pin zone" (app extension). Where zones overlap, the nearest center wins |
| Pin deck end | **Unset** (no default). Until set, a deck-board focal y has no upper limit |

Derived pin centers for righties: 3-pin at x 14.361, 6-pin at x 8.723, 10-pin at x 3.084. As a sanity check, the outside edge of the 3-pin comes to x 12.12, which matches Kegel's "board 12" example.

**Pin sides** (decision I): for every pin, "outside" means toward the bowler's ball-side gutter (lower handed x) and "inside" means toward the far gutter. Pins are physical: compute their positions in absolute coordinates and convert to handed, so a lefty's 2-pin sits at handed x 14.361.

---

## 5. Geometry engine

The engine is a pure TypeScript module with full unit tests.

**Model.** One straight line, x(y) = x₀ + m·y, where m is in boards per foot. Every targeting point lies on this line. The engine does **not** simulate hook. After the exit point, the app shows only observed data.

**Solver.** Takes any two points with distinct y values from {laydown, visual target, exit point, focal point}, each given as (x, y). It returns:
- the line (x₀, m),
- every other point, evaluated at its configured y,
- the launch angle in boards/ft and in degrees: `atan(|m| · boardWidthIn / 12)`,
- a location label for every point (on lane, gutter, capping, adjacent lane), plus the points' distances past the lane edge,
- the full list of inputs and assumptions used.

**Feet chain.**
`laydown = slide − laydownOffset` and `start = slide − drift`, with signs per §2. If the laydown offset or drift is missing, say which measurement is missing. Don't fill it in. The only exception is Kegel canonical mode, which uses the implied offset of 6 from §3 step 5, labeled "Kegel default".

**Focal point y depends on the focal type.** Don't use one global "focal y":
- **Pin part:** that pin's row y (1-pin 60, 2/3 60.866, 4/5/6 61.732, 7–10 62.598).
- **Board on the pin deck:** the user picks y between 60 and the end of the deck. The default is 60, labeled "assumed".
- **Gutter or beyond the lane:** the user names a real reference object (e.g. "next lane's 10-pin", "capping at the pin deck") and its y. If they don't, the app uses 60 and labels it "assumed y, pick a real object for accuracy".
- The focal y is always shown next to the focal board.

**Locks (over-determination).** Every targeting point has a lock toggle. The solver builds the line from exactly two locked points that have distinct y values.
- If fewer than two are locked: say which points are needed, and compute nothing.
- If more than two are locked: build the line from the two the user marked as primary. Without a choice, the default order is exit → visual target → laydown → focal (decision H). If the chosen pair has the same y, that's an error naming the pair; never fall back silently to another pair. Show the residual for each of the others, e.g. "visual target is 1.4 boards off this line." A residual is signed: locked x − line x.
- Dragging an unlocked visual target or focal point slides it along the line. Exit (y = PL) and laydown (y = 0) have fixed y, so dragging one of them while unlocked locks it at the new board and re-solves (decision L). Dragging a locked point re-solves.
- Lockable points are laydown, visual target, exit and focal. Locking the slide position locks the laydown at `slide − laydownOffset`; if the offset is missing, the result is "missing: laydown offset" (decision M). The starting position is always derived.
- Laydown y is exactly 0 (config).

**Validation.** Return structured errors and warnings, not exceptions:
- Error: the two input points have the same y.
- Error: the exit point's y isn't greater than the visual target's y.
- Warning: the laydown offset is ≤ 0 (laydown on the inside of the slide foot).
- Warning: the slide or starting position is off the approach (< 1 or > 39).
- Info: the focal point is off the lane. Say where it is, e.g. "4.3 boards into the ball-side gutter" (distance from the lane edge, §4).
- Added (decision N):
  - Error: any input that isn't a finite number.
  - Error: the visual target's y is ≤ 0.
  - Error: the two points have the same y, using a tolerance of 1e-6 ft from config.
  - Warning: the focal point's y isn't greater than the exit point's y.
  - Warning: a Kegel exit board is off the lane (PL < 32).
  - Every point (laydown, visual target, exit, focal) gets a location label. Only the focal point gets the off-lane info message.

**Display precision.** The engine keeps full precision. The UI rounds boards to the nearest 0.5 and angles to 0.1°. Tapping a value shows the exact number and its inputs. Nobody can hit board 23.125, so the default display shouldn't suggest they can.
- The 0.5 rounding applies to **positions** (slide, start, laydown, visual target, exit, focal). **Differences** (residuals, distance past the edge, compare-angle moves) show to 0.1 boards (decision E).
- Ties round half away from zero, in handed space before mirroring, so lefty and righty displays always match.
- Boards always show one decimal: "23.0", "12.5".
- The rounding and formatting functions live in `src/geometry/display.ts` and are pure.

---

## 6. Lane visualization (SVG)

- Overhead lane with all 39 boards numbered, the foul line, approach dots, arrows, range finders, the pin deck, the 10 pins, both gutters, and enough of each adjacent lane to show off-lane focal points.
- **Scale.** At true scale the lane is about 17:1 and a 2–3° launch angle looks nearly straight. Default to an exaggerated lateral scale with a visible "lateral ×N" badge, and add a true-scale toggle.
- **Markers:** exit point blue, focal point orange, visual target green, slide white, laydown purple. Points computed on the lane get solid markers. Projected or off-lane reference points get hollow or dashed markers. Draw the launch line from laydown to focal.
- **Gestures.** Dragging a marker moves it according to the lock rules in §5. Dragging the background pans. Pinching zooms. Tapping a board gives it to the active point. Every marker shows its lock state, and a lock can be toggled from the marker or the calculator panel. Make touch targets at least 44 px.
- **Cut for v1:** the side view, since it adds nothing to lateral geometry.

---

## 7. Alignment generator and compare angles

- **Generator.** Inputs are pattern length, exit board (Kegel default PL − 31, editable), target distance, focal type and y (§5), laydown offset, and a list of slide positions (default 25, 30, 35, 40). Each row shows slide → laydown → visual target → exit → focal, plus the angle. Rows that put the focal point off the lane show the location label. Slide 40 is off the approach on purpose (deep lines), so its row always carries the off-approach warning (decision S).
- **Compare angles.** Hold the exit point fixed. Move the slide ±5 boards and show the resulting changes in visual target and focal point. Also show the derived feet:eyes ratio, which is (1 − y_target/y_exit) eye boards per foot board. This number checks "2 and 1"-style moves. A slide move equals a laydown move while the offset is constant, so compare angles runs on laydown deltas (T8) and works without a laydown offset. Absolute slide boards appear only once the offset is set; until then they show "missing: laydown offset" (decision R).
- Every value in the table expands to its inputs. Never produce a recommendation that doesn't trace to the solver.

---

## 8. Profile, lane conditions, equipment (v1: forms plus storage only)

**Profile:** handedness, one- or two-handed, thumb or no-thumb, speed, rev rate (allow "unknown"), preferred starting positions, typical slide, drift, and laydown offset.

**Lane conditions:** pattern name, length, volume (optional), house or sport, and free-text notes on oil distribution, outside friction, and transition or carrydown.

**Equipment:** ball name, coverstock, surface prep, symmetric or asymmetric core, relative strength, and observed breakpoint shape.

Seed this profile and label every field "user-reported, unverified":
- Right-handed, one-handed, no-thumb, rev-dominant (rate unknown), about 15 mph
- Starting position 30–35, slide 25–30 (implies drift ≈ −5 under §2's sign; drift itself is not set)
- Visual target at about 20 ft (board not given). **Separately**, the observed arrow crossing is 19–24 (at the arrows, not 20 ft). It's stored as an observation and never fed to the solver (decision P)
- Observed **actual breakpoint** 15–17. This is an observation. Don't use it as the exit point
- Laydown offset: **not set**
- Equipment: DV8 Smooth Criminal, Motiv Nebula
- Conditions: Monday very heavy house shot. Saturday challenge pattern that rotates every 3 weeks

If the seeded values can't all hold at once under the geometry (e.g. the implied laydown is inside the slide), show the warning on the profile screen.

---

## 9. Saved alignments

Users can create, rename, duplicate, edit, and delete named alignments, e.g. "Monday house: deep inside" or "Nebula: angular line". Each alignment stores the solver inputs, a copy of the lane conditions and equipment at save time, the profile values used, and timestamps.

---

## 10. Technical requirements

- Vite + TypeScript + React (or Preact). Propose an alternative if you think it's clearly better. The lane is an SVG component.
  - *Approved in Phase 0:* React 19; TS strict plus `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`; `useReducer` and context, with no state library and no router; Dexie 4; Playwright for the Phase 5 offline check. Geometry purity is enforced by an ESLint `no-restricted-imports` rule and a test that scans imports.
- PWA through vite-plugin-pwa: installable on iOS and Android, fully offline after the first load.
- IndexedDB through Dexie or idb, with a versioned schema and migrations from day 1.
- **Storage durability.** iOS Safari can clear site storage when the app isn't installed to the home screen.
  - On first save, call `navigator.storage.persist()` and record the result.
  - On iOS, when the app isn't running standalone, show a dismissible banner: "Add to Home Screen so your data isn't cleared."
  - Show "Last export: N days ago" in settings. After 14 days, or more than 10 unsaved changes, show a gentle nudge on the saved-alignments screen.
- JSON export and import of the profile, alignments, conditions, and equipment, with a schema version and validation on import.
- Vitest for unit tests. Every geometry function needs tests, including the golden tests and property tests below.
- No login, no network calls, no analytics.
- UI: dark theme, high-contrast board numbers readable at arm's length, no decorative animation, 3–4 nav destinations, and the calculator as the default screen.
- Include a "How this is calculated" screen that explains §3–5 in plain language and lists the active constants.

---

## 11. Tests

### 11a. Golden tests (must pass, tolerance ±0.01 boards)

These live in `src/geometry/__tests__/golden.test.ts`. They are fixed: if one looks wrong, stop and tell me. Don't edit it. All tests use handed coordinates. Focal points given as a bare board are at y = 60 unless the test says otherwise.

| # | Case | Inputs | Expected |
|---|---|---|---|
| T1 | Kegel canonical, PL 43 | exit (12, 43); focal = 3-pin outside edge (12.122, 60.866) | visual target at 15 ft = 11.81; Kegel slide = 18 |
| T2 | Conventional inside line | exit (9, 40); VT (20, 15) | focal = 0.20 → labeled "ball-side gutter", 0.30 past the edge; laydown = 26.60; m = −0.44; angle 2.23° |
| T3 | Deep inside, focal off lane | exit (9, 40); VT (25, 15) | focal = −3.80 → labeled "ball-side gutter", 4.30 past the edge; laydown = 34.60; angle 3.25° |
| T4 | 20 ft visual target | exit (10, 41); VT (24, 20) | focal = −2.67; laydown = 37.33; angle 3.38° |
| T5 | Left-handed mirror of T3 | same as T3, lefty | handed outputs identical to T3; absolute x of exit = 31, VT = 15, focal = 43.80 |
| T6 | Target distance invariance | T2's line | VT at 20 ft = 17.80; VT at 12 ft = 21.32 |
| T7 | Pattern length → Kegel exit | PL 35, 40, 43, 47 | exit board 4, 9, 12, 16 |
| T8 | Compare angles | T2, laydown moved +5 to 31.6, exit fixed | VT at 15 ft = 23.125 (moves 3.125 = 5 × 0.625); focal = −2.30 |
| T9 | Invalid input | two points with equal y | structured error, no NaN |
| T10 | Missing measurement | generator run without a laydown offset | "missing: laydown offset" result, no numbers |
| T11 | Laydown sanity | slide 26, laydown offset −2 | warning "laydown inside slide foot" |
| T12 | Under-locked | only the exit point locked | "needs one more locked point" result, no numbers |
| T13 | Over-locked residual | lock T2's exit and VT; also lock laydown at 28.0 | line = T2's; laydown residual = +1.40 boards (locked − line); displays "1.4" |
| T14 | Display rounding | value 23.125 | displays 23.0; exact view shows 23.125 |

### 11b. Property tests (fast-check, ≥ 1,000 runs each)

Generate random valid inputs: x from −20 to 60, distinct y values from 0 to 65, at least 0.1 ft apart (decision Q; closer values make the slope explode and fail 1e-9 from rounding alone). Round-trip and invariance properties use only valid orderings (exit y > VT y > 0). The handedness property includes pin-part focal points, so it tests the physical pin mirroring.
- **Collinearity:** every point the solver outputs satisfies x(y) = x₀ + m·y within 1e-9.
- **Round trip:** solve from any two output points and you get back the same (x₀, m).
- **Handedness symmetry:** handed outputs for a lefty equal those for a righty, and absolute outputs mirror (`x_abs = 40 − x`).
- **Target distance invariance:** moving the visual target along the line, by changing its y and re-solving from exit + VT, doesn't change the line.
- **No clamping:** inputs outside the lane give outputs outside the lane, and never NaN or Infinity.
- **Validation totality:** every input returns either a result or a structured error. Nothing throws.

---

## 12. Phases

1. **Geometry engine, constants, golden tests, property tests.** Stop for my review.
2. **Calculator screen and lane SVG** (static markers, then drag and zoom).
3. **Generator and compare angles.**
4. **Persistence:** profile, conditions, equipment, saved alignments, JSON import and export.
5. **PWA:** manifest, service worker, offline check, install on iOS and Android.

**Out of scope for v1** (design the data model so these can come later, but build no UI): the adjustment assistant (early hook, overreaction, high, light, Brooklyn, etc.), shot logging, miss-pattern detection, comparing sessions, and equipment recommendations.

## 13. Definition of done (v1)

- `npm test` is green, including T1–T14 and all property tests, with the golden test file unchanged since I approved Phase 1.
- From a fresh install with no network, I can enter PL 40 and a deep inside line and see feet, eyes, and focal point, including an off-lane focal point drawn in the gutter or adjacent lane.
- Every displayed number can be tapped to show its inputs and assumptions.
- Saved alignments survive an app restart and a JSON round trip.

## 14. Decision log (Phase 0)

Resolved with the owner before Phase 1. The sections above already include these; this table is the index.

| # | Topic | Decision |
|---|---|---|
| A | Drift sign | Positive toward the far gutter (inside). `start = slide − drift` (§2) |
| B | Kegel step 5 | Gives the slide position: laydown = exit board, slide = laydown + 6, Kegel mode only (§3) |
| C | T2 label | 0.20 is ball-side gutter, 0.30 past the edge (§4, §11a) |
| D | Off-lane distance | Measured from the lane edge, in handed words (§4) |
| E | Rounding | Positions to 0.5, differences to 0.1, ties away from zero in handed space, always one decimal (§5) |
| F | Capping width | Unset; "beyond gutter (capping width not set)" (§4) |
| G | Pin base and zone | Base = center ± 1 board; zone = center ± 3, labels only; deck end unset (§4) |
| H | Primary order | exit → VT → laydown → focal; a same-y pair is an error (§5) |
| I | Pin sides | Outside = toward the ball-side gutter, every pin (§4) |
| J | Kegel pin guide | Reference text only; the user picks (§3) |
| K | Kegel feet vs line | Feet from the exit board; the line-laydown gap is shown as an app extension (§3) |
| L | Dragging exit or laydown | Dragging an unlocked one locks it and re-solves (§5) |
| M | Slide lock | Locks the laydown through the offset; missing offset is a named gap (§5) |
| N | Extra validation | Non-finite input, VT y ≤ 0, focal y ≤ exit y, labels for every point (§5) |
| O | Arrow V | VT distance is a number; V crossing waits for measured arrow distances (§4) |
| P | Seeded 19–24 | Observed arrow crossing, never a solver input (§8) |
| Q | Property domain | y values at least 0.1 ft apart; valid orderings for round trip (§11b) |
| R | Compare angles | Runs on laydown deltas; absolute slide needs the offset (§7) |
| S | Generator slide 40 | Kept, with the off-approach warning (§7) |
| T | Short patterns | A Kegel exit off the lane is kept unclamped, with a warning (§3) |
| U | Lane markings | Arrow V 12/13/14/15 ft, lane dots at 7.5 ft, range finders, foul-line and approach dots at 12 and 15 ft, all from your diagrams (§4) |

### Phase 2 decisions

| # | Topic | Decision |
|---|---|---|
| V | Lateral scale | ×N fits the lane plus both gutters to the screen width, rounded to a whole number and shown in the badge; true-scale toggle (§6) |
| W | Checkpoint | Phase 2 stops after 2a (static lane and calculator) for review, then 2b (gestures) |
| X | Navigation | Only built screens: Calculator (default) and "How this is calculated" with the assumptions list. Later tabs arrive with their phases |
| Y | Locked drag | Dragging a locked visual target or focal changes its board only; distance changes only in the panel |
| Z | Unlocked pin-part drag | Snaps to the nearest pin part in that row, then locks and re-solves |
| AA | First screen | Extended mode with golden test T3 (PL 40, exit 9, VT 25 at 15 ft), labeled "example line" |
| AB | Offset and drift before Phase 4 | Session-only fields, blank by default, so feet show the named gaps |


### Phase 3 decisions

| # | Topic | Decision |
|---|---|---|
| AC | Generator and compare inputs | Shared with the calculator (pattern length, visual target distance, focal, laydown offset, hand). Compare runs on the calculator's current line. The generator adds only its slide list and an optional exit-board override (blank = Kegel default) |
| AD | Navigation | Four bottom tabs: Calculator · Generator · Compare · How it works |
| AE | Feet:eyes ratio display | 2 decimals (0.63); the exact value on tap (0.625) |
| AF | "Use this line" (app extension) | A generator row button: switches the calculator to Extended mode, locks that row's laydown and exit, unlocks visual target and focal, clears the primary pair, sets the row's focal, and opens the calculator |
