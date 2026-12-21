# Delivery overhaul: acceptance cases

Prepared from the frozen interface in [DELIVERY_OVERHAUL_PLAN.md](../../plans/DELIVERY_OVERHAUL_PLAN.md) before the implementation merged. Cases that import the new exports (`BAY_*`, `BEAT_*`, `deliveryVariants`) fail to load until the merge. That is expected.

Files: [tests/delivery-overhaul.test.ts](../../tests/delivery-overhaul.test.ts) (Node), [tests/delivery-overhaul.spec.ts](../../tests/delivery-overhaul.spec.ts) (Playwright, Chromium, `?manualClock`), [tests/tips-no-double-pay.test.ts](../../tests/tips-no-double-pay.test.ts) (Node, passes today), [scripts/layout-matrix.mjs](../../scripts/layout-matrix.mjs), [scripts/perf-burst.mjs](../../scripts/perf-burst.mjs).

| Acceptance line | Proof |
| --- | --- |
| Landing anywhere on the gold pad scores | Unit: landing at `BAY_SCORE_START`, mid-zone, old bay edges, at `BAY_SCORE_END - 0.5` delivers; one metre before the start does not; outside `DELIVERY_HALF_WIDTH` does not. |
| Pad length shown equals simulated scoring length | Spec "the gold pad covers the same distances the simulation scores" reads the pad mesh extent against `BAY_SCORE_START/END`. The mesh name regex (`delivery pad`, `bay pad`, `gold pad`) is a guess: adjust it to the real name. The developers' own unit test on `delivery-zone.ts` (same constants) is still wanted. Manual: clip and the `art/delivery/after` stills show the pad ends. |
| Overshoot shows a hint before the reset | Spec "shows OVERSHOT · LINE UP SOONER between the scoring end and the miss reset": a frame in `(BAY_SCORE_END, BAY_MISS_DISTANCE]` shows the text in `#route`, none inside the zone. |
| The miss still costs 6 s | Unit: step past `BAY_MISS_DISTANCE` adds exactly `MISSED_DELIVERY_PENALTY` (+1 step), resets to checkpoint 900, no delivery. Spec measures the same jump in the browser. Unit: `BAY_MISS_DISTANCE = BAY_SCORE_END + 12`, below `TRACK_END`. |
| Progress gauge unchanged | Unit: `DELIVERY_START === 940`, the old bay lies inside the new zone. The gauge text and fill are not asserted in the browser. |
| Beat is about 3 s (measured) | Unit: `DELIVERY_CUT` in 2.5 to 3.5 s; the delivery phase ends after `DELIVERY_CUT` seconds of steps. Spec "lasts DELIVERY_CUT simulated seconds" counts steps in the browser. Report the number in the P7 evidence row. |
| Tally finishes before control returns | Unit: constants ordered, `deliveryTally().counted === timePoints` from `BEAT_TALLY_END`, which is at most `DELIVERY_CUT`. Spec: `#time-bonus` reads `+N / N` before the handoff step, and is not final at the catch. |
| Steering skips the remaining count | Spec: steering before `BEAT_SKIP_MIN` does not skip; steering after it snaps `#time-bonus` and `#delivery-total` to their final values and the score matches. Without steering the count runs on. |
| Customer never overlaps the scoring width, correct side at section 0 and a later section, deterministic by seed | Unit: `deliveryVariants` deterministic, valid, never the same customer twice running, all three customers and poses reached over 50 seeds. Placement geometry is not in my frozen interface: the developers' step 5 placement tests (seeds 0 to 100, section 0 and later, one delivery per mega event kind) are the proof. Manual: layout-matrix beat shots at section 0; clip for a later section and after a mega event. |
| Three poses and three customers each render in a recorded clip | Manual only: one clip per pose and per customer (step 14), seed, delivery and inputs noted. Reachability is unit-tested above. |
| Reduced motion shows static final poses and no coin burst | Spec "reduced motion shows no coins and updates the counter at once": `coinsLive` and `coinsQueued` stay 0 on every step, `#tips` correct on the first frame. The static final pose (box already in the customer's hands) is a manual screenshot check with `reducedMotion: 'reduce'`. |
| Tips plate equals the results-screen shift total (before ad doubling) | Spec: plate equals `tipsShift` once bursts land, after every tip cue chunk, and `#tip-total` equals `+tipsShift` on the results screen. Unit (passes now): ad boost doubles only the bank, the shift total stays undoubled. |
| 50 coins per burst cap, queued bursts | Spec: `lastBurstCoins` max is exactly 50 for the 50 tip delivery, `coinsLive` never above 50. Spec: delivery (50) and First Slice (25) in one moment gives `coinsQueued > 0`, and every coin still lands with plate equal to total. |
| No cue pays twice (retry, reload, repeated results) | `tests/tips-no-double-pay.test.ts`: repeated cues in one shift, retry then replay, reload, repeated snapshots, ad boost grant twice. Passes today. |
| No new hit or fairness regressions near the bay (G5) | Unit landing and miss cases above. A seed sweep of landing distances for `bay-jump` and `street-bay` is not in my files: it needs the section data, run it as in the v0.22.x pad checks. |
| No frame-budget regression on a throttled mobile profile | `scripts/perf-burst.mjs` (4x CPU, 390x844 at 2x): p50, p95 and max for the approach and for the beat with a 50-coin burst, plus the session report. Compare with the v0.25.0 numbers recorded the same way. Software WebGL timings are only comparable run to run on the same machine. |
| Layout: tips plate does not overlap callouts or the customer | `scripts/layout-matrix.mjs`: 360x640, 390x844, 820x1180, 1280x720, 1920x1080, 900x420 in play and at five beat moments. `overlaps.json` flags HUD box overlaps automatically. The customer is 3D, so overlap with it is judged by eye. |

## Cannot be fully automated

- Whether the beat feels about 3 s and the catch reads clearly: needs a clip watched in motion.
- Clips for each pose and customer, camera framing in portrait, static final poses under reduced motion.
- Customer placement beside the zone is geometry the developers can unit-test, but I could not write it without their placement API.
- Real mobile frame feel: CDP throttling on desktop software WebGL approximates it. A real phone run is better evidence.

## Assumptions to check at merge

- `#tips` text parses to an integer after stripping non-digits.
- `stepSimulation` steering input reaches the skip logic in manual mode.
- `coinsLive` counts coins in flight across all bursts, so the 50 cap means live coins.
- The overshoot text lands in `#route` (the existing bay hint element).
