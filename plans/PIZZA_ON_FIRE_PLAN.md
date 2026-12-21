# Pizza on Fire

Status — Implemented locally. Physical-device checks and the five-player playtest remain open. Updated 2026-12-20.

## Player experience

Give riders a reason to take the next risk even with plenty of time left. Thread past a car, smash a crate, land a jump and watch the scooter heat up. Reach ten actions for Pizza Inferno and bring the streak to the customer for a bonus. Keep steering as the only riding input.

## Rules

The thresholds and four-second window follow the original pitch. The banking amounts and edge cases below are starting values for playtesting.

| Actions | Score multiplier | Rider feedback | Bonus at delivery |
| --- | --- | --- | --- |
| 0–1 | ×1 | First action lights the meter | 0 |
| 2–3 | ×1.5 | Yellow sparks | 50 |
| 4–5 | ×2 | Orange exhaust | 100 |
| 6–7 | ×3 | Flaming wheels | 200 |
| 8–9 | ×4 | Short fiery pizza trail | 300 |
| 10+ | ×5 | Pizza Inferno! | 400 |

- Each close call, smashed crate, scored jump landing, successful freight encounter and successful mega event counts once. Use existing hazard and outcome guards. A ramp launch, midair chain, ordinary drop, pad, pizza catch or passive distance earns no action.
- Treat a landing and its rooftop or collapse awards as one action. Sum the applicable base points before multiplying. A perfect collapse replaces the ordinary escape award. A truck clearance advances the streak with zero direct points, preserving its current scoring. A separate scored landing still counts.
- Increment first, then apply the new tier to that action only. Round once to the nearest integer, with halves up. Process distinct same-tick actions in simulation order. Example — a close call (+150), crate (+165), close call (+225) and crate (+220) total 760. Deliver immediately for another 100 on top of normal delivery rewards.
- Refresh the window to 240 active riding ticks per action. An action 239 ticks later continues it. At 240 ticks expire before scoring. Pauses freeze the timer. Use simulation ticks, independent of frame rate and penalty seconds.
- Break on a real wipeout, fall, missed bay, timeout or restart. Keep earned points and existing deductions. Preserve base awards but suppress combo credit during impact recovery. A hit clears any streak built earlier that tick. Repeated impact cues cannot trigger extra resets or deductions.
- On the successful bay tick, process valid landings first, bank the live tier bonus once, then clear the streak. Preserve the existing timeout precedence. No banking on a miss, expired streak or timeout. No building during the celebration or connector. Start each delivery cold.
- Keep all other score values unmultiplied, including pads, catch, delivery and time remaining. Leave tips, achievements, boost, steering, clocks, daily seeds and saved records intact. Existing score records remain valid, though future scores will be easier to beat.

## Scoring contract

Keep the existing order in [step](../src/game.ts). Decrement a live timer once at the start of each active riding tick, before any award. Clear the count when it reaches zero. A new action sets it back to 240. Two actions on the same tick see no time pass between them. The count can exceed ten, but the multiplier and bank stay capped.

| Award site, in simulation order | Base points | What consumes one action |
| --- | ---: | --- |
| `updateJump` | `Math.round(peakHeight * 45)` plus applicable extras | One scored touchdown. Add 250 for rooftop and either 500 for perfect or 250 for escape when awarded. |
| `updateTruck` | 0 | First clear only. Cars struck by the truck give nothing. |
| `updateFlood`, `updateHelicopter`, freight | 300 each | Each guarded clear. Individual swings and the helicopter crash give nothing. |
| Hazard loop, in course array order | 110 or 150 | Each distinct crate half smashed or each existing close call. A smashed pair cannot also earn a near miss. |

Keep the existing rounding of height points. Round the multiplied group only once. For example, a 3 m rooftop landing as action two gives `round((135 + 250) × 1.5) = 578`. The two halves of one crate pair from cold give 110 then 165. An intervening catch adds 200 without refreshing the timer.

### Tick and phase boundaries

