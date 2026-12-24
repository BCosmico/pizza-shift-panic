# Progression and replayability

Status — Released in v0.28.0. Player checks remain open. Updated 2026-12-20. Related roadmap items R1–R6 and G1.

Give each delivery an optional goal, give tips more uses and end each shift with a memorable description of how the player rode. Keep steering as the only riding input. The rewards, prices and thresholds below are proposed playtest values.

## 1. Special orders

From delivery two, put one optional order on the connector before each course. Leave delivery one clear for the existing tutorial. Example — **Air Mail · 3 s airborne · +20 tips**. Accept automatically. Ignoring or failing an order costs nothing and never blocks delivery.

| Order | Requirement on the current delivery | Extra tips |
| --- | --- | ---: |
| Handle With Care | Deliver with zero wipeouts | 15 |
| Backstreet Special | Use Market Alley and deliver | 10 |
| Express Order | Deliver with at least 5.00 seconds left | 20 |
| Air Mail | Accumulate 180 airborne simulation ticks and deliver | 20 |
| Danger Pay | Make four distinct close calls and deliver | 25 |
| Demolition Dinner | Smash six individual crates and deliver | 25 |

### Selection and feasibility

- Add a pure order selector in a new `src/orders.ts`. Use the shift seed, delivery number and a versioned order salt. Keep generation independent of course randomness, profile, input history, date changes and previous success. Use the same selection for daily and ordinary shifts with matching seeds. Compute once for the incoming course and reuse it when riding starts.
- Filter before drawing. Require an accessible alley for Backstreet Special. For other orders account for clock, ramp placement, eligible traffic and reachable crate halves on a single path. Counting objects across mutually exclusive paths can produce impossible orders.
- Start with Handle With Care on cleanly completable courses and Backstreet Special on verified alley layouts. Enable the other four as their feasibility checks pass. Use existing deterministic driving fixtures to demonstrate a winning input trace for each supported layout family and clock tier. Exclude uncertain combinations. If nothing qualifies, skip the order. Prefer a different order from the last offer when possible.
- Keep each order independent of the daily goal. Show both rewards separately. Backstreet Special adds 10 to the existing 15 alley tips. A standard alley delivery with this order and no other bonuses earns 75 tips.

### Tracking and payout

- Own per-delivery state in `src/game.ts`. Initialize at the course boundary, excluding the prior celebration and connector. Use deltas for cumulative hits and close calls, latch alley use before a missed bay can erase it, and count distinct smashed crate halves. Count airborne time only during genuine jumps above their support surface. Exclude falls, rooftop cruising and pauses.
- A missed bay retains earned progress and the usual time penalty. Count each hazard, crate half and jump opportunity only once across a repeated approach. A wipeout fails Handle With Care immediately. Check Express against the simulation clock before display rounding.
- Resolve on successful delivery, including qualifying actions on that tick. Add an orders subtotal and a paid-section guard in `src/tips.ts`. Bank through `src/progression.ts` exactly once. Include orders in the existing one-time shift tip boost. Pizza on Fire affects score only. Timeout and restart discard pending orders and preserve banked tips.
- In `src/main.ts`, show a small progress line during safe stretches, yielding to hazard, route and bay prompts. Use text as well as color. Mark a met target as pending delivery. Show earned tips in the existing celebration and results breakdown without extending the beat.

## 2. Garage cosmetics

Give the first expansion two independently equippable categories alongside the existing paints. Reuse the current rider and box geometry for the first collection.

| Slot | Included | First unlock | Second unlock |
| --- | --- | --- | --- |
| Helmet | Original | Checker Stripe · 350 tips | Hot Rod · 900 tips |
| Delivery box | Original | Pizzeria Special · 500 tips | Midnight Neon · 1,200 tips |

1. Define stable item IDs, slot, price and preview data in `src/unlocks.ts`. Keep the existing 250-tip paint as the cheapest purchase. Extend the next-unlock hint to select the cheapest unowned item across slots, with a stable tie break and a completed-collection message.
2. Keep the existing profile key and paint fields. Add optional ownership and equipment per new slot. Load old saves with free originals, filter unknown IDs and duplicates, and fall back per slot for invalid selections. Preserve tips, records, daily history and achievements. Continue in memory if storage fails.
3. In `src/menu.ts`, provide category tabs, item browsing, live preview, price, balance and explicit Buy & Equip or Equip. Preview is temporary. Back restores the saved appearance. Validate funds and ownership in progression, debit once and let owned items switch freely. Support keyboard, touch and gamepad.
4. In `src/world.ts`, apply the same choices in preview, riding, wipeout and celebration. Keep silhouettes, collision bounds, handling, sightlines and scores identical. Check for shared material changes affecting traffic or customers.
5. After verifying the first collection, evaluate rider outfits and alternate scooter shells, then test exhaust trails and wheels for conflicts with Pizza on Fire. Reserve celebration animations and horns for a later pass with the existing beat duration, mute setting and steering-only controls. Avoid adding a horn button.

