# Neon Night Market district

Status — Released in v0.30.0, 2026-12-20 (merged to main; branch and worktree gone). Sections 1–4 done. The optional ambience (section 4) and evening weighting (section 5) were skipped. Open: a listening check of the new cues. This plan also owns the shared district registry that [Beach Boulevard](BEACH_BOULEVARD_PLAN.md) depends on, now in place (`DISTRICTS`, `DISTRICT_POOL`, `districtFor`, `freightEvent(section, seed, kind)` and per-district scenery builders in `src/scenery.ts`). Continues roadmap item G3 in [V1_ROADMAP.md](../V1_ROADMAP.md).

Deviations recorded during implementation: the second awning is at 434 m (at 428 a pad-boosted rider following the guides could not cross in time), and awnings are measured across the road. Each awning reaches 0.3 m past the centre, with guides at ±2.6 m. Kerbs taper over 18 m and may sit anywhere from 120 to 860 m, because 120–300 m was nearly always taken. Food carts roll with the rider's distance at top speed, not the clock, so boosts cannot move their pass point. They pass a centre-line rider 2 m clear, outside close-call range, and replace any pedestrian crossing within 40 m. Existing seeds and daily routes now draw different districts, as accepted. Evidence: the `Neon Night Market` row in V1_ROADMAP.md and `art/night-market/README.md#recordings`.

## Player experience

A crowded street market lit by paper lanterns and neon signs. Stalls press in from both sides, so the road feels narrower than Downtown and the rider has to thread through gaps. Food carts roll loose down the market's sloped streets. At dusk, at night and in rain the market glows. In daylight it reads through color and clutter: striped awnings, hanging flags, produce crates and steam. The rider should recognize the district within two seconds of the connector, in any of the six sky conditions.

All numbers below are starting values for playtesting.

## Naming

Use the district id `night-market` and the display name **Neon Night Market**. The course already has a `market` section variant (`market-alley`, `market-street`), a `market-stall.glb` and `market-shopper.glb` used Downtown, and a menu track called *Market*. Keep those names unchanged and never key district behavior on the bare word `market`.

## 1. Shared district registry (prerequisite for both new districts)

Today `makeCourse` sets `district: section % 2 ? 'Port Electric' : 'Downtown'` ([stage.ts](../src/stage.ts)), `freightEvent` picks cargo or gates from the same parity, and [world.ts](../src/world.ts) branches on `docks`. Replace the parity checks with a small registry before adding any market content.

- **District table.** Add a `DISTRICTS` list in `src/stage.ts` with id, display name and freight kind for each district: Downtown has gates, Port Electric has cargo, Neon Night Market has Stall Squeeze and Beach Boulevard has Tour Bus Pull-out. Expose `course.districtId` alongside the display name. HUD text and session reports keep reading `course.district`.
- **Rotation (decided 2026-12-20: random).** Each delivery's district is chosen at random from the shift seed and is never the same as the previous delivery's. This applies from delivery one, as with mega events. Add `districtFor(section, seed)` beside `megaEvent` in `stage.ts`, using the same chain pattern: one deterministic pick per delivery from `mixSeed(seed, index + salt)` over the district list minus the previous pick. Use a new salt so district and mega event picks are independent. The same seed and delivery always give the same district, so daily routes, replays and session reports stay reproducible. Delivery one still has no freight event, whatever its district. Existing seeds will get different districts from today, and this is accepted. A long shift may not show every district early. If playtesting finds a district too rare, consider a shuffled bag of four instead of independent picks, and record the change here.
- **Bay side.** `deliveryOffset` keeps alternating by `section % 2`, independent of district. Both new districts get both bay sides over a long shift.
- **Freight dispatch.** Turn `freightEvent` into a switch on the district's freight kind, keeping warning 350 m, settle by 405 m and pass at 420 m. Keep `freightPose`, the hit/clear handling in [game.ts](../src/game.ts) and the 300-point clear award shared. Each kind supplies its own panels and pose.
- **Scenery dispatch.** Move the Downtown and docks facade branches in `buildStretch` into one builder per district with the same signature, so each new district adds a function rather than another `if`.
- **Tests first.** Update [freight.test.ts](../tests/freight.test.ts), which asserts the parity rule, and the cargo checks in [browser.spec.ts](../tests/browser.spec.ts) to read the district from `districtFor` instead of parity. Browser tests that need a specific district pick a seed that produces it. Check that the same seed always gives the same sequence, that consecutive deliveries never repeat, that every district appears over many seeds with roughly even frequency, and that freight always matches its district. Until the new districts have content, restrict the pool to Downtown and Port Electric. Their courses, hazards and freight must be unchanged apart from which district each delivery gets.

## 2. Exclusive obstacles

Market obstacles appear only in Neon Night Market courses. Add them to the course in `makeCourse` after the shared hazards, keep the existing `freight.warning - 8` to `freight.distance + 32` traffic gap, and never place them on the bay approach, ramps, boost pads or the flat connector.