- Build only in `phase === 'run'` with `deliveries === section`, no fall and zero impact after the existing impact countdown. A real hit clears the streak inside `hit` after its immunity guard. Also clear on entry to a fall, even if immune. Do not exit the tick early or change collision processing.
- A landing before a wall hit keeps its multiplied award. Apply the usual 75-point deduction floored at zero and the two-second penalty. Later awards that tick receive base points only. A hit before the bay leaves nothing to bank.
- Keep the existing timeout checks, including during a fall. An action scored before timeout keeps its points. Timeout wins over a simultaneous bay arrival. Clear before the six-second miss penalty can branch into recovery or timeout. Preserve the course's used hazard and event guards on recovery.
- On success, snapshot the bonus before clearing the live count. Add it with the 500 delivery points and 25 per whole remaining second before emitting `deliver`. Expose the snapshot through `deliveryTally` throughout the beat. Its total already includes the bonus through `run.score`. Clear the snapshot at the cut back to riding. Initialize all three fields to zero on creation and retry.

### Presentation contract

Post the full award before emitting its cue so [records](../src/records.ts) and [daily progress](../src/progression.ts) see the peak even if a later hit reduces it. Pass an optional award alongside the existing cue to the synchronous callback. Capture base points, paid points, count and previous and new tier at the award site. Keep cue names and submission to progression and session tracking unchanged. A zero-point clear can cross a tier without printing “+0”. A base-only award during recovery cannot trigger a tier accent.

Read the persistent meter from the final simulation state. Keep transient award text separate from warnings. If several awards compete, display the last eligible award and retain all points in the score. Give warnings priority over celebrations for their full display duration. Impacts also take priority over celebrations. Drop suppressed accents and callouts instead of replaying them later. Clear pending feedback on a break. At ×5, trigger Inferno on entry only, including after a fresh climb. Use a static meter and numbers under reduced motion.

## Implementation order

1. **Simulation and unit tests.** In `src/game.ts`, add streak count, ticks remaining and banked delivery bonus to `Run`. Centralize tier lookup, qualifying awards and resets. Use the actual award sites rather than counting presentation cues. Check fall entry separately from the impact guard. Extend `deliveryTally` to expose the banked amount without adding it twice. Cover the rules below before starting presentation.
2. **Readable scoring.** In `index.html`, `src/style.css` and `src/main.ts`, place a compact count, multiplier and shrinking four-second bar beside the score. Hide at zero. Show the next threshold after action one. Keep the tips plate, route hints and danger messages clear. Replace fixed point text for qualifying actions with actual awarded values captured at scoring time. Show the banked bonus as a separate tally item only when positive. Keep the existing 2.8-second beat and skip behavior.
3. **Effects and sound.** Drive pooled scooter effects in `src/world.ts` from the current tier. Keep road markings visible. In `src/audio.ts`, play a short rising accent on tier increases, once per tier crossing, with hazard warnings taking priority. Show the Inferno callout only when entering ×5. Under reduced motion use a steady color and numeric meter without trails or flashes. Respect mute. Clear effects immediately on reset.
4. **Balance and document.** Compare identical input traces with and without combo scoring. Log eligible action gaps, peak tier, bonus share and bank rate in the test harness. Check main street and alley routes, all four mega events, and deliveries one and four or later. Confirm ×5 is reachable on a normal generated course and check whether the final approach routinely exhausts the window. Tune only after reviewing the traces. Document the final rules in `README.md` and record relevant verification in `V1_ROADMAP.md`.

## Acceptance and verification

### Deterministic fixtures

| Setup | Expected result |
| --- | --- |
| First close call at tick 0, crate at tick 239 or 240 in separate runs | Totals 315 or 260 respectively. Pausing between actions consumes no ticks. |
| Both crate halves, either order, repeated contact | Update the paired-crate test in [game.test.ts](../tests/game.test.ts) from 220 to 275. Still exactly two smash cues and zero hits. |
| Count one, truck clear then 3 m ordinary landing | Clear pays zero at ×1.5. Landing pays 203 at action three. |
| 3.03 m ordinary landing at action two | Round 136.35 to 136 base points, then pay 204. Multiplying the raw height points first would give 205. |
| Four-action example, five whole seconds left, no other points | 760 + 100 + 500 + 125 = 1,485. Tally starts at 1,360 and finishes at 1,485 even when skipped. |
| Count nine, action ten followed by eleven | Both pay ×5, only one Inferno entry, bank 400 once. |
| Bay reached 239 or 240 ticks after action two, no further awards | Bank 50 or zero respectively. A qualifying landing on the expiry tick starts at one. |

### Implementation checks