## 3. End-of-shift awards

Removed in v0.44.1 at the owner's request, together with the retry hint beside them.

Show one title with the numbers that earned it above the results breakdown. Example — **Reckless Professional · 7 deliveries · 23 close calls · 2 wipeouts**. Keep restart visible. These are repeatable summaries with no payout, permanent unlock or achievement entry.

Evaluate the first matching row in a pure function from the frozen shift snapshot in `src/results.ts`. Track completed orders and alley deliveries separately from tip amounts. Count riding statistics through timeout, including the final unfinished attempt. Never recompute from lifetime records.

| Priority | Title | Condition |
| --- | --- | --- |
| 1 | Flawless Courier | At least three deliveries and zero wipeouts |
| 2 | Special Delivery | At least three completed special orders |
| 3 | Shortcut King | At least two completed alley deliveries |
| 4 | Airborne Chef | At least six scored jump landings |
| 5 | Reckless Professional | At least two deliveries and ten close calls |
| 6 | Traffic Menace | At least five close calls |
| 7 | Pizza Runner | At least one delivery |
| 8 | First Slice | No deliveries yet |

Do not require a crash for any title. Keep awards stable across re-renders, tip boosts and reopening results. For a zero-delivery shift, pair First Slice with one actionable retry hint.

## Implementation and verification

Implement orders and their tip accounting first. Awards depend on the shift counters. Garage work can proceed independently. Update `README.md` and add verification evidence to `V1_ROADMAP.md` when each feature lands.

- [ ] Compare generated courses and order selections on retries, daily rollover, all four mega events, both bay sides, with and without alleys, and deliveries 1–4 plus later minimum-clock courses. Record seed, delivery and inputs for each winning fixture. Confirm selection never changes the road.
- [ ] Test one tick or action below, at and above each target. Cover pause, wipeout, repeated approach, timeout, restart, skipped tally, duplicate cues, daily win and boosted tips. Verify the 75-tip example becomes 150 after one boost and stays there.
- [x] Load a populated legacy profile, malformed slots and unavailable storage. Check exact funds, insufficient funds, repeated buys, canceled previews, reload and a full collection. Replay identical inputs across cosmetics and compare simulation outcomes.
- [ ] Test all award thresholds, overlaps, fallback and restart isolation. Verify title and supporting statistics fit portrait and landscape with the full tip breakdown, daily result and retry controls.
- [ ] On Node 24 run `npm test`, `npm run build` and `npx playwright test --workers=1`. Inspect Sharp and Retro, touch and keyboard layouts, gamepad navigation and frame timings on mobile.
- [ ] During playtests, record comprehension of the optional goal, completion by order, tips per minute, time to first unlock and voluntary retries. Compare with the existing five-minute first-unlock target. Reduce clutter or adjust thresholds before adding more items.

## Handoff

Implemented on dev-team/progression-9af3, 2026-12-20. The approved adaptive team used OpenAI GPT-6.3-astra low for implementation, garage development, route testing and independent review. No deployment.

- The selector checks up to three steering traces during the existing celebration, 40 simulation steps at a time. It uses a fresh rider for each path so prior inputs cannot change the offer. Actual connector speed, offset and charge can differ. These checks show a plausible route, without guaranteeing success from every entry.
- See `tests/order-driver.ts` for the steering inputs and `tests/order-routes.test.ts` for 16 event and clock fixtures. Use neutral steering through connectors. Seed 14 wins orders on deliveries 2 through 7. Seed 4 wins Express on delivery 2. Seed 2 wins Demolition Dinner on delivery 2 by steering across crate centres.
- `tests/orders.test.ts` covers raw thresholds, the winning tick, a repeated ramp, missed bay, timeout, daily payout, restart, duplicate cues, 75 to 150 tips and award priority. `tests/orders.spec.ts` checks the connector, celebration, results, replay scores and rotation in Chromium and Firefox. `tests/garage.test.ts` and `tests/garage.spec.ts` cover save migration, funds, preview cancellation, purchasing and reload.
- Node 24.15.0 passed 238 tests and the production build. The serial suite passed 54 with 24 browser-specific skips before the final selector changes. On the final build all eight focused Chromium and Firefox cases passed, plus the Chromium keyboard transition and tally-skip regressions.
- Next, observe players without coaching. Check the busiest daily results layout, crash and celebration cosmetics, and whether players understand failed or pending orders. Record completion rates, tips per minute, first unlock and retries before tuning prices or expanding the collection. Defer outfits and shells until silhouette checks, and trails and wheels until Pizza on Fire readability checks. Keep horns and new animations for a later pass.
