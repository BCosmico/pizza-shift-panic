# Slice Trail

Status — Released as v0.39.0, 2026-12-23, with final art and sound from the chosen concepts and `main` (Cloud Hop) merged in. v0.39.1 (same day, after the owner playtest) moves the first slice farther out and moves the full-set celebration to the HUD counter; the clips still show v0.39.0. Normal-speed clips are in [art/slice-trail/footage](../art/slice-trail/footage). Stays open for the owner listening check, a phone frame-rate check and the gap cap (uncapped). An owner idea.

A bonus ramp scatters five pizza slices along the road ahead. Each one collected pays tips, and all five pay a bonus.

## Naming

This is a **bonus ramp**, as defined in the [syntax guide](../GAME_SYNTAX.md#glossary), and the second of its kind. It is not a mega event and can appear on the same delivery as one. The first bonus ramp, `PIZZA RAMP` (`Ramp.tossesPizza`), throws one loose pizza that is caught in the air for 200 points, and stays as it is. The new one is `Course.sliceTrail` in code and **SLICE RAMP** on the HUD, with its own ramp deck so players can tell the two apart. Remove the "not in the game yet" note from the glossary at release.

## Owner requirements (2026-12-23)

- A ramp that triggers five pizza slices on the course ahead of it.
- Each slice collected earns some tips. Collecting all five earns a tip bonus.
- Every slice must be reachable, and collecting them all must be possible but take some skill.

## Player sequence

Distances count from the trail's `start`.

1. The SLICE RAMP hint and sign show from 40 m before the start. Launch at 28 m. A fork, event or structure hint takes priority.
2. At launch five slices burst from the ramp and fly ahead to their places while the rider is in the air. If the ramp is missed, no slices appear.
3. Land at 62 m.
4. Ride to the slices. The HUD counts them, such as 3/5.
5. The fifth collected slice pays the bonus. A missed slice is simply lost.

## Decisions

- **Nothing is removed (owner, 2026-12-23):** the trail takes away no sand, kerbs, ramps (including both halves of a fork), dash pads, parked or moving traffic, balls or carts, and no optional order. A course with a trail matches the course without one in everything but the added ramp and slices (`tests/slices-additive.test.ts`). This replaces the earlier removal rules.
- **Layout follows the road (owner, 2026-12-23):** slices need no clear stretch. They sit where the rider would ride anyway: along a line clear of traffic, sand, kerbs and other ramps, or past an obstacle after a long gap. Fixed spacing and positions no longer apply. Kept: five slices, all collectible in one run without a crash, no straight line takes all five, on the road, never in an obstacle.
- **Ranges chosen:** first slice 14 to 26 m after the touchdown; then 16 to 34 m gaps along a verified line, or a long gap of 55 m or more where there is none. Sideways step at most 3.5 m and 0.17 m per metre of road on a verified line; free within the road on a long gap. Offsets within 5.5 m of the centre and 1.2 m from the edge. No slice within 15 m before, or 30 m after, the mega event (from the truck's warning), a road feature, the rooftop chain or the freight obstacle.
- **Long gaps:** the rider takes their own line. Only the first 12 m and last 30 m are verified, and no other ramp's boosted jump may carry over the next slice. On 4,000 sampled courses with Cloud Hop, 33% of gaps are long; the median gap is 27 m, one in ten is 292 m or more, the longest 636 m.
- **No slice in a jump:** every slice is collected on the ground, so none sits in another ramp's flight.
- **Collecting:** within 1.1 m sideways and below 1.5 m height. Sample between ticks, so a boost cannot skip one.
- **Ramp:** 1.8 m half width, 2.4 to 4.5 m off the centre on either side. It starts at 9 m or later, the earliest a rider at 56 m/s from the other side can reach it.
- **Driving over it by accident:** the rider jumps and lands 34 m on. Nothing solid or sandy is on the deck, nothing solid is where the jump comes down, and no pad or ramp under the flight is in its lane. Slices burst and can be ignored without penalty. A test compares the ride with and without the ramp.
- **Cloud Hop:** the event is part of the stretch the trail stays out of, so no slice or slice ramp is in the approach, the flight or the miss landing. Courses with and without trails match, clouds included (`tests/slices-clouds.test.ts`). 44% of Cloud Hop courses carry a trail.
- **Cost:** the search runs once per delivery and is kept for the renderer's build. In Node over 4,000 courses, `makeCourse` takes 0.7 ms mean, 3.6 ms at p99 and about 10 ms at worst, against 0.1 ms mean with trails off.
- **Optional orders:** each order is proven on the course without the slice ramp, so trails change none. A rider steers around the ramp to ride the proven line.
- **Reward:** 2 tips per slice and 10 more for all five, so 20 in total. For comparison, a mega event escape pays 15 and a delivery 50. Each slice also gives a flat 50 points. The full set gives 200 points through the normal award path, so it raises the streak once.
- **No punishment:** a missed slice does not break the streak.
- **Frequency:** a little under half of deliveries, from the first one, at most one trail each: every course with room gets one (more often on the first delivery than on later ones). v0.39.0 rolled for it and measured 49%.
- **First slice:** 24 to 34 m after the touchdown (owner playtest: v0.39.0's 14 to 26 m was too short). Above about 26 m minimum, trails become much rarer.
- **First slice:** 30 to 40 m after the touchdown and up to 6 m to either side of the ramp, on a clear line from the touchdown, so there is time to steer to it (owner playtest: the old distance was too short).

## Placement

- A seeded stream of its own picks the start, side and slice offsets after the course is built, trying candidates until one fits around it. If none fits, that delivery has no trail.
- Other ramps may be before, after or beside the slice ramp, but their cruising jump must not carry a rider over its lip.
- A trail ends by 870 m.

## Required visual choices

For **each item**, generate **three distinct concepts in [ComfyUI](../art/comfyui.md)** and show them side by side as A, B and C at gameplay scale from the rider's viewpoint. Wait for the owner's choice before final art, and record the choice with its settings.

Items: slice ramp deck, collectible slice (spin, glow and road shadow), burst from the ramp, collect effect, full-set effect and HUD counter. Reuse `slice.png` as the starting reference. Reduced motion stops the spin and moves slices straight to their places.

## Sound

Cues: `sliceRamp` (launch burst), `slice` (short note, rising with each slice) and `sliceSet` (full set). Obey mute.

## Execution slices

Balanced setup, per the project-plans routing guide.

| Slice | Tier | Files | Goal | Done check | Depends |
| --- | --- | --- | --- | --- | --- |
| T1 `Course.sliceTrail` payload, placement and clearing, with a `?slices=1` testing aid to force a trail | mid | src/stage.ts, tests/slices.test.ts, tests/slices-additive.test.ts (new) | Contract for all other slices | Deterministic; about half of courses; courses with a trail match courses without one except the ramp and slices | - |
| T2 Launch, collection, count, points and reset | mid | src/game.ts, tests/slices.test.ts | Decisions above | All five, some, none, missed ramp, boosted, retry and next connector | T1 |
| T3 Tips and results row | small | src/tips.ts, src/results.ts, src/session.ts, tests/tips.test.ts, tests/tips-no-double-pay.test.ts, tests/results.test.ts | New `slices` tip amount and a "Pizza slices" row | 2 per slice, 20 for the set, never paid twice | T2 |
| T4 Route sweep | mid | tests/slices-routes.test.ts (new) | Prove every trail can be completed | From either road half, at cruising and boosted speed, a steering-only rider collects all five without a crash and still delivers | T2 |
| T5 Greybox slices, burst and HUD counter | mid | src/slices.ts (new), src/world.ts, src/main.ts | Playable with the existing slice sprite | Watched in the running game in both orientations; slices drawn where they are collected | T2 |
| T6 Concepts, then chosen final art and sound | planner, then mid | art/slice-trail/, src/slices.ts, src/audio.ts | Replace every greybox part | Compared with the chosen concepts in the running game | T5, owner choice |
| T7 Seed fixtures, syntax guide, footage and release | planner | tests, GAME_SYNTAX.md, package files | Ship | `npm test`, `npm run build` and `npx playwright test` pass | all |

## Acceptance

- Every generated trail can be completed without a crash, proven by the route sweep.
- A rider holding a straight line cannot collect all five.
- Slices never appear inside traffic, off the road or beside the mega event.
- Tips on the HUD, in the results and in the saved profile agree after a full set, a partial set and a bay retry.
- Normal-speed clips of a full set, a partial set and a missed ramp are shown to the owner.

## Risks

- Long gaps leave some trails spread over most of a course. Capping a gap at 350 m would lower the frequency to 44%, and at 250 m to 33%.
- With a trail and a mega event on one delivery, the course may feel crowded. Judge this in the greybox. If so, lower the frequency before changing the layout.
- An extra 20 tips on half of deliveries speeds up garage unlocks. Compare a typical shift's tips before and after.

## Owner decisions (2026-12-23)

- 2 tips per slice plus 10 for all five.

## Concept choices (owner, 2026-12-23)

Sheets, images and graphs (prompt, seed, size) are in [art/slice-trail/concepts](../art/slice-trail/concepts), generated by [make_concepts.py](../art/slice-trail/make_concepts.py).

| Item | Choice | File | Note for final art |
| --- | --- | --- | --- |
| Ramp deck | A | deck-a | Giant slice deck, checkered borders |
| Collectible slice | A | slice-a | |
| Launch burst | C | burst-c | Slices ride golden ribbons |
| Collect effect | A | collect-a | Ring of yellow stars |
| Full-set effect | A | fullset-a | Whole pizza in a gold starburst |
| HUD counter | B | counter-b | Round pizza. The concept shows the wrong wedge count: draw exactly five, filled per slice collected |

Open: whether to cap the gap between slices (250 m or 350 m, fewer trails) or leave it uncapped.
