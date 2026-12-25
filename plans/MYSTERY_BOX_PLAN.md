# Mystery Boxes: rare drops

Status — Planned 2026-12-25. Nothing built. Last of the four garage plans, once [outfits](GARAGE_LOOKS_PLAN.md), [hats](RIDERS_AND_HATS_PLAN.md) and [scooters](PATTERNED_SCOOTERS_PLAN.md) are in. Next action: M1.

A glowing pizza box sometimes waits on the road. Grab it, finish the delivery, and it opens on the results screen with a prize.

## Rules

1. Each delivery has a 25% chance of a box. After four deliveries without one, the fifth always has it. That averages about one box every three deliveries.
2. It sits off the easy line near an ordinary hazard, always reachable, and never on a ramp, in the bay or inside a mega event.
3. **A crash does not lose the box** (owner's decision, 2026-12-25). Neither does missing the bay. The delivery still has to be finished: running out of time or restarting the shift while carrying it loses it.
4. Delivering keeps it. The prize is rolled and saved at that moment, so a reload cannot reroll it.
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

**Pacing evidence.** A simulation of 4,000 players who keep every box, without the box-50 limit, gave one box per 3.0 deliveries, a median first epic at box 6 and first legendary at box 34. That is about 35 shifts at the casual bot's 2.9 deliveries a shift. Missed boxes and shifts that end while carrying one make it slower. Rerun with real pickups in M6.

## Architecture

- **Simulation stays deterministic.** The course always holds a candidate spot in a new optional field, `Course.mystery?: { distance; offset }`, drawn from its own random stream so no existing layout moves. Whether a box is there comes from outside, set per delivery as `run.mysteryHere`, default false. Golden replays and recorded courses therefore stay the same.
- `src/game.ts` owns `run.mystery: 'none' | 'carried'` and the cues `mysteryGrab`, `mysteryLost` and `mysteryKept`. The pickup sweeps between ticks, like the slices, so speed cannot step over it.
- `src/mystery.ts` (new, pure) owns the tables and `offerBox(state, random)`, `rollPrize(state, owned, random)` and `rollEventDrop`. Randomness is passed in and never comes from the run's seed.
- `src/progression.ts` saves `mystery: { dry; sinceEpic; sinceLegendary; unopened: Prize[]; events }`. Prizes go through `grant` from Garage looks. Prizes left unopened by a closed tab open at the next results or garage visit.
- Presentation: a glowing box with a light beam on the road, a second box strapped on the scooter while carried, a wobble but no drop in a crash, a fade when time runs out, and an opening on the results. Rarity uses color **and** a word. Reduced motion shows the prize at once. Opening never blocks Play Again.

## Execution slices

| Slice | Tier | Files | Goal | Done check | Depends | Status |
| --- | --- | --- | --- | --- | --- | --- |
| M1 Contracts and drop rules | mid (Sonnet) | src/mystery.ts, tests/mystery.test.ts (new) | Tables, limits and rolls | Limits hold over 100,000 rolls; odds within 0.5 points; complete rarity pays tips | Garage looks L1 | todo |
| M2 Spot on the course | mid | src/stage.ts, tests/mystery-course.test.ts (new) | A fair spot on every course | 2,000 courses: reachable, clear of events, ramps and bay; no other course field changes | M1 | todo |
| M3 Pickup, loss and keeping | mid | src/game.ts, tests/mystery-run.test.ts (new) | Simulation rules and cues | Grab at top speed; crash and missed bay keep it; timeout and restart lose it; golden replays unchanged | M2 | todo |
| M4 Saving and event drops | mid | src/progression.ts, src/session.ts, src/unlocks.ts, tests/progression.test.ts | Pays once | Reload between delivery and opening keeps the same prize; damaged save falls back | M1, M3 | todo |
| M5 Road, scooter and results | mid | src/mystery-fx.ts (new), src/world.ts, src/main.ts, src/audio.ts, src/results.ts, src/menu.ts, index.html, src/style.css, tests/mystery.spec.ts (new) | Everything the player sees and hears | Keyboard, touch and gamepad; both phone layouts; reduced motion | M3, M4 | todo |
| M6 Pacing study | small (Haiku) | scripts/mystery-balance.mjs (new) | Boxes and rarities per shift for each bot | Table recorded here, in about a minute | M4 | todo |
| M7 Drop-only items | small | src/unlocks.ts, src/outfits.ts, src/pizza-boxes.ts, src/flames.ts, their tests | Add the items held back until now | Every prize in the tables can be drawn and equipped | M4 | todo |
| M8 Review and release checks | planner | docs, plans/README.md | Ready for the owner | Acceptance below | all | todo |

## Acceptance

- [ ] A new player understands the box without help: what it is, that they carry it, that a crash is safe, and that they must finish the delivery.
- [ ] The box tempts but never traps: taking it does not force a crash on any tested course.
- [ ] Deliveries per shift for the bots stay within 5% of today when they ignore boxes.
- [ ] No prize is lost or doubled across reload, restart, timeout and two results in a row.
- [ ] Full test suites pass, and the owner sees a clip of grab, loss, delivery and opening.