| Obstacle | Behavior | Rules |
| --- | --- | --- |
| **Runaway food cart** | New hazard kind `foodcart`. Starts at the curb at the top of a grade and rolls diagonally across the road, reusing `crossing`, `crossingLead` and `crossingDuration`. A bell rings and steam rises when it starts moving. | Two or three per course, seeded side, only on sections with a downhill grade. Hit uses the normal wipeout. A close pass counts as a near miss for Pizza on Fire. It never shares a 40 m window with a pedestrian crossing. |
| **Stall squeeze** | Freight event for this district. At the 350 m warning, two awnings fold down from opposite sides, staggered: one at 410 m and the other at 428 m. The open lane runs from one side to the other between them, a short slalom. | Seeded order of sides. Both awnings settle by 405 m, so braking or boosting cannot change the safe line. The alley bypass, when present, stays a high-risk alternative. One collision ends the event as `hit`. Clearing both gives the usual 300 points once. |
| **Stall kerbs** | Static stall fronts along the curb narrow the drivable road by about 1.5 m per side on stretches between 120 and 300 m, away from ramps. | Use the existing course width function so the simulation and renderer agree. Never narrow below the width needed to pass a parked taxi. Mark the edge with a bright painted curb that stays visible in rain. |

Collision height for `foodcart` follows the existing per-kind `top` table in `game.ts`, starting at 1.5 m so a full jump clears it. The HUD hint for the squeeze reads `SQUEEZE · LEFT THEN RIGHT` or the mirror. Keep warnings ahead of celebration text, as elsewhere.

## 3. Art (follow the [art quick start](../art/README.md#quick-start-for-a-3d-asset))

Load the game-graphics skill for each asset. Keep sources and build scripts under `art/night-market/` and runtime files under `src/assets/`.

1. **Fit sheet.** Before any concept, write `art/night-market/README.md` with footprint, height, ground contact, pivot and screen size for the food cart, the squeeze awning, stall kerbs and the lantern strings. Take measurements from the hazard data in step 2 and an in-game frame next to a taxi.
2. **Concepts.** Use the [ComfyUI setup](../art/comfyui.md) and save each API graph, seed and model as `art/night-market/concepts/*.api.json`, like `art/city/concepts/market.api.json`. Request three variants each of the food cart, a stall row and a district skyline. Compare at gameplay size, in daylight and at night. Pick original designs, not a real market or brand.
3. **Models.** Build the food cart (wheels with a rolling pivot, a steam vent point, about 400 triangles) and the squeeze awning (a hinge pivot along the top edge) in Blender with a repeatable `build_market.py`, as `art/vehicles/build_vehicles.py` does. Render previews beside the scooter for scale and check the GLB exports.
4. **Procedural scenery.** Stall rows, string lights and hanging signs repeat too often to use a GLB per instance. Build them with the facade and `batchMesh` helpers in `world.ts`, using a district palette (deep plum, teal, warm red, gold). Mount the lanterns on the existing `night-lights.ts` patches so they follow the `night` value. Add one or two textures (`market-awning.png`, `lantern.png`) through `art/city/paint.py`.
5. **Signs and effects.** Use the [effects workflow](../art/effects/README.md) for original pictographic signs (noodle bowl, skewer, lantern) with no readable real-world text, plus steam and lantern-flicker cells in the shared sprite atlas. Respect the 420-sprite batch.
6. **Sky conditions.** Check every condition. In daylight: unlit lanterns, saturated awnings, visible steam. At dawn and in snow: low lantern glow and frost on awnings. At dusk and at night: the full glow. In rain: lantern and neon reflections on the wet road. Hazards must stay readable against the stalls in all six.

## 4. Audio (follow the [audio workflow](../art/audio/README.md))

Load the game-audio skill.

- **Cues.** Add `cartBell` (a bright handbell, from a CC0 Freesound recording or a ZzFX patch in `sounds.mjs`) when a food cart starts rolling, and `awning` (a canvas flap and frame clack) for the squeeze warning. Map `freightWarning` for the squeeze to `awning` layered under the existing warning, so the shared alert stays recognizable. Record each Freesound source in the table in the audio README.
- **Ambience (optional).** Add a quiet crowd-and-sizzle bed, ducked under warnings and music, active only on market courses. Crossfade it across the connector. Drop it if it masks the cart bell on phone speakers.
- **Checks.** Run `npm run audio`. Compare the cart bell against the pedestrian bell and car horn at low volume. They must be told apart without looking. Test with mute and a hidden tab.

## 5. Optional evening weighting

After playtesting, if daytime markets feel flat, bias the sky draw for market courses toward dusk, night and rain without removing the other conditions. [atmosphere.ts](../src/atmosphere.ts) currently draws later conditions with `Math.random`. Switch the draw to a seeded generator first, so a seed replays the same skies, then add the bias. Skip this step if all six conditions already read well.

## Verification

1. `npm test`. Cover the random rotation (deterministic per seed, no repeats, even spread over many seeds), that Downtown and docks courses are unchanged, food cart crossing timing and collision height, the near-miss award, squeeze settle before 405 m, slalom clear, a hit on each awning, retry and connector resets, and that no market obstacle overlaps a ramp, pad, bay or crossing window. Check an early and a later market delivery, found by searching seeds with `districtFor`.
2. `npm run build`, then `npx playwright test --workers=1` (parallel workers starve software WebGL). Add a browser check that a market course shows squeeze panels at the simulated positions and hides them on the connector preview.
3. Record normal-speed clips from the rider's view: the connector into the market, a food cart crossing, the squeeze cleared and hit, in daylight, at night and in rain, in portrait and landscape. Check that visible awnings and carts match the collision data and that the gold bay stays readable among the lanterns.
4. Mobile budget: compare three matched runs with [session reports](../src/session.ts) against a Downtown baseline. Target at most a one percentage point rise in frames over 34 ms. Cut string-light density first if over budget.
5. Update `README.md` (districts section), [GAME_SYNTAX.md](../GAME_SYNTAX.md) (districts and freight) and the G3 row in `V1_ROADMAP.md` with evidence.

No external blockers. ComfyUI, Blender 5.3 and FFmpeg must be available locally for art and audio rendering.
