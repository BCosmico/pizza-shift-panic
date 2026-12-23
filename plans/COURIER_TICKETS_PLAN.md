# Courier Tickets

Status — Complete on local branch `courier-tickets`, 2026-12-23, not pushed or released. T1 to T7 are done. Still open: the five-player playtest (C1). Evidence: [Verification](#verification). Related: roadmap R3, R5, R6 and C1, and [Daily medals](DAILY_MEDALS_PLAN.md), which reuses the earned-item contract from T1.

Three small goals stay in view and carry over between shifts. Finishing all three raises the courier rank, and every rank unlocks something visible on the rider or scooter.

**Why:** personal bests stop pulling quickly. In a bot study on v0.39.1 a casual rider set a new high score in 66% of shifts 1–4, 16% of shifts 5–8 and 3% of shifts 9–12. Tickets give a bad shift something to achieve and leave an unfinished goal to come back to.

## Owner decisions (2026-12-23)

- Tickets have no daily timer and never expire.
- Every rank gives a visible unlock.
- Earned prints go on the **back of the rider's jacket**, replacing the pizza slice. Box stickers are dropped because they are hard to see.

## Rules

1. Three tickets are active. Finish them in any order, in ordinary shifts or the Daily run.
2. "In a shift" tickets start from zero each shift. "In total" tickets keep their progress, including after a manual restart or reload.
3. A finished ticket pays at once and stays finished.
4. Finishing the third ticket raises the rank, pays the rank bonus and unlocks the item at once. The next three tickets are dealt when the **next shift starts**, so nothing earlier in the current shift counts toward them.
5. One ticket per rank can be skipped from the main menu. It counts as finished and pays no ticket tips. The rank bonus and item still pay.
6. After rank 5 the panel reads "All ranks earned". Ranks 6–10 are a later addition.
7. Existing players start at rank 0. Earlier play is not counted.

| To reach | Tickets | Unlock |
| --- | --- | --- |
| Rank 1 | Deliver 1 pizza · 3 close calls in a shift · 3 jumps in a shift | Flame jacket print |
| Rank 2 | Beat 2 mega events in total · Reach ×2 fire · 15 close calls in total | Lightning bolt jacket print |
| Rank 3 | Deliver 3 pizzas in total · 15 jumps in total · Beat 5 mega events in total | Exclusive helmet |
| Rank 4 | One delivery without a crash · Reach ×3 fire · Complete 1 special order | Crown jacket print |
| Rank 5 | Deliver 3 pizzas in a shift · Score 6,000 in a shift · Collect 5 slices in total | Exclusive paint |

**Tips:** 30 per ticket and 100 per rank, so 190 per rank and 950 for all five. That is about 4% of the 26,200-tip collection. Tips are a small extra; the unlock is the reward.

### Counting

| Ticket | Counts |
| --- | --- |
| Pizzas | `deliver` cue |
| Close calls | `near` cue |
| Jumps | Increases in `run.jumps` (scored touchdowns). The road landing after a missed cloud does not count |
| Mega events | Any success cue in `escapeTips` ([tips.ts](../src/tips.ts)), once per course, so new events count by themselves |
| Fire | `comboTier(run.comboCount)` reaching the tier |
| Delivery without a crash | `deliver` with `run.hits === run.startHits` |
| Special order | Increase in `run.completedOrders` |
| Score | Peak `run.score` in the shift |
| Slices | Each collected slice once, with the same per-section guard as slice tips |

### Tuning evidence

Shifts needed per rank, for this table. Medians for two groups of four bots each, 30 shifts per bot, using the real simulation on v0.39.1.

| Bot | Rank 1 | Rank 2 | Rank 3 | Rank 4 |
| --- | --- | --- | --- | --- |
| Novice | 3 and 7 | 3 and 4 | 8 and 10 | 16, or not reached |
| Casual | 2 and 5 | 2 and 3 | 6 and 6 | 9 and 13 |
| Good | 1 and 2 | 1 and 1 | 3 and 4 | 3 and 4 |

- Finishing only two tickets, which approximates using the skip, brought rank 4 to 3–9 shifts for casual bots and 12–16 for novices.
- An earlier table asked for a special order at rank 3. It stalled novices for 14–23 shifts, so orders moved to rank 4.
- **Rank 5 is not measured without the skip.** The bots do not steer for slices. With the skip, casual bots needed 7–9 shifts and good bots 1–3.
- The bots dodge cross traffic badly and ignore shortcuts, so people may be faster. Treat every target as a playtest value.

**Rerun on the finished rules, 2026-12-23** (`node scripts/ticket-balance.mjs`, 6 bots per skill, up to 30 shifts each). Median shifts spent on each rank, without and with the skip. These bots also steer for slices, so rank 5 is measured. They are new bots, so do not compare them line by line with the table above.

| Bot (deliveries per shift) | Rank 1 | Rank 2 | Rank 3 | Rank 4 | Rank 5 |
| --- | --- | --- | --- | --- | --- |
| Novice (0.6) | 2 / 2 | 3 / 1 | 5 / 3 | not reached by 4 of 6 / 10 | none of 6 / 1 of 6 |
| Casual (2.9) | 1 / 1 | 1 / 1 | 2 / 1 | 2 / 2 | 2 / 1 |
| Good (13.2) | 1 / 1 | 1 / 1 | 1 / 1 | 1 / 1 | 1 / 1 |

- Rank 5 is reachable without the skip for anyone who delivers about three pizzas a shift.
- "One delivery without a crash" stops novices at rank 4: it was still open for all four bots that never passed it. Watch it first in the playtest.
- Riders who deliver often finish all five ranks in five to eight shifts, which supports adding ranks 6-10 later.

## What the player sees

- **Main menu:** a panel under Start delivery with "Courier rank 2", the three tickets with progress such as 9/15, the next unlock, and a small Skip button. Skip asks for confirmation and disappears once used. Hide this panel's details on a first visit if it pushes Start delivery off a 360 × 640 screen.
- **HUD:** no permanent tracker. A finished ticket shows "Ticket done · +30" in the existing `#milestone` line for 1.8 s, and a rank shows "Rank 2 · Bolt print unlocked". If a new best lands on the same cue, the rank or ticket message wins.
- **Results:** the three tickets with progress bars directly under the shift stats, with this shift's gains highlighted. They replace the `#next-achievement` line; the Achievements list stays. A new unlock shows its name and an **Open garage** button. The button also appears when the player can afford the next item.
- **Garage:** a fourth tab, **Jacket**, with Pizza Slice (starter) and the three prints. Locked earned items preview normally, with the button reading "Reach rank 2" instead of a price.

Play Again keeps focus and position on the results screen.

## Architecture

- **`src/tickets.ts` (new, pure):** ticket definitions, `emptyTickets`, `updateTickets(state, shift, run, event)` and labels. No DOM, storage or dates.
- **`src/progression.ts`** owns saving and payment, as it does for tips and achievements. The simulation is not changed.
- **`src/unlocks.ts`** gains the `jacket` slot and earned items.

Frozen contract for the other slices and for Daily medals:

```ts
type Unlock = { rank: number } | { stamps: number };
// On catalog items: price 0 without `unlock` means starter. Earned items have `unlock` and cannot be bought.
interface CatalogItem { id: string; name: string; price: number; color: string; trim?: string; unlock?: Unlock }
// Saved in the profile. Rank is the number of completed ranks.
interface TicketState { rank: number; progress: Record<string, number>; done: string[]; skipped?: string }
```

Earned ownership is **derived** from `rank` or the stamp count on load, never saved as a purchase. A damaged save therefore cannot keep an item without its rank, or lose one it has earned.

## Gotchas

- `!item.price` currently means "free and owned" in `readGear`, `readProfile` and `nextPaint`. An earned item with price 0 would be given to everyone. Use one `isStarter(item)` helper everywhere.
- `world.ts` skips repainting when `style?.price` or `item?.price` is falsy, so an earned helmet or paint would draw as the original. Compare with the starter ID instead.
- The helmet and jacket share one 128 × 128 atlas. Today the code writes a fresh copy for the helmet only. Compose helmet and jacket into the same copy, or one will erase the other.
- The slice sits around x 9–55, y 13–50 of the atlas, over clay with an orange wedge at the top ([build_courier.py](../art/courier/build_courier.py)). Clear only the slice pixels and keep the shoulder wedge and rust hem.
- `grantTipBoost` and `record` rebuild the balance as `before.balance + banked()`. A purchase or skip made after the shift would be undone by a later call. T1 changes both to add only the difference.
- `garage-camera.ts` has its own `Slot` type and a `DEFAULTS` record. Both need `jacket`, viewed from behind.
- `world.paint` takes positional IDs. Change it to one object before adding a fourth.
- Update [achievements.ts](../src/achievements.ts) only if `nextAchievement` loses its last caller.

## Required visual choices

Follow the project rule: **three distinct [ComfyUI](../art/comfyui.md) concepts per item**, shown side by side as A, B and C on the rider from the gameplay camera. Wait for the owner's choice.

Items: flame print, bolt print, crown print, rank 3 helmet, rank 5 paint. Prints must read at 128 × 128 for the whole rider, so use bold shapes in two or three colors and no text. The final prints are pixel art written by hand from the chosen concept. The original helmet already has a bolt, so the bolt print needs a clearly different shape.

**Owner choices, 2026-12-23** (sheets in [art/courier-tickets](../art/courier-tickets/)): flame C (flaming pizza), bolt A (dark bolt on a yellow disc), helmet C (purple with orange flames), crown A (large gold crown), paint A (white and turquoise).

Sound: reuse the existing celebration for tickets. A rank may use a longer variant if the owner wants one.

## Execution slices

Balanced setup, per the project-plans routing guide. One writer per file at a time.

| Slice | Tier | Files | Goal | Done check | Depends | Status |
| --- | --- | --- | --- | --- | --- | --- |
| T1 Earned-item contract, `jacket` slot, derived ownership, additive banking | mid | src/unlocks.ts, src/progression.ts, tests/garage.test.ts, tests/progression.test.ts | Contract above works with old saves | Old saves load unchanged; earned items cannot be bought or equipped early; a purchase survives a later tip boost | - | done |
| T2 Concepts and owner choice | planner | art/courier-tickets/ (new) | Five items chosen | Choices recorded here | - | done |
| T3 Ticket rules | mid | src/tickets.ts (new), tests/tickets.test.ts (new) | Rules and counting above as pure functions | One below, at and above every target; repeated cues; restart; skip; rank-up mid-shift | T1 | done |
| T4 Saving, tips and session events | mid | src/progression.ts, src/tips.ts, src/session.ts, tests/tips.test.ts, tests/tips-no-double-pay.test.ts, tests/progression.test.ts | `tickets` tip amount, saved state, `ticket` and `rank` report events | Pays once across restart, reload and results; damaged state falls back to a valid one | T3 | done |
| T5 Jacket and helmet drawing | mid | src/world.ts, src/garage-camera.ts, tests/garage-camera.test.ts | All combinations drawn in garage, riding, crash and celebration | Seen in the running game; helmet and print together; back to original | T1, T2 | done |
| T6 Menu, HUD, results and garage tab | mid | src/menu.ts, src/results.ts, src/main.ts, index.html, src/style.css, tests/results.test.ts, tests/tickets.spec.ts (new) | Screens above | Keyboard, touch and gamepad; 360 × 640, 640 × 320 and desktop | T4, T5 | done |
| T7 Tuning, docs, footage and release checks | planner | tests, README.md, GAME_SYNTAX.md, V1_ROADMAP.md, plans/README.md | Ready for the owner | Full checks below, bot table rerun, clips shown | all | done |

## Acceptance

- [ ] A new player sees three goals before the first shift and understands them without help.
- [x] Ticket progress, rank and unlocks agree on the menu, results, garage and saved profile after a restart, reload and timeout.
- [x] Nothing pays twice, and an existing v0.39 save keeps its tips, items, records and daily history.
- [x] Identical inputs give identical simulation results with every print, helmet and paint (roadmap R3).
- [x] Storage failure keeps the shift playable, with progress in memory.
- [x] Normal-speed clips of a finished ticket, a rank-up and each print from the gameplay camera are shown to the owner.

## Checks

On Node 24: `npm test`, `npm run build`, `npm run test:e2e`. No golden files should change; if one does, the simulation was touched by mistake.

**Playtest (C1):** after three shifts ask "What would you do next?" Aim for four of five players to name a ticket. Record shifts per rank, skips used, items equipped and unprompted retries.

## Verification

2026-12-23, Node 24, on `courier-tickets`.

- **Unit tests:** 539 tests, 538 passed, 0 failed, 1 known todo in `clouds-routes-entry`. The build passes. `src/game.ts`, `src/stage.ts` and `tests/golden` are unchanged, so no item can change the simulation.
- **Browser suite:** final run 88 passed, 5 skipped, 0 failed in Chromium and Firefox. Earlier runs each failed one test on timing: the first frame of a ride takes 3 to 6 s when four cold browsers start together, on v0.39.2 as well. `ads.spec.ts` and `tickets.spec.ts` now wait longer, and the ticket specs passed 55 of 55 repeats.
- **Independent review:** no blocker or major finding. 960 random shifts with skips, boosts, purchases, restarts and reloads paid nothing twice and lost nothing. All seven minor findings were fixed with tests where behavior changed. The fixes and the final art came after that review and were checked by the manager only.
- **Clips at normal speed:** [ticket](../art/courier-tickets/footage/ticket.mp4), [rank-up](../art/courier-tickets/footage/rank-up.mp4), [flame](../art/courier-tickets/footage/flame.mp4), [bolt](../art/courier-tickets/footage/bolt.mp4), [crown](../art/courier-tickets/footage/crown.mp4) and [everything together](../art/courier-tickets/footage/full.mp4).
- **Deviations:** the goals are never collapsed on a first visit, because they fit. Riviera and Hot Streak are names chosen during the build. `nextAchievement` lost its caller in `src` and stays for its test.
- **Not verified:** that new players understand the goals without help (first acceptance item), and how the celebration sounds by ear.

## Out of scope

Expiring or paid tickets, paid skips, random rewards, gameplay perks, ranks 6–10, jacket colors, and Hot Shift (a possible later rank reward that changes play).

## Risks

- **Strong players finish quickly.** Good bots reached rank 4 in about 8–11 shifts. Watch this before writing ranks 6–10.
- **Too much text on small screens.** The results screen is already full, so tickets replace a line instead of adding one.
- **Shared files.** T4 and T6 overlap with Daily medals. Build one plan at a time.

## Rollback

Reverting the feature leaves an unread `tickets` field and possibly an unknown equipped ID. The current loader already falls back to the starter item, so tips and purchases stay safe.
