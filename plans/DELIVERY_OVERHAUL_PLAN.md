# Delivery overhaul plan (target v0.26.0, roadmap task P7)

Status: released in v0.26.0 (roadmap task P7), with fixes in v0.26.1 and v0.26.2 and a camera close-up in v0.50.1 ([src/delivery-camera.ts](../src/delivery-camera.ts)). Plan below is the original. Last updated 2026-12-18. One release at the end (see [versioning](../AGENTS.md#versioning)). Related roadmap tasks: G1 (players confused about the bay), G5 (bay geometry must match what is drawn), R2 (tips).

## Goal

Make the end of every delivery clearer, shorter and more rewarding.

1. Players sometimes land past or short of the 14 m scoring bay and think they failed for going too fast. Make the bay longer and make its length visible.
2. The delivery beat (camera orbit, score tally, idle tail) lasts 5 s and stops the action. Shorten it and overlap its parts.
3. Add a customer standing at the bay who catches the pizza, and a rider win pose, both chosen deterministically from the shift seed.
4. Show tips during play under the score, and fly one coin per tip from the screen centre to that tips plate when tips are earned.

Out of scope: a perfect-landing bonus (decided 2026-12-18), new scoring rules, new art pipelines, and any change to the clock, the miss penalty (6 s) or the mega events.

## Current state (read 2026-12-18, v0.25.0)

- **Bay.** `DELIVERY_START = 940`, `DELIVERY_END = 954`, `DELIVERY_HALF_WIDTH = 1.35` in [src/stage.ts](../src/stage.ts) (`TRACK_END = 1000`). A delivery counts when `distance` is inside the range, lateral offset is within the half width and `airHeight === 0` ([src/game.ts](../src/game.ts) around line 567). A miss fires at `DELIVERY_END + 12` (966), costs `MISSED_DELIVERY_PENALTY` (6 s) and resets to the checkpoint. At 44 m/s the bay is crossed in about 0.3 s. The `bay-jump` section ramp ends near 930 and `street-bay` near 916 (`stage.ts` lines 454 to 456).
- **Visual bay.** [src/delivery-zone.ts](../src/delivery-zone.ts) draws only two light curtains along the bay edges and one floating sign. There is no painted pad.
- **Delivery beat.** `DELIVERY_CUT = 5` ([src/game.ts](../src/game.ts) line 12). During the `delivery` phase the scooter brakes at 58 m/s² (stopped in under about 1 s), `deliveryTally` counts the time bonus from 1.25 s to 3.5 s, and the camera sweep in [src/world.ts](../src/world.ts) (about line 1029) eases in over 1.6 s and out over the last 1.1 s. The last 1.5 s has no events. `HUD` tally markup is `#delivery-tally` in [index.html](../index.html).
- **Tips.** Tracked live. [src/progression.ts](../src/progression.ts) calls `updateTips` ([src/tips.ts](../src/tips.ts)) on each cue and banks the balance at each event. Amounts: delivery 50, shortcut 15 (alley, rooftop), clean escape 15 or perfect 25 (one per course), close call 5, achievement 25, daily bonus. Tips appear only on the results screen. A rewarded ad can double the shift's tips after the shift.
- **Characters.** The courier ([src/assets/courier.glb](../src/assets/courier.glb)) and the three pedestrians (`commuter`, `market-shopper`, `record-shop-regular`, loaded by [src/pedestrians.ts](../src/pedestrians.ts)) share one rig: separate `Arm.L`, `Arm.R`, `Leg.L`, `Leg.R` nodes and a body. They have no skeleton and no baked animations, so poses are driven procedurally. The courier GLB has no separate head node (the jacket and helmet are one mesh).
- **Mocks.** The tips plate and the coin burst are mocked in [art/delivery/tips-burst-mock.html](../art/delivery/tips-burst-mock.html), built with the real HUD plate CSS and pixel fonts. It is a reference for look and timing, not production code.

## Design

### 1. Longer, visible bay

- Introduce separate constants for the scoring range so the progress gauge (`DELIVERY_START` is used as the gauge maximum and for the "m remaining" text) does not change by accident. Start with: scoring starts about 12 m earlier and ends about 20 m later, so the zone is about 46 m. Tune after step 2.
- Keep the miss threshold at the end of the scoring range plus the existing 12 m, and check it stays below `TRACK_END` and does not cross into the next section's connector.
- Paint a gold pad with chevrons along the full scoring length in `delivery-zone.ts`, plus the existing curtains. The pad is built from the same constants the simulation uses, so drawn and collision lengths cannot drift.
- Add an overshoot hint, for example "OVERSHOT · BRAKE EARLIER" for the brief window before the reset, using the existing `bayHint` logic in [src/main.ts](../src/main.ts).
- Check `bay-jump` and `street-bay` landing distances so a normal landing falls inside the zone with margin.

### 2. Shorter delivery beat

Target about 3 s total, from 5 s. Proposed timeline (all values are named constants, tuned in review):

| Time | Event |
| --- | --- |
| 0 to 0.7 s | Brake to a stop. Customer steps up. Rider throws the box at about 0.4 s. |
| about 0.9 s | Catch. "DELIVERED" stamp. Coin burst starts. Tally starts counting. Camera swoop reaches a hero frame. |
| 0.9 to 2.4 s | Rider and customer celebrate. Tally finishes at about 2.1 s. |
| about 2.8 s | Control returns. |

- Replace the literals in `deliveryTally` (1.25 s, 2.25 s) and the camera easing (1.6 s, 1.1 s) with named exports from `game.ts`, so the camera, tally and HUD all read the same numbers.
- Keep the running flow of `continuing` (the next section starts only after the beat). Decide in step 3 whether to return control while the tally still counts, based on a recorded comparison.
- Allow steering input to skip the remaining count (the total snaps to its final value), after a minimum 0.8 s so the catch is always seen.

### 3. Customer at the bay

- Place one customer beside the bay on the outer kerb side, outside the scoring width, at the same data the simulation uses (`course.deliveryOffset`, `center`, `elevation`). The customer stands beside the zone so the rider can never hit them.
- Pick the model (3 existing) deterministically from `seed` and delivery number, and never the same model twice in a row. Add a pure function `deliveryVariants(seed, delivery)` in a new `src/celebration.ts`, returning `{ customer, riderPose }`. No browser imports, so unit tests can run it in Node.
- Idle sway until the rider arrives, then the catch pose, then a reaction pose (arms up, hop, spin or hug). Reaction matches the rider pose.
- On a missed delivery nothing is thrown and no customer reacts.
- The pizza box reuses `looseBox` from `world.ts`: an arc with spin from the rider's rack to the customer's hands, then it attaches.

### 4. Rider win poses

- Three poses first, picked by `deliveryVariants`: fist pump (one arm up, two pumps, small wheelie), both arms up (a "V" with a sideways skid and confetti), and pizza-box flourish (a toss and re-catch before the throw). More can follow (drift salute, donut, thumbs-up) if the framework fits.
- Poses are functions of `deliveryTime` and a variant ID, applied in `world.ts` next to the existing delivery-phase rotation code.
- Reduced motion shows a static final pose, with the box already in the customer's hands.

### 5. Tips plate and coin burst

- Add a tips plate under the score in the right-hand HUD column. It has a mint trim, a coin icon, the label "TIPS" and the shift total. It reuses the `.plate` system from the HUD redesign ([HUD_REDESIGN_PLAN.md](HUD_REDESIGN_PLAN.md)). The number is the shift's total, the same value as the results screen, not the wallet balance. The doubled total from the rewarded ad is applied only on the results screen.
- On every tip-earning cue (delivery, shortcut, escape, close call, achievement) spawn one coin per tip, with a cap of 50 per burst for frame cost. Coins start invisible at the exact screen centre, pop into a small messy overlapping cluster (radius about 34 px at the 480 scale), then stream into the plate one at a time over about 1 s with slightly curved paths. The counter ticks up as each coin lands and the plate flashes.
- Labels such as "+50 TIP" at the centre for deliveries, and shorter labels ("+15 SHORTCUT") for others. Keep concurrent bursts queued so two cues in one second do not hide each other.
- Reduced motion skips the burst and updates the counter immediately.
- Implement the coins through the existing sprite system ([src/effects.ts](../src/effects.ts) `FX` and `sprites.add`) or a small canvas overlay, not DOM nodes, to protect the phone frame budget. Add a pixel coin sprite to [art/effects/build_effects.py](../art/effects/build_effects.py) and rebuild the atlas (`src/assets/effects.png`), as the HUD plan did for its icons.
- Read the amounts from the same `progression` snapshot (before and after each cue), never recompute them in rendering, so the HUD cannot disagree with the banked total.

## Work breakdown

| Step | Task | Output | Verification |
| --- | --- | --- | --- |
| 1 | Baseline: record delivery 1 on seeds 1, 3, 4 and 61 in landscape and portrait (approach, landing, tally, return to control), and grep every use of `DELIVERY_START`, `DELIVERY_END`, `DELIVERY_CUT` and `deliveryTime` (HUD, tally lights, camera, results, ads, session, tests) | `art/delivery/baseline/*.mp4` and a short list of coupled sites in this file | Clips viewable; list complete |
| 2 | Bay: new scoring-range constants, painted pad, overshoot hint, section tuning | `stage.ts`, `delivery-zone.ts`, `main.ts` | New unit tests: landing at the new start, at the new end and just past it; miss reset; progress gauge unchanged. Seed sweep like the v0.22.x pad checks. `npm test` |
| 3 | Delivery beat timing: named constants, shorter tally and sweep, skip on input, decide on control handoff | `game.ts`, `world.ts`, `main.ts` | Unit tests for the tally and phase length. Clips compared against the baseline in motion |
| 4 | `celebration.ts`: seed and delivery to customer and rider pose, no repeat | new module and tests | Unit tests: deterministic, never the same customer twice in a row, all variants reachable over 50 seeds |
| 5 | Customer: placement, idle, catch, reaction, miss case | `world.ts`, `pedestrians.ts` or a small new module | Placement tests (outside the scoring width, on the outer kerb side, seeds 0 to 100, section 0 and a later section). Clips |
| 6 | Box throw and catch | `world.ts` | Clip per variant; reduced-motion frame |
| 7 | Rider poses (three) | `world.ts`, `celebration.ts` | One clip per pose; reduced-motion frame |
| 8 | Coin sprite and atlas rebuild | `art/effects/build_effects.py`, `src/assets/effects.png` | [motion-preview.html](../art/effects/motion-preview.html) check; rights note in [RIGHTS.md](../RIGHTS.md) |
| 9 | Tips plate and coin burst (HUD markup, CSS, `main.ts` hooks) | `index.html`, `style.css`, `main.ts` | Browser test: counter equals `progression.snapshot()` after each cue, cap of 50, queued bursts, reduced motion |
| 10 | Audio: catch, cheer and coin tick through `audio.ts` | `audio.ts`, `art/audio/sounds.mjs` | Check the HUD message map in `main.ts` for new cues; mute and tab-suspend still honoured |
| 11 | Layout matrix | 360x640, 390x844, 820x1180, 1280x720, 1920x1080, short landscape (max-height 420) | Screenshots reviewed; tips plate does not overlap the callouts or the customer |
| 12 | Regression | updated selectors and timings in `tests/*.spec.ts`, including the manual-clock full-delivery test | `npm test`, `npm run build`, `npx playwright test --workers=1` |
| 13 | Performance | frame timings with a 50-coin burst and the customer on a throttled mobile profile, using [src/session.ts](../src/session.ts) | Numbers recorded in the evidence row |
| 14 | Final clip (normal speed, one per rider pose) with seed, delivery and inputs noted | `art/delivery/after/*.mp4` | Reviewed in motion against the baseline |
| 15 | Release | `npm version 0.26.0 --no-git-tag-version`, P7 evidence row, README controls and feel update if needed, commit, annotated `v0.26.0` tag, push | Owner go-ahead |

## Acceptance

- A rider who lands anywhere on the visible gold pad scores. The pad length shown equals the simulated scoring length, checked by a unit test that reads both from the same constants.
- A rider who overshoots sees a hint before the reset, and the miss still costs 6 s.
- The delivery beat is about 3 s (a measured value in the evidence row), the tally is finished before control returns, and steering can skip the remaining count.
- The customer never overlaps the scoring width, appears on the correct side at section 0 and a later section, and is deterministic by seed.
- The three poses and three customers each render in a recorded clip. Reduced motion shows static final poses, with no coin burst.
- The tips plate always equals the results-screen shift total (before any ad doubling). No cue pays twice (retry, reload and repeated results rendering already guarded by `progression`; add a regression test).
- No new hit or fairness regressions near the bay (G5) and no frame-budget regression on a throttled mobile profile.

## Risks and checks

- **Hidden couplings to `DELIVERY_START`.** The gauge maximum, "m remaining" text, tally light sign, checkpoint (900) and tests all use the current numbers. Step 1 lists them before any change.
- **Delivery timing in tests.** `DELIVERY_CUT` and the 5 s phase are used by the manual-clock full-delivery browser test (v0.24.3). Update it with the new constants, not with sleeps.
- **Phone cost.** 50 coins plus a character and a thrown box at once. Use sprites, cap the burst, and measure in step 13.
- **Camera framing.** The sweep must keep rider, customer and box in frame in portrait (the HUD plate sits at the top right).
- **Courier has no head node.** Head-nod poses are limited to the whole jacket-and-helmet mesh. Prefer arm and body poses.
- **Mega events.** Deliveries after a mega event, and a delivery inside an alley or rooftop route, must still end with the customer on the road side. Test one delivery of each mega event kind.

## Decisions

- 2026-12-18: perfect-landing bonus is out of scope.
- 2026-12-18: one release at the end (v0.26.0), not a split release.
- 2026-12-18: coin count equals tip amount, capped at 50 per burst, messy and overlapping near the screen centre.
- 2026-12-18: return control after the tally at 2.8 s. A fresh steering input can skip the count.
- 2026-12-18: score from 928 to 974 m inclusive and reset a miss at 996 m with the existing 6 s penalty.

## Steps 1–14 verification (2026-12-18)

Local integration branch after the Astra review fixes. Node 24.15.0 passed 220 unit tests and the production build. Serial Playwright passed 45 cases with 17 Chromium-only cases skipped in Firefox (8.6 min).

| Acceptance | Evidence |
| --- | --- |
| Pad and scoring | Boundary and width cases in tests/delivery-overhaul.test.ts and rendered pad extents in tests/delivery-overhaul.spec.ts |
| Overshoot | Browser hint between 974 and 996 m, unit reset and 6 s penalty |
| Beat and skip | 2.8 s configured, 169 steps measured (2.817 s versus 5.017 s), tally complete at handoff. Browser tests cover held steering, release and new press, and no input |
| Customer placement | tests/customer.test.ts checks both sides, later sections, movement and throw limits. The clock now advances through braking |
| Poses and reduced motion | Pose and burst tests pass. Seeds 87, 6 and 10 cover all three combinations. Late seed 3 holds the reduced-motion camera with no burst |
| Tips and results | Browser comparison before doubling plus tests/tips-no-double-pay.test.ts for retry, reload and repeated results |
| Fairness and frame budget | Unit and browser route checks passed. Six layouts checked. At 4× CPU throttle with 50 coins the beat p95 improved from 50.0–50.1 ms to 33.4 ms across three pairs |

[Clips, inputs, layout checks, performance measurements and limitations](../art/delivery/after/README.md). The owner confirmed both decisions and approved step 15 for v0.26.0.
