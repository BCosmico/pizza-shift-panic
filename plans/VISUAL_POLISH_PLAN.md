# Visual polish

Status — Implemented locally on branch `dev-team/visual-polish-3d1de1`, 2026-12-20. Device performance, audio by ear and player preference (including the impact pause) remain open. Section 3 of the gameplay suggestions.

Make it easy to feel acceleration, judge how close a pass was and see the scooter take weight on touchdown. Keep the road, hazard warnings and gold bay readable even when boost, rain and Pizza on Fire overlap. All numbers below are starting values for playtesting.

## 1. Speed and close calls

Start with a fixed-seed recording of the current ride. Compare each change individually at normal speed in portrait and landscape.

- **Speed lines.** Reuse the four corner elements in [style.css](../src/style.css). Replace the abrupt boost toggle with a 90 ms rise and 180 ms fade. Keep faint streaks only near top speed, strongest on boost. Leave the middle 70% of the screen and touch prompts clear. Fade out at braking, wipeout and timeout.
- **Dynamic camera FOV.** Tune the existing speed and boost targets in [world.ts](../src/world.ts). Keep the current portrait and landscape FOV modes. Start with a boost expansion capped at 0.10 radians above cruising FOV, reaching 90% in 160 ms and settling in 300 ms. Use elapsed time for smoothing. Preserve delivery framing, previews and the gold bay sightline. With reduced motion, use a stable riding FOV per orientation and suppress streaks.
- **Near-miss feedback.** In [game.ts](../src/game.ts), remember the hazard side at the smallest clearance alongside each hazard gap. A crossing vehicle may have changed sides by the time the existing `near` award fires. Forward that side once through [main.ts](../src/main.ts) for a 140 ms edge streak and a short panned air rush in [audio.ts](../src/audio.ts). Keep the existing cue, score and callout. Merge overlapping sounds within 100 ms without dropping awards. Use centered sound if side is unknown. Respect mute, preserve warnings and omit the streak with reduced motion.

## 2. Scooter weight and road contact

Use the fixed-step touchdown that increments `run.jumps` to capture a single presentation event with time, contact point, surface and impact strength. Capture downward speed before it resets. Ordinary, rooftop and collapse landings have different award names. Never infer contact from two rendered frames or trigger twice from a simultaneous boost. Replace the old dust trigger once this is wired.

| Effect | First pass | Guardrail |
| --- | --- | --- |
| Suspension movement | Compress the sprung body and rider up to 5 cm over 60 ms, rebound once and settle by 240 ms. | Keep tires on the deck and hands on the bars. Compose with wheelie and brake poses. Never shift collision geometry. |
| Pizza box physics | Use one damped rack-relative offset. Add a small rattle at ramp seams, up to 3 cm lift on takeoff and a single settling tilt on landing. | Restore the base transform before the loose pizza, delivery toss, crash or garage preview takes ownership. Check every box style. |
| Landing dust | Reuse [effects.ts](../src/effects.ts) for a fan of up to six dust sprites on dry road, spray on wet contact, or short sparks on a hard metal landing. | Use actual deck height and known surface data. Default to dust when material is unknown. Never infer water from a nearby flood alone. |
| Persistent skid marks | Sample rear contact during sustained grounded skids and hard landings. Join samples into a tapered ribbon that fades over 1.5 s. | Pool 48 segments. Break at jumps, deck changes, recovery, bay resets and connectors. Follow road slope and avoid flicker or drawing over bay markings. |

With reduced motion, disable added body and box oscillation and airborne particles. Keep a short static contact mark. Test at low render rates with multiple simulation ticks per draw.

## 3. Exhaust, street reactions and crashes

- **Exhaust personality.** Keep the existing stacked boost flames and smoke. Add one small ignition puff and a 70 ms backfire on boost entry, with a warmer core at full boost. A boost refresh must not retrigger it. Reserve high-tier trails and colors for [Pizza on Fire](PIZZA_ON_FIRE_PLAN.md). Check the combined silhouette behind the rider.
- **Environmental reactions.** Place sparse newspaper, leaf and litter clusters along safe curbs using a cosmetic seed separate from route generation. Trigger once when the scooter passes within 2 m. Scatter away from the rider for at most 650 ms. Limit to two active clusters of four pieces. Avoid pickup colors, warning lanes, delivery zones and airborne triggers. Release clusters with the streamed course.
- **Crash aftermath.** Extend the existing slice and scrap burst and [wipeout animation](../src/wipeout.ts). Spin the visible wheel about its axle, bounce two slices and a few toppings against the local road, then fade before the 0.9 s recovery ends. Keep the loose box unique. Cancel on retry or phase exit. No debris can collide or obscure the return path.

Reuse the shared 420-sprite batch. Drop decorative litter and smoke first under pressure. No per-frame mesh creation, external services, new storage or asset downloads. Use original local art if the existing atlas needs more cells. Suppress new bursts, scatter and extra spin with reduced motion.

## 4. Optional impact pause

Prototype last behind an independent switch. Try 50 ms on a major wipeout only, once per crash. Exclude ordinary hits, close calls, landings, countdown, delivery and timeout. Compare against the same crash with the pause disabled. Keep it only if the impact reads better and steering recovery still feels immediate.

After processing the impact tick and its normal penalty, hold that pose. In the live frame loop consume the hold from elapsed time before feeding further time into the fixed-step accumulator. Account for residual time in the triggering frame, keep interpolation bounded and advance only the excess when a frame spans the end of the hold. Freeze presentation age as well. Never add held time back or alter the 60 Hz step. Sample current steering on resume. Clear the hold on pause, visibility loss, retry or phase change. Disable it for reduced motion and preserve exact manual-clock stepping.

