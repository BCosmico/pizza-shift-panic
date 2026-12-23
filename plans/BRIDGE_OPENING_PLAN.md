# Bridge Opening

Status — Released in v0.32.0, 2026-12-21. Bridge Opening joins the five-event rotation. Use `?events=bridge,truck` to isolate the encounter in a playtest tab. This release rerolls some seeded routes.

Line up with the rising leaf of the drawbridge and jump onto its fixed receiving leaf across the canal. The timing comes from committing to the ramp before the striped gate, with automatic takeoff.

## Player sequence

At 18 m sound the warning and show BRIDGE RISING. The marked leaf rises from 45 to 90 m on the seeded side and locks before the hinge at 100 m. The scooter launches at 125 m and lands near 170 m on the receiving leaf, which spans 165 to 178 m and is 9 m wide. The final warning sound is planned as twin bells.

## Simulation and guidance

Build a ramp from hinge to lip. Drive the mesh and support height from the same hinged profile. Cut out the underlying road over water. Use a target landing distance and validate the arc against both opening grades. The unraised lane ends at a soft barrier. Guide to the ramp center with jump enabled, then center the landing.

A missed ramp or short landing uses the collapse fall recovery once, returning on dry road at 178 m. Only a touchdown on the steel receiving leaf earns the bridge clear alongside normal jump points. Recovery gives zero points.

## Art and sound

The selected [Harbor Works concept](../art/bridge-concepts/01-harbor-works.png) uses blue steel, yellow hydraulic barrels, steel rods and amber warning lights. Two jacks pivot at fixed mounts beside the raised lane and extend with the leaf from 45 to 90 m. The striped gate stays on the low lane. The passing boat, hydraulic groan and landing bell remain planned.

## First implementation and acceptance

Start with a playable greybox and a steering-only driver in both directions. Check hinge continuity and tire contact at low speed and maximum boost. Try both lip edges, steering off midair, barrier contact and pause during lift. Confirm no road shows through the gap.

- The leaf rises from 45 to 90 m and locks 10 m before its hinge. It is 25 m long and 4.6 m wide, rises 3 m, and launches from 125 m over a 40 m gap. Its center is 3.2 m to the seeded side. The opposite gate slows the scooter at 122 m. A fall returns the rider to 178 m and costs one wipeout. A clear adds 300 base points to the touchdown award.
- [Event tests](../tests/events.test.ts) drive both mirrored lanes at ordinary and boosted speeds on deliveries 1 and 4. They check a metal touchdown around 170 m, a single award, time left at the bay, and one fall with zero points on the wrong side. A touchdown beside the leaf falls into water. A touchdown beyond the leaf earns only the ordinary landing award. Uniformity uses five binomial standard deviations of the expected event count.
- A separate steering-only sweep cleared the opening through 222 m without a crash in 1,600 runs across all four districts, both road profiles, both sides, deliveries 1 and 4, and 32 and 56 m/s approaches.
- Chromium rider-camera replays use seed 1002, delivery 1, Retro at 960 × 540. On the right leaf, the scooter launches at 125.1 m and lands at 169.9 m for 593 points. On the left, the gate slows it before one fall at 125.3 m. The miss recovers at 178 m with zero points. The silent clips play at simulation speed. [Clear](../test-results/bridge/final-seed-1002-delivery-1-clear.mp4) · [Miss](../test-results/bridge/final-seed-1002-delivery-1-miss.mp4)
- Firefox also produced the 593-point clear at 390 × 844 with reduced motion and confirmed that playtest progression stays in session storage. The final build and all 329 unit tests passed. Serial Playwright on the first greybox build passed 68 tests, with 31 skips and one existing delivery timing test that passed on its own. Chromium and Firefox bridge checks ran again on the final build.
- The Harbor Works lift was checked on both mirrored sides and opening profiles. Both rods stayed attached throughout the lift, extended monotonically and held their lengths after lock. The test also verified that the piston meshes are disposed with their course root.
- Chromium recorded a 593-point clear with seed 1002, delivery 1, in Retro at 960 × 540. The rider touches down on steel before reaching asphalt. [Rider-camera clear](../art/mega-events/bridge-clear.mp4).
- A canal fall throws up a foam burst and arcing spray at water contact, followed by an expanding ripple. Reduced motion uses a stationary foam burst and fading ring. [Splash close-up](../art/mega-events/bridge-splash.mp4).

## Shared integration for all eight events

Suggested rollout order follows. Build the shared course and test support with Bridge Opening. The other seven can then be prototyped independently. Each joins the live pool only after its checks pass.

