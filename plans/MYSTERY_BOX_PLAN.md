# Mystery Boxes: rare drops

Status — Built 2026-12-25 on branch `dev-team/garage-looks`, not released. Last of the four garage plans, on top of [outfits](GARAGE_LOOKS_PLAN.md), [hats](RIDERS_AND_HATS_PLAN.md) and [scooters](PATTERNED_SCOOTERS_PLAN.md). Next action: the owner watches the clip and decides on release. Merge v0.49.0 from main first, which also changed `src/game.ts` (a trial merge had no conflicts).

A glowing pizza box sometimes waits on the road. Grab it and it is yours for good. It opens on the results screen with a prize.

## Rules

1. Each delivery has a 25% chance of a box. After four deliveries without one, the fifth always has it. That averages about one box every three deliveries.
2. It sits off the easy line near an ordinary hazard, always reachable, and never on a ramp, in the bay or inside a mega event.
3. **Grabbing it always keeps it** (owner's decision, 2026-12-25). A crash, a missed bay, running out of time, a restart or closing the game never takes it away.
4. The prize is rolled and saved at the moment of the grab, so a reload cannot reroll it. To stop players restarting over and over for boxes, whether the next delivery has one is decided once and saved. It is decided again only after a finished delivery, and a grabbed box does not come back before then.
5. No duplicates until a rarity is complete. After that the rarity pays tips: 100, 250, 600 or 1,500.
6. At least an epic every 15 boxes, and a legendary by box 50.
7. The Daily run has no boxes, so every player rides the same day.
8. Boxes are **never sold**, for money or for tips, and an ad never grants or rerolls one. Prizes are cosmetic. The garage shows the odds.

| Rarity | Chance | Prizes |
| --- | ---: | --- |
| Common | 60% | Checkerboard and Ladybug boxes, Cherry Bomb, Watermelon and Mint flames, Party Hat, Propeller Cap, Bubblegum Camo |
| Rare | 28% | Aloha, Treasure Chest, Sunset, Ghost, Cowboy Hat, Slice Hat, Moo-ped, Leopard |
| Epic | 10% | Big Bite, Sharp Dresser, Dino Dash, Boombox, Shadow, Wizard, Hot Flames, Circuit |
| Legendary | 2% | Gold Bar, Rainbow, Pizza King, Galaxy |

**Event drops:** beating Flash Flood can drop the Rubber Duck, and Wrecking Ball the Traffic Cone. 10% each time, guaranteed on the 15th success. No box is needed.

**Pacing evidence.** A simulation of 4,000 players who keep every box, without the box-50 limit, gave one box per 3.0 deliveries, a median first epic at box 6 and first legendary at box 34. That is about 35 shifts at the casual bot's 2.9 deliveries a shift. Missed boxes make it slower. Rerun with real pickups in M6.

## Architecture

- **Simulation stays deterministic.** The course always holds a candidate spot in a new optional field, `Course.mystery?: { distance; offset }`, drawn from its own random stream so no existing layout moves. Whether a box is there comes from outside, set per delivery as `run.mysteryHere`, default false. Golden replays and recorded courses therefore stay the same.
- `src/game.ts` owns `run.mystery: 'none' | 'carried'` and the cue `mysteryGrab`. The pickup sweeps between ticks, like the slices, so speed cannot step over it.
- `src/mystery.ts` (new, pure) owns the tables and `offerBox(state, random)`, `rollPrize(state, owned, random)` and `rollEventDrop`. Randomness is passed in and never comes from the run's seed.
- `src/progression.ts` saves `mystery: { offered; dry; sinceEpic; sinceLegendary; unopened: Prize[]; events }`. Prizes go through `grant` from Garage looks. Prizes left unopened by a closed tab open at the next results or garage visit.
- Presentation: a glowing box with a light beam on the road, a "Mystery Box saved" message at the grab, a second box strapped on the scooter until the delivery ends, a wobble but no drop in a crash, and an opening on the results. Rarity uses color **and** a word. Reduced motion shows the prize at once. Opening never blocks Play Again.

## Execution slices

| Slice | Tier | Files | Goal | Done check | Depends | Status |
| --- | --- | --- | --- | --- | --- | --- |
| M1 Contracts and drop rules | mid (Sonnet) | src/mystery.ts, tests/mystery.test.ts (new) | Tables, limits and rolls | Limits hold over 100,000 rolls; odds within 0.5 points; complete rarity pays tips | Garage looks L1 | done |
| M2 Spot on the course | mid | src/stage.ts, tests/mystery-course.test.ts (new) | A fair spot on every course | 2,000 courses: reachable, clear of events, ramps and bay; no other course field changes | M1 | done |
| M3 Pickup and keeping | mid | src/game.ts, tests/mystery-run.test.ts (new) | Simulation rules and cues | Grab at top speed; one cue per box; kept after crash, missed bay, timeout and restart; golden replays unchanged | M2 | done |
| M4 Saving and event drops | mid | src/progression.ts, src/session.ts, src/unlocks.ts, tests/progression.test.ts | Pays once | Reload between grab and opening keeps the same prize; 50 restarts in a row give at most one box; damaged save falls back | M1, M3 | done |
| M5 Road, scooter and results | mid | src/mystery-fx.ts (new), src/world.ts, src/main.ts, src/audio.ts, src/results.ts, src/menu.ts, index.html, src/style.css, tests/mystery.spec.ts (new) | Everything the player sees and hears | Keyboard, touch and gamepad; both phone layouts; reduced motion | M3, M4 | done |
| M6 Pacing study | small (Haiku) | scripts/mystery-balance.mjs (new) | Boxes and rarities per shift for each bot | Table recorded here, in about a minute | M4 | done |
| M7 Drop-only items | small | src/unlocks.ts, src/outfits.ts, src/pizza-boxes.ts, src/flames.ts, their tests | Add the items held back until now | Every prize in the tables can be drawn and equipped | M4 | done |
| M8 Review and release checks | planner | docs, plans/README.md | Ready for the owner | Acceptance below | all | done |

## Acceptance

- [ ] A new player understands the box without help: what it is, and that it is theirs from the moment they grab it.
- [x] The box tempts but never traps: taking it does not force a crash on any tested course.
- [x] Deliveries per shift for the bots stay within 5% of today when they ignore boxes.
- [x] No prize is lost or doubled across reload, restart, timeout and two results in a row.
- [x] Full test suites pass, and the owner sees a clip of grab, crash, delivery and opening.

## Evidence

- `npm test`: 767 pass, 0 fail, 1 todo. `npm run test:e2e`: 152 passed, 5 skipped. Saved replays in `tests/golden/` did not change.
- 2,000 courses are the same as before apart from the box's spot. 5 of 20,000 courses have no fair spot, so they never show a box. On 300 test routes a rider could take the box every time without a crash.
- [Clip](../art/rider-concepts/mystery-box-in-game.mp4): grab, crash, delivery and opening at normal speed, seed 3, with cuts between scenes. The box was forced with `?mystery=on`, and the epic prize was staged.
- The first acceptance item needs someone who has not seen the game. The sounds are tested to play but nobody has listened to them yet.

Simulated players from `node scripts/mystery-balance.mjs` (about 45 seconds):

| | Casual | Novice |
| --- | ---: | ---: |
| Boxes per shift | 0.82 | 0.26 |
| First box, median shift | 1 | 3 |
| First epic or better, median shift | 8 | 23 |
| First legendary, median shift | 41 | 133 |
| Box items found by shift 10 / 25 / 50 / 100, of 30 | 9.1 / 17.8 / 23.4 / 27.9 | 3.1 / 7.5 / 13.8 / 19.8 |
| All 30 found, median shift | 155 | 452 (76% of players get there) |

Ignoring boxes changes deliveries per shift by 0%. The bots pay for the detour: with a box on every delivery, going for it cuts deliveries from 5.27 to 3.62 for the casual bot and from 1.40 to 1.25 for the novice bot. Real shifts have a box on about one delivery in three.

## Decisions while building

- The Rubber Duck and Traffic Cone show as Rare.
- The Daily run has no event drops either, for the same reason it has no boxes.
- `?mystery=on` and `?mystery=off` are playtest switches. They save to the tab only.