## Verification and handoff

1. **Baseline and first implementation.** Record seed, variant IDs, delivery, inputs, viewport and frame timings for a boost and a crossing near miss. Implement section 1 first. Sections 2 and 3 share the effects budget. Defer section 4 until the other changes pass.
2. **Automated checks.** Run `npm test` and `npm run build`. Cover both pass directions, crossing traffic, simultaneous awards, all touchdown branches, interrupted poses and pool cleanup. Compare equal-tick replays with effects on and off for identical route, clock, score, tips, orders, combo and collisions.
3. **Timing checks.** Feed the live hold helper synthetic 30, 60 and 120 Hz frames and one long frame. A 50 ms hold in 100 ms of elapsed time leaves 50 ms for simulation. Verify one penalty, no catch-up, no lost steering and no hold carried across restart. Test the live loop separately from `?manualClock`.
4. **Browser and device checks.** Run `npx playwright test --workers=1`. Record normal-speed before and after clips for delivery one and a later connector, dry and wet landings, a rooftop, a crash, both bay approaches and maximum combo in rain. Check narrow portrait, landscape, reduced motion and muted audio. Verify tire contact, box handoff and readability of warnings and bay arrows.
5. **Performance and recovery.** Compare three matched mobile runs using [session reports](../src/session.ts). Target at most a one percentage point increase in the median share of frames over 34 ms and no growing mesh or particle counts across ten retries. If over budget, remove litter first, then shorten marks and reduce puffs. Revert each effect independently to its baseline. Leave impact pause off if any timing check fails.

No external blockers for the first pass. Device performance and player preference remain unverified. Record measurements, clips and remaining gaps here when implementation lands.

## Implementation record (2026-12-20)

Where each part lives:
- Contracts: `src/game.ts` adds presentation-only `run.touchdown` (captured on the step that increments `run.jumps`), `run.nearMiss` and `run.hazardSides`. The six seeded replay fingerprints in `tests/visual-polish.test.ts` match v0.28.0 exactly.
- Section 1: `src/speed-feel.ts`, the camera FOV block in `src/world.ts`, `src/main.ts` (speed lines and close-call streak), `src/audio.ts` (`airRush`), `src/style.css` and `index.html`.
- Section 2: `src/scooter-contact.ts`, `src/suspension.ts`, `src/landing-fx.ts`, `src/skid-marks.ts` and `src/skid-mesh.ts`. Skid ribbons come from the delivery brake skid and from hard cornering slip (`cornerSlip`, shared with the tyre screech), and never over the bay pad or connector.
- Section 3: `src/exhaust.ts`, `src/litter.ts` and `src/wipeout.ts`.
- Section 4: `src/impact-hold.ts`, used through `drainSteps` in the live loop. It is off unless the page has `?impactPause`. Major impacts are traffic, truck, freight, helicopter and flood.

Evidence:
- `npm test`: 289 pass. `npm run build` passes. `npx playwright test --workers=1` on the final branch: 67 passed, 31 skipped (Chromium-only specs on Firefox), 0 failed.
- `tests/visual-polish.spec.ts` covers speed lines, FOV in landscape and portrait, landing response, mesh count across ten retries, both close-call sides, and the impact pause in the fake-clock live loop. It passes 7 of 7 in Chromium.
- `browser.spec.ts` now expects hidden speed lines in its reduced-motion delivery run.
- Clips were recorded at game speed with `scripts/record-polish.mjs` (Playwright `page.clock`, no audio):
  - seed 1, delivery 1, landscape, with motion and with reduced motion
  - seed 2, delivery 2, portrait

Open:
- Mobile frame budget (three matched session reports).
- The air rush checked by ear.
- Wet spray, metal sparks and rooftop landings checked in the running game.
- Firefox coverage of the new behaviour.
- Whether the impact pause reads better. Keep it off until a player compares it.
- Boost speed lines are faint behind the TIME plate in landscape.
- Skid ribbons do not break on low decks below 0.15 m.


### Landing visibility follow-up (2026-12-20, after v0.29.0)

Playtest report: the landing response could not be seen in play. Recording seed 1, delivery 1 (touchdown at tick 1500, landing boost 115 to 168 km/h) confirmed it. The dust showed for about one frame, the 5 cm dip was a few pixels and the boost flame covered the contact point. The v0.29.0 tests only checked effect counts.

- Root cause: `landing-fx.ts` `spawn` declared a loop-local `speed` (the sideways fan speed) that shadowed the new carry parameter. Dust stayed where it landed and left the frame within ~100 ms at boost speed.
- Dust is now carried along the course direction `(centre slope, 1)` at the scooter's speed, with drag (`CARRY`, `CARRY_DRAG`), counted from the touchdown. In the browser it trails 0.6 m behind at 50 ms and about 4.4 m at 0.5 s. It lives 0.55 s and is larger.
- Camera thump: `thumpSize` / `thumpOffset` in `suspension.ts` drop the chase camera and its aim by up to 0.3 m over 50 ms, back to rest by 260 ms. It never accumulates into the eased camera, and it is skipped under reduced motion.
- Body dip raised from 5 cm to 12 cm (`MAX_COMPRESSION`), with a 30% rebound.
- The boost flame, ignition puff and backfire wait `FLAME_DELAY` (120 ms) after a touchdown, except under reduced motion.
- Landing bursts and tyre marks use the course heading, not the drawn scooter yaw, which includes the steering lean.
- Watched at normal speed: landscape, portrait and reduced-motion clips of seed 1, ticks 1440 to 1620, recorded with `scripts/record-polish.mjs`.