1. Bridge Opening — Line up with the rising half of a drawbridge and land across the canal. The timing comes from committing to the ramp before the striped gate, with automatic takeoff.
2. [Wrecking Ball](WRECKING_BALL_PLAN.md) — Read a swinging ball’s shadow and slip behind its return arc. The ball sweeps across the street instead of dropping vertically.
3. [Runaway Train](RUNAWAY_TRAIN_PLAN.md) — Race a locomotive on a parallel track, then jump its wagons where the rails cut across the avenue.
4. [Fire Brigade](FIRE_BRIGADE_PLAN.md) — Dodge an engine crossing from a side street, then jump the charged hoses behind a second parked engine.
5. [Emergency Landing](EMERGENCY_LANDING_PLAN.md) — Follow an emergency detour as a small cargo plane lands ahead and blocks the main avenue.
6. [Tornado Trouble](TORNADO_TROUBLE_PLAN.md) — Steer into a crosswind while avoiding two objects thrown out of a moving funnel.
7. [Building Demolition](BUILDING_DEMOLITION_PLAN.md) — Dive through a temporary underground service tunnel as a tower folds over the street, then steer out through daylight.
8. [Monster Mayhem](MONSTER_MAYHEM_PLAN.md) — Thread between an original pizza-loving creature’s feet, then escape as it bends toward a rooftop pizza sign.

### Course and simulation

- Extend [stage.ts](../src/stage.ts) and [the syntax guide](../GAME_SYNTAX.md) with one typed payload per event. Keep exactly one payload per course, uniform selection excluding the previous event, and delivery one eligible. Use a separate seeded stream for each layout. Simulation and presentation each assemble the course independently. Keep district, weather and freight draws independent. Do not select events based on local performance or settings.
- Give each new encounter the opening through 222 m. Extend openingClear, ramp selection, megaSpan and district exclusion checks. Remove the ordinary opening ramp, early fork and conflicting traffic. Exclude pads, kerbs, beach hazards and obstructing scenery from the playable corridor and recovery. Preserve the road profile, later approach, freight window, bay and flat connector.
- Store distances in metres and offsets from road center, negative left. Start with safe lane centers at ±3.2 m. Check actual road width and rider margins. Share pose, deck and collision helpers with [world.ts](../src/world.ts). Keep the 60 Hz [simulation](../src/game.ts) authoritative. Test swept contacts for fast motion. Extend eventTarget with the next safe offset and jump flag, then use it for arrows, [order feasibility](../src/orders.ts) and route drivers.
- Emit warning, action, hit and clear cues at threshold crossings. Track pending, hit or clear per delivery. First damaging contact uses the existing wipeout cost once and suppresses clear. Respect timeout during recovery. Start with 300 base points per clean escape through the existing scoring path. Count the escape once for Pizza on Fire, preserve legitimate jump points and check same-tick stacking. Pay the usual 15 escape tips once per course by adding the event's clear cue to `escapeTips` in [tips.ts](../src/tips.ts), and nothing again on a bay retry. Reset on a new course or shift.
- In [main.ts](../src/main.ts) prioritize the safe direction over combo text. Provide shape plus color and a visible route with sound off. In [audio.ts](../src/audio.ts) keep warnings above ambience, obey mute and stop loops on pause or exit. Reduced motion removes shake, flashing and decorative debris while preserving hazard timing and readable contact bounds.
- Build only the selected scene under its streamed course root. Pool particles, limit moving meshes and release old resources on transition. Use original local assets, no network services or new save fields. Keep gameplay identical on low-end devices. Remove cosmetic debris first if performance slips.

### Release checks

1. In [events.test.ts](../tests/events.test.ts) replace fixed 20–30% bounds with a tolerance based on expected count N / pool size, for example five binomial standard deviations across independent seeds. Check first and later deliveries, exclusivity, repeatability, no adjacent repeats and reachability. Compare independent course builds. Search for representative seeds by event and driver behavior. Recheck order routes, combo callouts, clock, district and visual baselines before replacing any fixture.
2. For each event cover both sides, both opening profiles, every district, delivery one and a later delivery at the 29 s floor. Run ordinary and boosted approaches, deliberate mistakes, pause, timeout, retry and the next connector. Prove a legal steering-only route to the bay with time remaining. If a cue comes too late for a full lane switch, move it earlier or widen the route. Keep the delivery clock unchanged.
3. Run `npm test`, `npm run build` and `npx playwright test --workers=1`. Record normal-speed success and failure clips from the rider camera with seed, delivery, inputs and viewport. Inspect portrait, landscape, reduced motion, muted play and adverse weather. Compare slow frames over 34 ms with an existing event on the same device. Check ten transitions for growing mesh or sound counts.
4. Adding an ID remaps seeded event sequences, including daily routes. Coordinate pool changes at release boundaries, document the affected build and verify same-build daily retries. Keep existing saves and rewards intact. If a candidate fails, keep it out of the shipped pool. For a live regression restore the previous tested pool and matching fixtures together.
