# Stacking turbo

Status: Released as v0.43.0, 2026-12-24. The owner checks below are still open. See [Results](#results).

Every close call fires the turbo at once. More close calls, jumps, pads and event clears add time to it, and a wipeout takes it all away. The player should learn this from what they see and hear, with no tutorial text.

**Why:** today a hidden `charge` value fills with risk and fires a turbo at 50. Nothing shows it, so the turbo looks unrelated to the close call that caused it.

## Evidence from v0.42.0

- `run.charge` in `src/game.ts` is never drawn. It starts at 35, and a close call adds 22.
- "FULL SEND!" never shows when a close call triggers the turbo: "CLOSE CALL +150" has higher priority in `src/callout.ts` and holds the callout for about a second.
- `startBoost` keeps the longer of the old and new time instead of adding them.
- `hit` sets `run.boost` to 0 but keeps `run.charge`. In a simulation of 103 traffic and obstacle crashes with charge held at 60, the turbo relit on the next tick every time. With charge at 0 it never did.

## Rules

| Action | Turbo time added |
| --- | --- |
| Close call | 1.5 s |
| Crate smash | 0.5 s |
| Mega event or freight cleared | 2 s, on top of any landing time |
| Ramp or jump landing | 0.55 s + 0.15 s per metre of height, as now |
| Rooftop landing | 2.45 s in place of the ordinary landing time |
| Boost pad | 1.45 s |
| **Wipeout** | **Back to zero, nothing saved** |

Owner decisions, 2026-12-24: any close call fires the turbo, consecutive sources accumulate, keeping the turbo going for a long time is fine, and a wipeout cancels it to zero. The times are starting values.

1. **Time stacks, speed does not.** There is no cap on time. Top speed stays at today's maximum of 56. Close calls, crates and event clears use today's charged turbo speed (`PAD_SPEED + 4`).
2. **Remove `charge` completely.** No other stored value may relight the turbo.
3. **Earned in the air, paid on touchdown.** Today a charged turbo cannot fire mid-air, which protects jump distances. Close calls, crates and clears earned in the air wait and are added on landing. A turbo already running behaves in the air as it does now.
4. **A wipeout clears the running time and any time waiting for touchdown.** This covers every cue that goes through `hit`, falls and the train beat. Nothing is earned while `run.impact > 0`.
5. **Not wipeouts:** a beach ball bump and sand keep the turbo.
6. **Bay:** close calls, crates and clears add nothing in the last 55 m before `BAY_SCORE_START`, as with today's charge. Delivery, a missed bay, a timeout and a retry clear everything, so each course starts at zero. (Since 2026-12-25 a delivery keeps the turbo. See [the follow-up](#follow-up-turbo-kept-through-a-delivery-2026-12-25).)
7. Close calls after a delivery, on the connector, add nothing. Pads and landings there work as now.
8. A completed slice set adds nothing extra, because its landing already pays.
9. Points, tips, Pizza on Fire and the CLOSE CALL callout, sound and edge streak do not change.

## What the player sees and hears

| Moment | Feedback |
| --- | --- |
| Close call | Orange sparks peel off the side the hazard passed and get pulled into the exhaust. The turbo ignites on the same tick. |
| Ignition from zero | The original orange flame, a short orange ring on the road behind the scooter and a whoosh |
| Time added while running | The flame flares and grows a step. The whoosh plays again, one step higher, up to a limit. |
| Time left | A ring around the speed dial jumps with each addition and drains. It is full at 5 s and stays full above that, with a brighter edge. |
| Last 0.5 s | The flame shrinks and sputters |
| Wipeout with turbo running | The flame goes out in a puff of dark smoke, the ring empties at once and the engine note drops |

- **All turbo sources share the original orange flame** (owner decision, 2026-12-24, replacing a mint one). Pizza on Fire is told apart by its pizza particles, and both must be readable together at every tier. The dial ring stays mint so it stands out from the yellow speed arc.
- **No new text.** Remove "FULL SEND!" and "LANDING BOOST!" wording only if it no longer fits: drop the first, and keep the jump height in the second.
- **Reduced motion:** keep the flame color and the ring. Drop the flying sparks, road ring, flare and sputter.
- **Accessibility:** the ring's length carries the information, never color alone.
- No new art assets. Use the existing effects atlas and sprite pool, and keep within `SMOKE_SPRITE_BUDGET`.

## Architecture

The simulation owns the timer and the presentation reads it. Freeze this contract in S1 before the other slices start:

```ts
// game.ts
type TurboSource = 'near' | 'smash' | 'clear' | 'land' | 'pad';
interface TurboGain { seq: number; time: number; seconds: number; source: TurboSource; side: number; ignited: boolean }
// Run: `boost` stays the seconds left. New: `turboWaiting` (earned in the air), `turboGain?: TurboGain` (latest),
// `turboLost: number` (count of wipeouts that ended a running turbo). Removed: `charge`.
```

- `seq` rises by one per addition, so rendering can react once. Two additions in one tick must both add time, even if only the last is drawn.
- `side` comes from `run.nearMiss` for close calls and is 0 otherwise.
- Keep the `boost` cue for ignition by a close call, crate or clear. Pads and landings keep their own cues.
- Pure timing (ring fill, flare step, sputter) goes in a small module next to `src/exhaust.ts` with unit tests. `src/world.ts` draws it.

## Gotchas

- `award` is called for landings and event clears as well as close calls. Do not add time twice for a landing.
- Some clears pay on touchdown in the same tick as the landing. Test the total for Bridge Opening, Runaway Train and Street Collapse.
- `truckClear` awards 0 points but is still a clear.
- `cloudClear` counts as a clear. A Cloud Hop landing itself still earns no boost.
- `boostEntry` in `src/exhaust.ts` ignores a refresh by design. Use `turboGain.seq` for stacking.
- The flame waits `FLAME_DELAY` after a touchdown so the impact reads first. Keep that.
- Longer turbo means less time to react and changes traffic timing. Orders and route tests depend on simulated rides, so offered orders can change.
- Golden hashes will change. Run `npm run test:golden` only after reviewing why each one moved.
- Do not weaken a route test to make it pass. If a course cannot be completed at sustained turbo, report it and fix the cause.
- Callout priority: warnings, impacts and recovery hide CLOSE CALL for about 1.65 s. The new visual cues must not depend on the callout (fieldnote #67).
- A second `vite preview` from this project makes `npm run test:e2e` run zero tests (fieldnote #82). The first frame after Start can stall for 3 to 6 s with four workers, so use 20 s waits (#81). When recording, wait about 1.5 s of real time before `clock.pauseAt`, or the scooter model is missing (#83).

## Execution slices

Balanced setup, per the project-plans routing guide. S2 and S3 can run in parallel after S1.

| Slice | Tier | Files | Goal | Done check | Depends | Status |
| --- | --- | --- | --- | --- | --- | --- |
| S1 Turbo rules and contract | mid | src/game.ts, tests/turbo.test.ts (new), existing tests that set `charge`, tests/golden | Rules 1 to 9 and the contract above | `npm test`; every row of the rules table, stacking, air earnings, each wipeout cue, bay, retry | - | done |
| S2 Scooter and road effects | mid | src/world.ts, src/exhaust.ts, new turbo effects module and its test | Sparks, flame, flare, sputter, road ring, wipeout puff | Unit tests plus normal-speed footage from the rider's view | S1 | done |
| S3 Dial ring, callout and sound | mid | index.html, src/style.css, src/main.ts, src/audio.ts, src/callout.ts and their tests | Ring, rising whoosh, engine drop, no "FULL SEND!" | 360 × 640, 640 × 320 and desktop, sound on and muted | S1 | done |
| S4 Balance and route safety | mid | tests and scripts only, unless a defect is found | Every mega event and the bay stay beatable at sustained turbo | Boosted route sweeps at 56; before and after figures from `scripts/ticket-bots.mjs` | S1 | done |
| S5 Browser tests, footage, docs | planner | tests/turbo.spec.ts (new), art/turbo/ (new), README.md, GAME_SYNTAX.md, plans | Ready for the owner | Full checks below, clips shown | all | done |
| S6 Independent review | mid | none (read-only) | Rules, contract and tests checked against the diff | Findings resolved or recorded | S1 to S4 | done |

## Acceptance

- [x] One close call from zero starts the turbo within one tick on the ground, without waiting for a second one.
- [x] Each source adds its full time to a running turbo, and top speed never passes 56 because of stacking.
- [x] Every kind of wipeout sets the turbo to zero, and it stays there until something new is earned.
- [x] Every mega event, ramp and bay can be completed while the turbo is held at full speed.
- [x] Ignition, stacking, running out and losing the turbo can each be told apart in a muted normal-speed clip without reading text.
- [x] The turbo and every Pizza on Fire tier are readable together.
- [x] CLOSE CALL looks and sounds the same as before.
- [x] Reduced motion shows turbo state with no flying or pulsing effects.

## Checks

On Node 24: `npm ci`, `npm test`, `npm run build`, `npm run test:e2e`. Record normal-speed clips of a first close call, a chain of at least three sources, the turbo running out, a wipeout during turbo, and turbo with Pizza on Fire. Report seed, delivery and inputs for each.

**Owner checks after handoff:** how it feels, how the whoosh sounds, and whether a new player links close calls to the turbo without being told.

## Out of scope

A cap on turbo time, a player-triggered turbo, faster turbo speeds, changes to close-call distance, slow motion, new achievements or tickets, and a release or version bump.

## Risks

- **Turbo could be on nearly all the time**, which the owner accepts. If it stops feeling special, shorten the close-call time first.
- **Too much light behind the scooter** when Pizza on Fire is also high. The road ahead must stay clear.
- **Faster deliveries** may make tickets, medals and later courses easier. Record the figures and leave retuning to the owner.

## Rollback

No saved data changes. Reverting the branch restores the old charge.

## Results

**Checks on the final code, 2026-12-24:** unit suite 620 tests, 619 pass, 0 fail, 1 known TODO (cloud edge, below). `npm run build` passes. `npm run test:e2e`: 109 pass, 0 fail, 5 skipped by design in Firefox.

**Clips** (normal speed, 30 fps, no sound, in `art/turbo/footage/`). A bot steers unstaged rides, reproduced by `art/turbo/scenes.mjs`. Record again with `node art/turbo/record.mjs --out DIR`.

| Clip | Seed | Delivery | Metres |
| --- | --- | --- | --- |
| first, first-reduced (reduced motion) | 2802362286 | 1 | 23 to 174 |
| chain, chain-portrait | 774553834 | 1 | 352 to 748 |
| runout | 2654435761 | 1 | 319 to 438 |
| wipeout | 3668339987 | 2 | 695 to 807 |
| fire | 2654435761 | 1 | 539 to 716 |

**Balance** (100 paired bot shifts per skill, means per shift, v0.42.0 → now)

| Skill | Deliveries | Hits | Score | Seconds left | Turbo on | Longest turbo now, mean / max |
| --- | --- | --- | --- | --- | --- | --- |
| Novice | 0.58 → 0.96 | 4.48 → 5.39 | 2895 → 4076 | 2.86 → 3.17 | 26% → 32% | 4.3 / 10.4 s |
| Casual | 2.59 → 3.40 | 5.80 → 7.24 | 11160 → 13765 | 3.96 → 4.35 | 34% → 41% | 7.7 / 16.4 s |
| Good | 12.03 → 16.40 | 12.95 → 18.14 | 52067 → 69707 | 3.67 → 4.54 | 37% → 48% | 13.0 / 17.5 s |

These were measured while the last review fixes were landing, so they are not tied to one commit. 177 of 500 sampled order offers changed, and deliveries without an order fell from 137 to 88. The alley still saves time, but less: 2.73 s → 1.64 s on average. The rooftop stays about even with the street.

**Route safety with the turbo held at 56:** no impossible course in 1,044 event routes, 135 ramp routes, 108 rooftop, alley and freight routes and 144 bay approaches. Five needed a search instead of the simple driver.

**Known limits**
- Steering that starts only at the cloud ramp's lip, from the road edge, misses the first cloud more often (69 → 84 of 288). This TODO defect predates the plan. Rides that used to arrive slowly now arrive on turbo (5 → 22 of those fail). Letting go of the edge 12 to 20 m earlier always works.
- With turbo earned in the first 65 m, the opening jump can fly over a slice ramp (seed 1570689117). Steering around the opening ramp still reaches it.

**Differences from the plan**
- The bridge's closed gate and a canal fall count as losing the turbo.
- "LANDING BOOST!" stays. The old boost clip no longer plays but is still in the sound bank.
- Reduced motion also drops the wipeout smoke. The smoke lasts 1 s.
- A pad hit during a crash still pays its points and speed, but no turbo.
- Two older balance tests changed: the alley must be faster on every clean road and by 1 s on average, and the rooftop must keep up with the street within 0.7 s.

**Review (S6):** no blockers. An independent pass over 1,290 fuzzed shifts found no accounting errors. Its findings on the canal loss, puff shape, floating ring, crash speed kicks and same-tick loss were fixed, and tests were added.

## Follow-up: event obstacles, 2026-12-24

Status: Released as v0.45.0, 2026-12-24.

Owner decisions: containers, the wrecking ball and freight count as close calls when skimmed, and every clean jump over the truck or train counts too. Distances and rewards are the ones traffic uses. See the close-call entry in [GAME_SYNTAX.md](../GAME_SYNTAX.md).

- **Checks:** 643 Node tests, 642 pass, 0 fail, 1 known Cloud Hop to-do. Build passes. `npm run test:e2e`: 122 pass, 0 fail, 5 skipped by design in Firefox.
- **Balance** (bots, v0.44.0 → now): good riders, 60 shifts, 10.4 → 12.6 close calls a minute, score up 12%, deliveries unchanged at 17.5. Casual riders, 100 shifts, 9.2 → 10.5 a minute.
- **Alley:** it now saves 1.35 s on average over the 20 test roads, down from 1.61 s, and is 0.07 s slower on one of them. The truck and train jumps help the street more.
- **Stall Squeeze:** at turbo speed, following the guide line already passes within 1.8 m of the second awning, so it pays. At normal speed it does not.
- **Golden replays 2, 3 and 42** changed, each first at a truck clear that now adds a close call.
- **Review:** an independent pass over 1,110 fuzzed shifts found one bug, fixed with a test: a wrecking ball further along the road stopped freight from paying.

| Clip | Seed | Delivery | Metres |
| --- | --- | --- | --- |
| container | 1013904226 | 2 | 557 to 709 |
| ball | 2619514552 | 1 | 536 to 687 |
| freight | 2654435761 | 2 | 343 to 494 |
| truck | 2654435761 | 1 | 458 to 597 |

## Follow-up: one turbo speed and Super Turbo, 2026-12-25

Status: Released as v0.47.0, 2026-12-25.

Owner decisions: cruise at 120 km/h (was 115), run every turbo source at one speed so that only the time differs, and keep 202 km/h as a rare Super Turbo with blue flames and stronger speed lines.

- **Speeds:** every source runs at 173 km/h and jumps a slower scooter to 137. The old speeds were 158 for pads, 173 for risks and about 130 to 202 for landings.
- **Super Turbo:** lights when 5 s are stacked, which is a full dial ring, and lasts until the turbo runs out or a wipeout. Bots light it about once every 3 deliveries.
- **Fixed pace:** event jumps, clouds and food carts keep their 32 m/s pace (`ARC_SPEED`), so their shapes did not move.
- **Alley ramp:** takeoff lowered from 16 to 14, because the faster first pad carried riders over the second one. Slice trails on alley courses moved with it. Nothing else in 750 compared courses changed.
- **Balance** (bots, v0.46.1 → now, deliveries per shift): novice 1.00 → 0.88, casual 3.98 → 4.95, good 17.75 → 25.25 (40, 40 and 12 shifts). Taking a second off the clock gave 0.63, 3.27 and 13.42, so the clock stayed at 32 to 29 s.
- **Alley:** saves 1.10 s on average, down from 1.38 s.
- **Callout:** "SUPER TURBO!" replaces the award that lit it, except an event clear, which keeps its words and points.
- **Checks:** 649 Node tests, 648 pass, 0 fail, 1 known Cloud Hop to-do. Build passes. `npm run test:e2e`: 124 pass, 0 fail, 5 skipped by design in Firefox. Scripted routes were re-timed to the new speeds.
- **Clip:** [super.mp4](../art/turbo/footage/super.mp4), seed 2654435761, delivery 2, 379 to 952 m, normal speed, no sound.
- **Still open:** the owner's feel for the speeds and a listening check of the Super Turbo whoosh.

## Follow-up: turbo kept through a delivery, 2026-12-25

Status: Released as v0.48.0, 2026-12-25.

Owner decisions: the rider leaves the bay the moment the delivery animation ends, with a quick wheelie, at the speed they braked from. Turbo left over is kept and only drains once the next course begins, not in the tunnel. This replaces the part of rule 6 that cleared it on delivery.

- **Without turbo:** the rider leaves at cruising speed (120 km/h, was 47) with a smaller wheelie.
- **Still cleared by:** a wipeout, a missed bay, a timeout and a retry.
- **Wheelie:** up within 0.05 s and down by 0.45 s. The flame burns low meanwhile, because at full size it hid the wheelie from behind. Reduced motion skips it.
- **Balance** (bots, same seeds, v0.47.1 → now, deliveries per shift): novice 1.27 → 1.42, casual 5.28 → 5.80, good 22.4 → 29.3 (60, 60 and 16 shifts, standard errors about 0.2, 0.6 and 3). Good riders keep about 1.4 s of turbo per delivery.
- **Route safety:** all 160 routes that enter an event at the start of a course from the last bay, with 0 to 8 s of kept turbo, have a hit-free line ([tests/turbo-carry-routes.test.ts](../tests/turbo-carry-routes.test.ts)).
- **Golden replay 42** changed, the only one that delivers.
- **Checks:** 663 Node tests, 662 pass, 0 fail, 1 known Cloud Hop to-do. Build passes. `npm run test:e2e`: 129 pass, 1 fail, 5 skipped by design in Firefox. The failure, a real-time steering wait in `ads.spec.ts` before the first delivery, came while the Node suite ran alongside, and that spec then passed 4 of 4 on its own. A full run after the flame fix: 131 pass, 0 fail, 5 skipped.
- **Fixed after the owner's first look:** the flame froze in the tunnel, because its frames followed `run.elapsed`, which stands still there. It now follows `run.totalTime`, with a browser test.
- **Clips:** [keep-super.mp4](../art/turbo/footage/keep-super.mp4) (seed 30, delivery 1 into 2, Super Turbo kept) and [keep-none.mp4](../art/turbo/footage/keep-none.mp4) (seed 36, no turbo), normal speed, no sound.
- **Still open:** the owner's feel for it and a listening check of the whoosh out of the bay.

## Follow-up: holes and planters, not jumps, 2026-12-25

Status: Released as v0.49.0, 2026-12-25.

Owner decisions: jumping the truck or train is no longer a close call, because it is not one the rider chooses. This replaces that part of the event obstacle follow-up. Close calls are added at Street Collapse holes and at the planter in front of some bays.

- **Holes:** each of the first two leaves half the road and pays one close call for riding within 1.8 m of its edge on the ground, once past it. The fall starts at 0.55 m. The guide lane is 3.5 m away, so following it pays nothing. The last hole can only be jumped and pays none.
- **Planter:** it already paid points and tips, but no turbo, because it stands past the line where risks stop adding any. It is now the one exception, and the delivery keeps its turbo for the next course.
- **Balance** (bots, same seeds, v0.48.0 → now): Super Turbo per delivery novice 0.33 → 0.12, casual 0.35 → 0.20, good 0.37 → 0.24. Deliveries per shift 1.42 → 1.27, 5.80 → 6.97 and 29.3 → 25.1 (60, 60 and 16 shifts), all within the noise.
- **Golden replays 2, 3 and 42** changed.
- **Clips:** [hole.mp4](../art/turbo/footage/hole.mp4) (seed 2027808452, delivery 2, 448 to 625 m) and [planter.mp4](../art/turbo/footage/planter.mp4) (seed 2528090685, delivery 1 into 2), normal speed, no sound.
- **Checks:** 665 Node tests, 664 pass, 0 fail, 1 known Cloud Hop to-do. Build passes. `npm run test:e2e`: 126 pass, 5 fail, 5 skipped. The 5 were scripted over the old truck close call; they were re-timed or corrected, and their three spec files and the turbo spec then passed (32 tests). The release run: 129 pass, 2 Firefox page-load timeouts on a busy machine, 5 skipped. All Firefox tests then passed on their own.
