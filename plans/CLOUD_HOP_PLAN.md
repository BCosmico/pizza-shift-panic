# Cloud Hop

Status — Released as v0.38.0, 2026-12-23. Stays open for the owner listening check and the remaining release checks. Event ID `clouds`. An owner idea, outside the original eight mega events. Builds on [Mega event placement](EVENT_PLACEMENT_PLAN.md) (released) and the [shared integration work](BRIDGE_OPENING_PLAN.md#shared-integration-for-all-eight-events). Every distance below counts from the event's `start`.

A cloud-marked ramp throws the scooter far above the street. Clouds puff into existence ahead, and the rider steers from one to the next before dropping back to the road.

## Owner requirements (2026-12-23)

- A mega event ramp with a cloud icon that launches really high.
- The launch makes the clouds appear, with an animation and no pop-in.
- Jumps between clouds can be sizable and vary in distance and height, without compromising speed.
- The ramp may cover the whole road, so every rider is forced into the event.
- A fall costs the usual 2 seconds, like the other mega events.
- Landing every jump pays the usual mega event tip bonus. Missing one drops the rider onto the road.
- The event may run longer than the others. It must not reach the delivery bay, and a rider who gets it late needs time to find the bay and line up.

## Player sequence

1. From the event's start show CLOUD RAMP with an arrow toward the first cloud. The ramp spans the whole road and has a cloud icon on its deck and a floating cloud above it.
2. Launch at 54 m, peaking about 18 m up. The truck jump, the highest today, peaks at about 14 m. Clouds puff up ahead, nearest first.
3. Touch down on the first cloud at 96 m, 11 to 14 m up. The scooter rolls 6 m, the cloud squashes, and the rider is bounced to the next one automatically. The player only steers.
4. Repeat for 3, 4 or 5 clouds, chosen by seed. The HUD arrow points to the next cloud.
5. The last bounce drops to the road. During this fall the HUD already shows the delivery bay hint if the bay is next.
6. Touching the road after every cloud awards the clear.

Proposed layout:

| Clouds | Average gap | Final touchdown | Cleared stretch | Launch to road at 32 m/s |
| --- | --- | --- | --- | --- |
| 3 | 26 m | 205 m | 222 m | about 4.7 s |
| 4 | 28 m | 243 m | 260 m | about 5.9 s |
| 5 | 29 m | 281 m | 298 m | about 7.1 s |

Seeded variation: gaps of 24 to 34 m between clouds, keeping the total for each cloud count; cloud height 11 to 14 m, at most 2 m different from the previous cloud; sideways shift 1.5 to 3 m, to either side; cloud centres within 4 m of the road centre, and the first within 1.5 m so a rider launching from the road edge can reach it. Cloud half width 2.2 m. The last cloud always ends 39 m before the final touchdown.

Hops use a gravity of 55 at a 32 m/s pace, which gives a rise of about 5 to 7 m, and the last drop uses 32. The first build used the normal 20: the owner saw no bounce, because each hop rose only about 2 m. The launch uses about 40, so it can peak at 18 m and still come down onto the first cloud.

## Decisions

- **Speed:** the flight follows rider distance, like the bridge and train jumps, so any speed completes the same arc and boosts are never cut. The scooter stays at 32 m/s or more throughout.
- **One shared flight path:** `cloudPath(event, distance)` in `stage.ts` gives the height above the road for the whole route, like the game's other jumps, so the arcs are the same on hills. Simulation and rendering both read it. A cloud is missed only by steering, never by speed or grade. Clouds are drawn level, and the greybox must check that the 6 m roll still looks right on the steepest grade.
- **Miss:** the wheels must be within the cloud's half width for the whole roll. Otherwise the rider falls to the cleared road, the streak breaks and `cloudOutcome` becomes `'miss'`. It costs one normal wipeout (2 seconds, like a Street Collapse fall), charged once when the rider leaves the cloud, with no second crash on landing. The fall also follows rider distance: at most 38 m from 14 m up, so it ends inside the cleared stretch at any speed.
- **No way around:** the ramp reaches both road edges at its lip, including where the road is widest. Crossing the lip launches the rider even if they are still in the air from an earlier jump; today's ramps only launch a grounded rider.
- **Reward:** 300 points through the normal award path and the usual 15 escape tips, once per course. Each cloud landing adds a flat 50 points and refreshes the streak timer without raising the streak.
- **Kept out of other systems:** cloud flight does not count toward Biggest Jump, jump achievements, the Air Mail order or the height-based landing boost. An 18 m launch would make all of them trivial.
- **Edges:** at cloud height the road edge clamps steering without causing a crash.

## Placement and the delivery bay

- Final touchdown is at 820 m or earlier. That leaves 108 m, about 3.4 s at 32 m/s and 1.9 s at the 56 m/s boost cap, before the bay starts at 928 m.
- Existing blocked structures stay blocked. `eventSpanOf` needs the event's own length instead of the fixed `EVENT_LENGTH`.
- If the seeded cloud count has no legal start, drop one cloud and try again. Three clouds fit the same 222 m as other events, so start 0 is always legal.

Measured on 2,400 sampled courses (deliveries 1, 2, 4 and 6) with these limits: every course gets the event, 10% lose a cloud, and starts split 35% early (under 150 m), 31% middle (150 to 450 m) and 33% late. A fixed length of 280 m or more would leave 18% of courses with no legal start, which is why the count varies.

A model using the game's steering, with clouds alternating up to 3 m sideways, missed each centre by at most 0.16 m at 32, 44, 48 and 56 m/s for gaps of 24 to 34 m. It also covered 11 m sideways on the 54 m approach, ending 0.84 m off target at 56 m/s. These are models, so slice C6 must confirm them in the real simulation.

## Appearance and camera

- **Appearing:** each cloud grows from a few small puffs to full size with a slight overshoot, driven by rider distance after launch. The first is full size 20 m after the lip, and all are visible by 35 m. Each cloud disperses once the rider leaves it. Reduced motion uses a plain fade.
- **Camera:** the chase camera only follows part of the jump height. At cloud height it would sit almost level with the next cloud and hide its top. Add an event framing, like the train's, that keeps the normal view height above the cloud, then eases back to the road during the last drop. Test this first in the greybox, in portrait and landscape.
- **Visibility:** the next cloud must be readable in rain, where visibility is 98 m, and against bright, dusk and snow skies. The cloud top gets a landing marker.
- **Performance:** clouds are shared low-poly puffs, not particles or transparent layers.

## Required visual choices

For **each item**, generate **three distinct concepts in [ComfyUI](../art/comfyui.md)** and show them side by side as A, B and C at gameplay scale from the rider's viewpoint. Wait for the owner's choice before final art, and record the choice with its settings.

Items: cloud ramp, cloud icon (ramp deck and floating marker), cloud body, landing marker, puff-in effect, bounce squash, dispersal, falling pose and road landing effect.

## Sound

Cues: `cloudWarning`, `cloudLaunch` (rising whoosh), `cloudHop` (soft bounce, rising in pitch with each cloud), `cloudMiss`, `cloudClear`. Keep them above ambience and obey mute.

## Execution slices

Balanced setup, per the project-plans routing guide.

| Slice | Tier | Files | Goal | Done check | Depends |
| --- | --- | --- | --- | --- | --- |
| C1 Payload, `cloudPath`, event length and cloud count fallback; add `clouds` to `PROTOTYPE_EVENTS` | mid | src/stage.ts, tests/clouds.test.ts (new), tests/placement.test.ts | Contract for all other slices | Deterministic; every sampled course has a legal start; touchdown at 820 m or earlier; other events' starts unchanged | - |
| C2 Launch, hop, miss, clear, edge clamp and exclusions | mid | src/game.ts, tests/clouds.test.ts | Decisions above | Clear and miss at each cloud, at 32, 48 and 56 m/s, on climb, flat and descent; timeout in the air; retry; next connector | C1 |
| C3 Tips and session events | small | src/tips.ts (`escapeTips`), src/session.ts | Pay the usual 15 tips | tests/event-tips.test.ts passes with `clouds` in the prototype pool | C2 |
| C4 Greybox scene and camera framing | mid | src/clouds.ts (new), src/world.ts | Playable with plain shapes | Watched in the running game in both orientations; next cloud visible before each bounce | C2 |
| C5 HUD label, arrow and early bay hint | small | src/main.ts, src/stage.ts (`eventTarget`) | Route readable with sound off | Browser check at a late start; Air Mail unaffected in tests/orders.test.ts | C2 |
| C6 Route sweep | mid | tests/clouds-routes.test.ts (new), tests/support/placement-driver.ts | Early, middle and late starts, every district and grade, ordinary and boosted, deliberate misses, launches from both road edges, arriving airborne | Clean routes reach the bay on the 29 s clock, latest start included | C2, C5 |
| C7 Concepts, then chosen final art and sound | planner, then mid | art/cloud-hop/, src/clouds.ts, src/audio.ts | Replace every greybox part | Compared with the chosen concepts in the running game | C4, owner choice |
| C8 Release checks, live pool, syntax guide, footage, version bump | planner | src/stage.ts, GAME_SYNTAX.md, tests, package files | Ship | [Release checks](BRIDGE_OPENING_PLAN.md#release-checks) pass | all |

## Acceptance

- Clouds never pop in, and the next one is always visible before the bounce.
- A steering-only rider can clear every seeded layout at cruising and boosted speed.
- From the latest legal start, a scripted rider clears the event and then lines up with the bay on either side.
- A miss at any cloud lands on clear road and the ride continues.
- `npm test`, `npm run build` and `npx playwright test` pass. Normal-speed clips of a clear, a miss and a late start are shown to the owner.

## Risks

- Portrait framing at cloud height is the main unknown. If it does not read, lower the clouds before adding more camera work.
- Downtown buildings reach 19 m, so clouds may sit between facades. Clouds stay inside the road width.
- Adding an event changes seeded sequences, including daily routes. Test fixtures pinned to seeds will need new picks.

## Progress (2026-12-23)

- C1 to C8 are done and `clouds` is in `MEGA_EVENTS`. `npm test` 471 pass and 1 todo, `npm run build` passes, Playwright 70 pass and 5 skipped. Isolate the event with `?events=clouds,bridge` (add `&eventAt=N` to pin the start).
- Not checked: listening to the new sounds, motion playback of the clips, a slow-frame comparison with another event, ten transitions watched for mesh or sound growth, and rain, snow and muted play with the final art.
- [Concepts, choices and game clips](../art/cloud-hop/README.md). The five cues have their own synthesized sounds; nobody on the team has listened to them.
- A miss applies the normal wipeout: 2 seconds, 75 points and reduced speed. The 32 m/s floor covers made flights only.
- The bay hint shows on the last drop only when the touchdown is within 230 m of the bay.

### Open at release

- **Road-edge launch:** a rider at the edge who starts steering only at the lip can miss the first cloud (about 0.4% at 32 m/s, 78% at 56 m/s in a 600-seed probe). Steering from 20 m before the lip never missed. Recorded as a todo test.
- **Clock after a miss:** at cruising speed 69 of 288 scripted missed routes ran out of time.
- **Portrait launch:** the full-width ramp fills the lower half of the screen from about 50 to 55 m.
- **Readability:** the next cloud is small at about 30 m, mostly in portrait and against a snow sky.

## Owner decisions (2026-12-23)

- A fall costs the usual 2 seconds.
- The ramp covers the whole road.
- Wrecking Ball and Runaway Train should have paid the escape tip. Fixed separately from this plan; see `escapeTips` in [src/tips.ts](../src/tips.ts).
