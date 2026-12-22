# Mega event placement

Status — Planned, 2026-12-22. Comes before [Runaway Train](RUNAWAY_TRAIN_PLAN.md) and the other planned mega events. No implementation or measurements yet.

The course and the mega event are separate. The course (climbs, descents, bends, sections, obstacles and freight events) is generated from the seed without knowing the mega event. The event is then placed on top of it, at a seeded point anywhere from the start to just before the golden bay.

## Owner requirements (2026-12-22)

- Course configuration and mega events stay separate.
- Climbs and descents belong to the course and vary. A mega event does not imply a hill.
- A mega event can appear at any time on a delivery, from the start until before the golden bay.

## Current state

- All six events are built at fixed distances in the first ~230 m ([stage.ts](../src/stage.ts) `makeCollapse`, `makeBridge`, `makeFlood`, `makeHelicopter`, `makeCrane`, `makeTruckEvent`).
- Fixed distances are repeated outside those builders: `openingClear` (hazards under 222 m), `megaSpan`, `BRIDGE_HINGE`, `BRIDGE_RECOVERY`, the event gaps in [market.ts](../src/market.ts) and the bridge range in [litter.ts](../src/litter.ts).
- `makeCourse` lets the event change which ramps and hazards it generates.
- Both `opening` variants climb and then descend (`roadProfiles`), so every event sits on a hill.

## Design

- **Start:** each event payload gets `start`, and every distance in it is `start` plus today's value. `start = 0` reproduces the current layout.
- **Order:** build the whole course first, then apply the event as a filter over its window. The event never changes the course's random draws.
- **Window:** from the event's first cue or object to the end of its recovery, today about 30 to 215 m after `start`. It ends by 870 m, leaving room to line up with the bay.
- **Clearing:** inside its window the event removes ordinary ramps, hazards, pads, kerbs, sand and litter. Bends, climbs and descents stay.
- **Blocked spots (default, owner may change):** the window does not overlap the underpass, the rooftop chain, the court finish or the freight event (342–452 m from delivery two). Events may also declare their own needs, such as a gentle grade for flood or canal water.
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
| S1 Add `start` to all six payloads and derive every repeated distance from it, no behaviour change at 0 | mid | src/stage.ts, src/market.ts, src/litter.ts | Current state above, `megaTarget`, `makeCourse` | `npm test` passes with no test edits | - | todo |
| S2 Game, renderer, audio and HUD read payload distances only, and a forced start works end to end | mid | src/game.ts, src/world.ts, src/bridge.ts, src/flood.ts, src/collapse.ts, src/helicopter.ts, src/crane.ts, src/scenery.ts, src/audio.ts, src/main.ts, src/orders.ts | S1, grep for `course.<event>` and fixed distances | `npm test`, `npm run build`, each event played at `?eventAt=500` | S1 | todo |
| S3 Build the course without the event, then clear the window | planner | src/stage.ts | `makeCourse` | New test: the same seed with different events gives identical course outside the window | S1 | todo |
| S4 Opening grade variants (climb, flat, descent) on a separate stream | small | src/stage.ts, tests | `roadProfiles`, `gradeScale` | All three occur over seeds, other section picks unchanged | S3 | todo |
| S5 Legal-start search, per-event needs, seeded choice, spread report | mid | src/stage.ts, tests/placement.test.ts (new) | Design above, `megaEvent`, `mixSeed` | Over many seeds: no overlap with blocked spots, deterministic, spread of starts recorded here | S2, S3 | todo |
| S6 Route sweep: every event, early, middle and late, on each grade, with a steering-only driver, boosted approaches and deliberate mistakes | mid | tests | tests/order-driver.ts, tests/crane-routes.test.ts | All legal routes reach the bay at the 29 s floor | S4, S5 | todo |
| S7 Documentation: how events are placed | local | GAME_SYNTAX.md, AGENTS.md | Design above | Text matches code names | S5 | todo |
| S8 Release: re-pick seed fixtures, browser tests, footage of each event at a non-opening position, version bump | planner | tests, package files, this plan | [Release checks](BRIDGE_OPENING_PLAN.md#release-checks), [versioning](../AGENTS.md) | Release checks pass | all | todo |

## Acceptance

- Each of the six events is observed in the running game starting early, mid-course and late, on climbing, descending and flat road.
- No course shape depends on which event was chosen.
- `npm test`, `npm run build` and `npx playwright test --workers=1` pass.
- Normal-speed clips are shown to the owner with seed, delivery and event start.

## Effect on planned events

New events give their distances relative to `start`, clear their own window and declare their needs. Runaway Train needs a long parallel corridor, so its window is longer than the current events'.
