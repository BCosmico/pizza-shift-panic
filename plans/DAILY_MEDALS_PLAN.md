# Daily medals and stamp card

Status — Built and verified on `daily-medals`, 2026-12-24. Pushed, not merged or released. D1 to D5 are done. Still open: the playtest (C1). Evidence: [Verification](#verification). Builds on the earned items of [Courier Tickets](COURIER_TICKETS_PLAN.md), released in v0.40.0. Related: roadmap R4 and C1.

The Daily run gets three medals instead of one all-or-nothing goal. Any medal also stamps a card, and seven stamps unlock a helmet.

**Why:** today one crash ends the attempt's reward, and nothing carries over to tomorrow. In a bot study on v0.39.1, no steering bot won the daily in 140 single attempts. Bots are not people, but a first-time player is likely to see the goal as out of reach.

## Rules

| Medal | Goal in one Daily attempt | Tips |
| --- | --- | ---: |
| Bronze | Deliver 1 pizza | 50 |
| Silver | Deliver 3 pizzas, crashes allowed | 150 |
| Gold | Deliver 5 pizzas without a crash (today's goal) | 500 |

1. Each medal pays once per UTC day, at the delivery that earns it. All three pay 700 together.
2. Retries are unlimited and keep the same route. The best medals of the day are kept.
3. Medals follow the attempt's date, so a run that crosses midnight still counts for the day it started.
4. A day with any medal earns **one** stamp. Seven stamps, from any seven days, unlock an exclusive helmet that cannot be bought.
5. Missing a day costs nothing. There are no streaks, resets or catch-up purchases.
6. After seven stamps the card reads "Card complete". Stamps keep counting quietly, so a later second card can use them.
7. Courier Tickets also progress during the Daily run.

The route, seed and `v1` rules key do not change. Every player gets the same route and goals, and cosmetics never affect play.

### Tuning evidence

Best of three attempts on each of 14 daily routes, one bot per skill level.

| Bot | Days with 1+ pizza | Days with 3+ pizzas |
| --- | ---: | ---: |
| Novice | 9 | 1 |
| Casual | 11 | 1 |
| Good | 13 | 7 |
| Expert | 13 | 9 |

Bronze looks reachable for most players. Silver may be too hard for casual players: if testers rarely earn it, try two pizzas before changing the tips.

## What the player sees

- **Main menu, Daily run button:** three medal icons, earned ones filled, with the next goal and its tips. A second line shows "Stamps 3/7 · Exclusive helmet". Keep the UTC date.
- **HUD:** the existing daily line shows the next open medal, such as "Daily · Silver · 2/3 pizzas". After a crash, gold is out for this attempt, so show "Silver · 2/3 pizzas" while silver is open, then "Retry for gold". Earning a medal shows "Silver medal · +150" in `#milestone`.
- **Results after a Daily run:** today's medals, the gap to the next one and the stamp card, with a new stamp animated in. Reduced motion shows it already in place. The seventh stamp shows the helmet and an Open garage button.
- **Garage:** the helmet previews normally, with the button reading "Collect 7 daily stamps · 3/7".

Use icons plus words, never color alone.

## Architecture

The saved daily record already has what is needed: `{ score, pizzas, won }` per date.

- **Medals are derived, not saved.** Bronze is `pizzas >= 1`, silver `pizzas >= 3`, gold `won`.
- **Payment is the difference** between the medals before and after a delivery. A retry or reload cannot pay again.
- **Stamps are derived** as the number of saved days with `pizzas >= 1`. Days played before this release count, which is a welcome bonus for returning players.

```ts
type Medal = 'bronze' | 'silver' | 'gold';
const medalGoals: { id: Medal; name: string; pizzas: number; clean: boolean; tips: number }[]; // bronze, silver, gold
const stampCard = 7;
function medals(record?: DailyRecord): Medal[];
function stampCount(daily: Record<string, DailyRecord>): number;
function stampItem(): { slot: Slot; item: CatalogItem } | undefined;
function earnedAt(item: CatalogItem, earned: { rank: number; stamps: number }): boolean;
// progression.ts: what one call just finished. `stamp` is the new total, set only when today's stamp is new.
interface Finished { tickets: string[]; rank?: number; medals: Medal[]; stamp?: number }
```

These go in `src/unlocks.ts`, next to the daily constants. `src/progression.ts` pays, and the simulation is unchanged.

## Gotchas

- `earnedAt` took only a rank, and `withEarned` ran only after a rank-up. Both must also follow the stamp count, or the seventh stamp would unlock the helmet only after a reload.
- `garageOffer` and `unlockName` in `results.ts` know only ranks. A rank and the seventh stamp can land in the same shift, so both names must show.
- The helmet is painted by `paintHelmet` in `courier-atlas.ts`, not in `world.ts`.
- `record` currently sets `tips.daily = dailyReward`. With several medals in one attempt it must **add**, or gold would replace bronze and silver.
- Pizzas must come from completed deliveries of the current attempt. The saved value is already the best single attempt, not a sum. Keep it that way.
- Someone who updates mid-day after delivering pizzas is not paid for medals already covered by that day's record. This affects one day and is acceptable.
- Tests in `tests/unlocks.test.ts` build a run with five deliveries at once. Bronze, silver and gold then all pay on that cue, so the expected total becomes 700. `tests/orders.test.ts` and `tests/results.test.ts` assert the same bonus.
- The menu refreshes at UTC midnight on a 10 s timer. Medals must refresh with it, and stamps must not.
- Changing the device clock can fake days. The reward is cosmetic, so accept it. Any future leaderboard needs its own check.

## Required visual choices

Three distinct [ComfyUI](../art/comfyui.md) concepts each, shown as A, B and C, then wait for the owner's choice: the stamp-card helmet (from the gameplay camera and clearly different from the rank 3 helmet), the medal set, and the stamp card.

**Owner choices, 2026-12-23** (sheets in [art/daily-medals](../art/daily-medals/)): helmet C (green with melted cheese, named Extra Cheese), medals A (round, on a red and white ribbon, with a pizza slice), stamp card A (cream loyalty card with a red checkered edge and red ink stamps, seven in one row).

Sound: reuse the existing celebration, once per delivery even if two medals land together.

## Execution slices

Balanced setup, per the project-plans routing guide.

| Slice | Tier | Files | Goal | Done check | Depends | Status |
| --- | --- | --- | --- | --- | --- | --- |
| D1 Medals, stamps and payment | mid | src/unlocks.ts, src/progression.ts, src/session.ts, tests/unlocks.test.ts, tests/progression.test.ts, tests/garage.test.ts, tests/orders.test.ts, tests/results.test.ts | Rules above | Each medal once; crash then silver; reload; midnight; old saves; seventh stamp unlocks the helmet | Courier Tickets T1 | done |
| D2 Concepts and owner choice | planner | art/daily-medals/ (new) | Helmet, medals and card chosen | Choices recorded here | - | done |
| D3 Helmet drawing | small (raised to mid: checked by eye) | src/courier-atlas.ts, src/unlocks.ts, its tests | Helmet drawn like the others | Seen riding, crashing and in the garage, with each jacket print | D2, Courier Tickets T5 | done |
| D4 Menu, HUD, results and garage text | mid | src/menu.ts, src/main.ts, src/results.ts, index.html, src/style.css, tests/unlocks.spec.ts, tests/results.test.ts | Screens above | 360 × 640, 640 × 320 and desktop; keyboard, touch and gamepad | D1, D2 | done |
| D5 Docs, footage and release checks | planner | README.md, V1_ROADMAP.md, plans/README.md | Ready for the owner | Full checks below, clips shown | all | done |

## Acceptance

- [ ] A first-time player can earn bronze and see their first stamp.
- [x] A crash removes only gold for that attempt. Bronze and silver stay available.
- [x] Medals, tips and stamps agree on the menu, HUD, results and saved profile after retries, reload and midnight.
- [x] Seven stamps from non-consecutive days unlock the helmet, and missing days changes nothing.
- [x] An existing save keeps its history, and its earlier Daily days appear as stamps.
- [x] Normal-speed clips of a medal, a stamp and the seventh stamp are shown to the owner.

## Checks

On Node 24: `npm test`, `npm run build`, `npm run test:e2e`. Test dates with fixed `Date` values, never the real clock.

**Playtest (C1):** ask players what they need for the next medal and what the stamps lead to. Record medals per attempt and Daily retries. A single session cannot show next-day return. During Basic Launch, compare the portal's day-1 retention with its [published benchmark](https://docs.crazygames.com/resources/basic-launch-metrics/) of 10–15%, and treat small differences as noise.

## Verification

2026-12-24, Node 24, on `daily-medals`.

- **Unit tests:** `npm test` exits 0 with one known todo in `clouds-routes-entry`. The build passes. `src/game.ts`, `src/stage.ts`, `tests/golden` and the recorded courses are unchanged.
- **Browser suite:** 95 passed, 5 skipped, 0 failed in Chromium and Firefox. `tests/daily-medals.spec.ts` covers the menu at three sizes, the midnight refresh, the HUD, the messages, the stamp, the seventh stamp through the garage and a reload, reduced motion and blocked storage.
- **Independent review:** about 2,400 random 25-shift histories with retries, reloads, boosts, skips, purchases and date changes matched a separate model of balance, medals, stamps and helmet. One stale unit test and three small points were fixed. The garage camera fix and the fixes after the review were checked by the manager only.
- **Clips at normal speed:** [medal](../art/daily-medals/footage/medal.mp4), [stamp](../art/daily-medals/footage/stamp.mp4), [seventh stamp](../art/daily-medals/footage/seventh-stamp.mp4) and [the helmet riding](../art/daily-medals/footage/helmet.mp4). Recorded with [record.mjs](../art/daily-medals/record.mjs) on the recorded truck route with seeded profiles. The rest of the shift is skipped before the results.
- **Also fixed:** the garage opened from the results aimed at the rider's chest, because the helmet's height was measured only after the camera was placed. The camera now also follows the rider's pose on slopes.
- **Deviations:** the HUD keeps the "Daily" prefix after a crash. The medal line stacks above or below a ticket or rank line, two lines at most, and the seventh stamp reads "Bronze +50 · Extra Cheese unlocked". The results celebrate again after a shift with a medal, as they did for the old daily bonus.
- **Not verified:** that first-time players reach bronze and understand the stamps (first acceptance item, C1), and how the celebration sounds by ear.

## Out of scope

Streaks, login rewards, daily rule changes, ghosts, leaderboards, a second stamp card and notifications.

## Risks

- **Bronze could feel too easy** and make one short run enough. The new route and the gap to silver should invite a retry; check this in playtests.
- **Seven days is long for a browser game.** If testers find it distant, try five stamps before launch. Lowering it later is safe, raising it is not.
- **Lost saves.** Stamps live in browser storage until the CrazyGames account save is added for Full Launch.

## Rollback

No new saved field is added. Reverting restores the single 500-tip goal, and an equipped stamp helmet falls back to the original.
