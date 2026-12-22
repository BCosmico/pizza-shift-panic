# Mega event placement

Status — Released as v0.35.1, 2026-12-22 (v0.35.0, then the freight change below). Comes before [Runaway Train](RUNAWAY_TRAIN_PLAN.md) and the other planned mega events.

The course and the mega event are separate. The course (climbs, descents, bends, sections, obstacles and freight events) is generated from the seed without knowing the mega event. The event is then placed on top of it, at a seeded point anywhere from the start to just before the golden bay.

## Owner requirements (2026-12-22)

- Course configuration and mega events stay separate.
- Climbs and descents belong to the course and vary. A mega event does not imply a hill.
- A mega event can appear at any time on a delivery, from the start until before the golden bay.

## State before this work

- All six events are built at fixed distances in the first ~230 m ([stage.ts](../src/stage.ts) `makeCollapse`, `makeBridge`, `makeFlood`, `makeHelicopter`, `makeCrane`, `makeTruckEvent`).
- Fixed distances are repeated outside those builders: `openingClear` (hazards under 222 m), `megaSpan`, `BRIDGE_HINGE`, `BRIDGE_RECOVERY`, the event gaps in [market.ts](../src/market.ts) and the bridge range in [litter.ts](../src/litter.ts).
- `makeCourse` lets the event change which ramps and hazards it generates.
- Both `opening` variants climb and then descend (`roadProfiles`), so every event sits on a hill.

## Design

- **Start:** each event payload gets `start`, and every distance in it is `start` plus today's value. `start = 0` reproduces the current layout.
- **Order:** build the whole course first, then apply the event as a filter over its window. The event never changes the course's random draws.
- **Window:** from the event's first cue or object to the end of its recovery, today about 30 to 215 m after `start`. It ends by 870 m, leaving room to line up with the bay.
- **Clearing:** inside its window the event removes ordinary ramps, hazards, pads, kerbs, sand and litter. Bends, climbs and descents stay.
- **Blocked spots (default, owner may change):** the window does not overlap the underpass, the rooftop chain, the court finish or (until v0.35.1) the freight event. Events may also declare their own needs, such as a gentle grade for flood or canal water.
- **Choice:** pick uniformly among legal starts, from its own stream mixed from seed and section. `game.ts` and `world.ts` call `makeCourse` separately, so both must get the same result. `start = 0` must always be legal, as the fallback.
- **Terrain:** draw the opening's grade separately from its bends, from a new stream: current climb, flat or descent. Other picks stay unchanged.
- **Testing aid:** `makeCourse` accepts a forced event start, and the page accepts `?eventAt=` next to `?events=`.

## Risks

- **Events may bunch up.** Blocked spots can leave few late positions, especially when the rooftop chain and freight are both present. Measure the spread of starts over many seeds in S5. If late placement is rare, ask the owner whether events may replace those structures.
- **Slopes and narrow road.** Jumps, water, the crane lot and the helicopter load were tuned on the opening road. Each event needs checking on climbs, descents, flat road and the narrowed stretches (618–706 m and market kerbs).
- **Late wipeouts.** A penalty near the end leaves less time to recover on the 29 s clock. A clean steering-only route must still finish in time.
- **Seeds change.** The same seed gives a different delivery, including daily routes. Ship as one release with a minor version bump.

## Execution slices

Balanced setup, per the project-plans routing guide. The planner keeps placement rules and release.