- [x] Node and browser tests cover every threshold, ×5 cap, odd-point rounding, the 760-point example, timer boundaries, pause, multiple events in one tick, duplicate contacts, rooftop and collapse grouping, truck clear and unsuccessful events.
- [x] Test wipeout, fall, miss with recovery, fatal miss, timeout, retry, connector and next delivery. Verify a last-tick landing, tally skip and catch cannot duplicate the bonus. Assert unchanged tips, base penalties and record handling.
- [x] Verify peak and daily scores after an award followed by a same-tick hit, immediately after banking and after reload. Test warnings before and after a tier crossing in one tick and on subsequent ticks while the warning is active. The meter stays current throughout.
- [x] Check the fixed +300 flood and helicopter expectations in [browser.spec.ts](../tests/browser.spec.ts). Keep a cold clear case and add a multiplied clear with a known prior count. Assert the displayed delta against that award, even when another event follows in the same frame.
- [x] Run `npm test`, `npm run build` and `npx playwright test --workers=1` on Node 24. Add manual-clock browser coverage for tier changes, expiry, warning priority, banking and reset. Inspect portrait and landscape in Sharp and Retro, muted and reduced-motion modes.
- [ ] Record seed, delivery, inputs, score breakdown and frame timings for a successful streak and an interrupted one. Compare mobile frame times against baseline. Reduce particles first if performance drops.
- [ ] During the five-player test in `TASKS.md`, ask what built and broke the streak after play. Aim for four of five to explain it and retain the existing target of four finishing by attempt three without coaching.

### Balance evidence

Replay the same seed and per-tick steering against the baseline and candidate. Verify identical movement, hits, clocks and delivery outcomes. Report the extra action points and bank separately. Compare the number of positive banks to successful deliveries and record the gap from last action to bay in ticks. Include at least one unmodified course trace reaching ×5 and one banking a bonus. If either is missing, leave balance open and report where streaks ended before changing thresholds or course data.

Measure frame times in real time on the same device, quality and route. Compare slow frames and any automatic resolution drops using [session.ts](../src/session.ts). Keep manual-clock captures for state verification only.

### Local results

On 2026-12-20, Node 24.15 passed 227 tests and the production build. Serial Playwright passed 52 with 24 configured skips. The combo-specific browser cases run in Chromium.

Run `node scripts/combo-balance.mjs <baseline-checkout>` with a checkout at `7b5ab48`. The [trace script](../scripts/combo-balance.mjs) records the inputs and prints the gaps between actions. All eight replays matched movement, hits, time, phase and delivery count on every tick. Delivery four starts with a fresh rider on section three to isolate course difficulty.

| Seed / delivery | Steering | Event | Peak actions | Original score | Extra action points | Bank | Final score | Last action to bay (ticks) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 / 1 | Optimized | Flood | 16 | 3,578 | 6,034 | 400 | 10,012 | 0 |
| 1 / 4 | Optimized | Truck | 20 | 4,050 | 9,292 | 400 | 13,742 | 10 |
| 4 / 1 | Optimized | Collapse | 16 | 3,975 | 6,242 | 400 | 10,617 | 58 |
| 5 / 4 | Optimized, alley | Helicopter | 14 | 3,903 | 5,929 | 400 | 10,232 | 34 |
| 2 / 1 | Straight | Truck | 3 | 649 | 150 | 0 | 799 | Timeout |
| 3 / 1 | Straight | Truck | 7 | 1,749 | 1,050 | 200 | 2,999 | 73 |
| 5 / 4 | Straight | Helicopter | 1 | 150 | 0 | 0 | 150 | Timeout |
| 7 / 4 | Straight | Flood | 2 | 300 | 75 | 0 | 375 | Timeout |

Five of five successful traces banked points. The optimized routes used a steering search and earned 62–71% of their score from multipliers and banking. The straight routes steer only toward the bay after 890 m. Three timed out. Keep the original thresholds until player testing shows whether the rewards feel proportionate.

Real-time measurements used Chromium with a 390 × 844 touch viewport in Sharp mode at 1× pixel density. Instrumented builds ran the same straight steering policy through the normal frame loop. On delivery one, seed 3 finished with two hits at 55 FPS before and 53 after (16/1,500 and 17/1,458 frames over 34 ms). Seed 2 timed out with four hits at 51 FPS before and 52 after (13/1,230 and 13/1,243 slow frames). Canvas width stayed at 390. One sample per build and route cannot establish a performance trend. Check physical phones before tuning particles.

## Handoff

Implementation and automated checks are local. The [playtest checklist](../TASKS.md) covers the remaining five-player and device checks. Keep G1 open. No new services, external assets or save migration are required. To roll back, revert the scoring and presentation changes together, preserving player profiles.
