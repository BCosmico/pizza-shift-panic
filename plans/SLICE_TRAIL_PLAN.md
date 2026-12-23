# Slice Trail

Status — Planned, 2026-12-23. An owner idea. No dependency on other plans, but it edits the same files as [Cloud Hop](CLOUD_HOP_PLAN.md), so build one at a time. No implementation yet.

A bonus ramp scatters five pizza slices along the road ahead. Each one collected pays tips, and all five pay a bonus.

## Naming

This is a **bonus ramp**, as defined in the [syntax guide](../GAME_SYNTAX.md#glossary), and the second of its kind. It is not a mega event and can appear on the same delivery as one. The first bonus ramp, `PIZZA RAMP` (`Ramp.tossesPizza`), throws one loose pizza that is caught in the air for 200 points, and stays as it is. The new one is `Course.sliceTrail` in code and **SLICE RAMP** on the HUD, with its own ramp deck so players can tell the two apart. Remove the "not in the game yet" note from the glossary at release.

## Owner requirements (2026-12-23)

- A ramp that triggers five pizza slices on the course ahead of it.
- Each slice collected earns some tips. Collecting all five earns a tip bonus.
- Every slice must be reachable, and collecting them all must be possible but take some skill.

## Player sequence

Distances count from the trail's `start`.

1. The SLICE RAMP label and arrow show from the start. Launch at 28 m.
2. At launch five slices burst from the ramp and fly ahead to their places while the rider is in the air. If the ramp is missed, no slices appear.
3. Land at 62 m.
4. Weave through slices at 78, 96, 114, 132 and 150 m. The HUD counts them, such as 3/5.
5. The fifth collected slice pays the bonus. A missed slice is simply lost.

## Decisions

- **Layout:** slices are 18 m apart, on the ground. Each is 2 to 3.5 m sideways from the previous one, changing direction at least twice. All stay within 4.5 m of the road centre and at least 1.2 m from the road edge.
- **Collecting:** within 1.1 m sideways and below 1.5 m height. Sample between ticks, so a boost cannot skip one.
- **Challenge:** ordinary parked traffic stays between the slices. Remove a hazard only if it comes within 1.5 m of the straight line from one slice to the next, or if it crosses the road.
- **Reward:** 2 tips per slice and 10 more for all five, so 20 in total. For comparison, a mega event escape pays 15 and a delivery 50. Each slice also gives a flat 50 points. The full set gives 200 points through the normal award path, so it raises the streak once.
- **No punishment:** a missed slice does not break the streak.
- **Frequency:** about half of deliveries, from the first one, at most one trail each.

## Placement

- The trail needs a free 160 m stretch, chosen from its own seeded stream and laid over the finished course after the mega event. It stays clear of the mega event (including the truck's warning), road features, the alley, the rooftop chain, the freight obstacle and the last stretch before the bay. It ends by 870 m.
- Inside its stretch it replaces ordinary ramps, removing both halves of a fork, and dash pads, kerbs and sand.
- If a course has no room, there is no trail on that delivery.

Measured on 2,400 sampled courses (deliveries 1, 2, 4 and 6): a free 170 m stretch exists on every course, with positions split 53% before 300 m, 38% from 300 to 600 m and 10% later. Adding slices after an existing ramp instead would work on only 16% of courses, because few have 110 m of free road behind them. That is why the trail brings its own ramp.

A model using the game's steering, with every slice alternating 3.5 m sideways at 18 m spacing, passed each slice within 0.26 m at 32 m/s, 0.88 m at 48 m/s and 0.90 m at 56 m/s. All are inside the 1.1 m reach. The model starts lined up with the first slice and has no traffic, so slice T4 must prove real routes.

## Required visual choices

For **each item**, generate **three distinct concepts in [ComfyUI](../art/comfyui.md)** and show them side by side as A, B and C at gameplay scale from the rider's viewpoint. Wait for the owner's choice before final art, and record the choice with its settings.

Items: slice ramp deck, collectible slice (spin, glow and road shadow), burst from the ramp, collect effect, full-set effect and HUD counter. Reuse `slice.png` as the starting reference. Reduced motion stops the spin and moves slices straight to their places.

## Sound

Cues: `sliceRamp` (launch burst), `slice` (short note, rising with each slice) and `sliceSet` (full set). Obey mute.

## Execution slices

Balanced setup, per the project-plans routing guide.

| Slice | Tier | Files | Goal | Done check | Depends |
| --- | --- | --- | --- | --- | --- |
| T1 `Course.sliceTrail` payload, placement and clearing, with a `?slices=1` testing aid to force a trail | mid | src/stage.ts, tests/slices.test.ts (new) | Contract for all other slices | Deterministic; about half of courses; no overlap with blocked stretches; courses without a trail unchanged | - |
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

- Removing ordinary ramps and traffic inside the stretch changes about half of all courses, including daily routes, and will break tests pinned to seeds.
- With a trail and a mega event on one delivery, the course may feel crowded. Judge this in the greybox. If so, lower the frequency before changing the layout.
- An extra 20 tips on half of deliveries speeds up garage unlocks. Compare a typical shift's tips before and after.

## Owner decisions (2026-12-23)

- 2 tips per slice plus 10 for all five.