| Slice | Tier | Files | Context | Done check | Depends | Status |
| --- | --- | --- | --- | --- | --- | --- |
| S1 Add `start` to all six payloads and derive every repeated distance from it, no behaviour change at 0 | mid | src/stage.ts, src/market.ts, src/litter.ts | Current state above, `megaTarget`, `makeCourse` | `npm test` passes with no test edits | - | done |
| S2 Game, renderer, audio and HUD read payload distances only, and a forced start works end to end | mid | src/game.ts, src/world.ts, src/bridge.ts, src/flood.ts, src/collapse.ts, src/helicopter.ts, src/crane.ts, src/scenery.ts, src/audio.ts, src/main.ts, src/orders.ts | S1, grep for `course.<event>` and fixed distances | `npm test`, `npm run build`, each event played at `?eventAt=500` | S1 | done |
| S3 Build the course without the event, then clear the window | planner | src/stage.ts | `makeCourse` | New test: the same seed with different events gives identical course outside the window | S1 | done |
| S4 Opening grade variants (climb, flat, descent) on a separate stream | small | src/stage.ts, tests | `roadProfiles`, `gradeScale` | All three occur over seeds, other section picks unchanged | S3 | done |
| S5 Legal-start search, per-event needs, seeded choice, spread report | mid | src/stage.ts, tests/placement.test.ts (new) | Design above, `megaEvent`, `mixSeed` | Over many seeds: no overlap with blocked spots, deterministic, spread of starts recorded here | S2, S3 | done |
| S6 Route sweep: every event, early, middle and late, on each grade, with a steering-only driver, boosted approaches and deliberate mistakes | mid | tests | tests/order-driver.ts, tests/crane-routes.test.ts | All legal routes reach the bay at the 29 s floor | S4, S5 | done |
| S7 Documentation: how events are placed | local | GAME_SYNTAX.md, AGENTS.md | Design above | Text matches code names | S5 | done |
| S8 Release: re-pick seed fixtures, browser tests, footage of each event at a non-opening position, version bump | planner | tests, package files, this plan | [Release checks](BRIDGE_OPENING_PLAN.md#release-checks), [versioning](../AGENTS.md) | Release checks pass | all | done |

## Acceptance

- Each of the six events is observed in the running game starting early, mid-course and late, on climbing, descending and flat road.
- No course shape depends on which event was chosen.
- `npm test`, `npm run build` and `npx playwright test --workers=1` pass.
- Normal-speed clips are shown to the owner with seed, delivery and event start.

## As built

- A clear stretch is 222 m from the start (truck: 50 m before its ramp to 64 m past it). It ends by 870 m.
- Besides the listed structures, drainage, roadworks and the alley also block a start. The truck keeps its whole 75 m warning clear of structures.
- A truck start is used only where the hill lets the jump clear the truck at ordinary and boosted speed; other draws are redrawn.
- The twin-van ramp and both vans are cleared together.
- Testing: `?eventAt=N` and `setEventStart(N)`. They do not check that the start is legal.
- Models: Sonnet 5.6 managed and did S3, S5 and S8; DeepSeek V4.1 Flash Free S1 (payloads) and S4; Qwen4 35B local S1 (ranges) and S7; Haiku 5.5 S2, S6, browser specs and the review.

## Evidence (2026-12-22)

- `npm test` 397 pass, `npm run build` passes, `npx playwright test --workers=1` 83 pass and 33 skipped by design.
- Courses built with `start = 0` were identical to the previous ones (3,240 compared) after S1, before opening grades and window clearing.
- Start spread over 2,400 courses (early under 150 m / mid 150-450 m / late): truck 704 / 363 / 1333; other events about 1135 / 136 / 1129.
- 18 normal-speed clips in `art/delivery/event-placement/` (untracked): each event early, mid-course and late, with climb, flat and descent rotated so each event is seen on all three. Seed and start are in the file name; all are delivery 1. Not all 54 event, position and grade combinations were watched; the route sweep in tests/placement-routes.test.ts covers more. The clips were recorded from a build that still showed v0.34.0.

## Freight obstacle (owner decision, v0.35.1)

v0.35.0 kept events off the freight window, so from delivery two they could only start early or late. The owner chose to let the event replace the freight obstacle when they overlap. This supersedes the freight entry under blocked spots. Events start mid-course (150-450 m) on 21% of 2,400 sampled courses, up from 6% for events other than the truck. About one later delivery in four loses its freight obstacle. Underpasses, roadworks, drainage jumps and the side alley still block parts of the middle.

## Effect on planned events

New events give their distances relative to `start`, clear their own window and declare their needs. Runaway Train needs a long parallel corridor, so its window is longer than the current events'.
