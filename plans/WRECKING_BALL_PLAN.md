# Wrecking Ball

Status — In progress, 2026-12-22: gameplay slices S1 to S7 and S11, concept picks (S8), models and integration (S9), and own sounds (S10) done on branch `dev-team/wrecking-ball-7k2f`; event still outside the shipped pool. Waiting on the owner's listening check and review of the final footage, then S12 (join the pool, seed fixtures, shared release checks). Proposed event ID `wreckingBall`. Suggested rollout 2 of 8. Depends on the [shared integration work](BRIDGE_OPENING_PLAN.md#shared-integration-for-all-eight-events). No dependency on other event assets.

Read a swinging ball’s shadow and slip behind its return arc. The ball sweeps across the street instead of dropping vertically.

## Player sequence

At 20 m show BALL SWING and mark the first safe curb. Sweep across the near half at 90 m and the opposite half at 165 m. Reveal the second arrow as the first ball clears. Both passes belong to one crane moving beside the road. Distances are proposed tuning points from the course start. Mirror the layout by seed.

## Simulation and guidance

Use a rolling crane on a parallel demolition site. Compute the pivot, fixed cable length and ball center from rider distance. At each pass the low arc reaches the marked half only. Raise the ball above head height while it crosses to reset. Sweep the sphere between ticks against the rider volume. Guide to the far lane until the trailing edge passes.

One impact breaks the streak and resolves the event as hit. Lift the ball clear on recovery and show the remaining swing above the rider. Award clear only after the second sweep exits.

## Required visual choices

Inventory every new or revised graphical element, including the crane, cable and ball, damaged car, breakaway facade, rubble, swing shadow and lane markers. For **each item**, generate **three distinct concepts in [ComfyUI](../art/comfyui.md)**. Show the user the actual images side by side, labeled A, B and C, at gameplay scale from the rider’s viewpoint. Include HUD graphics, textures, animation poses and effects wherever needed. A single set of three scene concepts does not cover individual items.

Wait for the user to choose a concept for each item before producing its final art. Record each choice with its reference and generation settings. Repeat this process for graphics discovered later. Continue independent gameplay work while choices are pending.

## Art and sound

Crush an empty parked car on the first follow-through and knock a facade into the fenced site on the second. Use a cable whistle and two distinct impacts. Keep rubble cosmetic.

## Implementation and final delivery

Use the greybox only for internal testing. Deliver the complete playable event with all chosen visuals finished and integrated, including final models, materials, animation, lighting, effects, HUD, audio, collisions, scoring and recovery. Remove all temporary assets and debug aids. Verify the finished event in the running game against the chosen concepts and show the user normal-speed footage of both success and failure. Keep the plan open until the full event passes the checks below. Concept sheets, prototypes and partial integrations are intermediate work.

Start with a playable greybox and a steering-only driver in both directions. Test the lowest point, grazing rim, overhead return and steering across the shadow just after clearance. Verify a boosted rider cannot skip contact and the second arrow gives enough time to change lanes.

Apply the [shared release checks](BRIDGE_OPENING_PLAN.md#release-checks) before enabling this event. Record the final dimensions, successful and failed routes and any remaining issues here. Evidence so far (greybox, not the final event): contract and simulation in `src/stage.ts` and `src/game.ts`, scene in `src/crane.ts`. `npm run build` clean and `npm test` 364 of 364 pass, including `tests/crane.test.ts` (7) and `tests/crane-routes.test.ts` (13); `tests/crane.spec.ts` passes in Chromium (dodge and hit). Measured: second arrow switches at 91.85 m and pass 2 turns dangerous at 157.28 m, a 2.04 s lane change at 32 m/s. The ball strikes a rider from 2.13 m from center on the marked side outward. Greybox screenshots in Chromium show the red and green half markers, the ball and cable. Final art (2026-12-22): crawler crane A, rusty ball B, pastel facade B, rubble C, squashed taxi, soft swing shadow A and the helicopter's red outline and white X markers are loaded from `src/assets/*.glb`; the greybox is gone and there is no HUD icon. The ball is hauled back over the road, swings into a facade 22 m before each pass (it breaks away over a parked taxi) and then carries on across the lane. `npm test` 364 of 364, `npm run build` clean, `tests/crane.spec.ts` 2 of 2 in Chromium. Normal-speed footage (seed 2, delivery 1, `--crane clear` and `--crane hit`): `art/wrecking-ball/footage/final-clear.mp4` and `final-hit.mp4`, no page errors. Not yet checked: Firefox, the owner's listening check of the three new clips, the shared release checks.

## Execution slices

Recommended setup: balanced, per the project-plans routing guide. The planner keeps decisions, contracts, concept choices with the user and release. Run through dev-team to get a model per slice proposed for approval. Free means OpenCode `deepseek-v4.1-flash-free`, local means Qwen4 35B-A3B on llama.cpp. Escalate a slice one tier only after a real failure.

### Frozen decisions (S1 records them in code)

- Names use the `crane` prefix because `ballPush` and `ballBumps` already belong to the beach ball in `Run` ([game.ts:250](../src/game.ts)). Payload `Course.crane`, event ID `wreckingBall`, cues `craneWarning`, `craneSwing`, `craneHit`, `craneClear`, outcome `Run.craneOutcome`, points `CRANE_CLEAR_POINTS = 300`.
- The event stays out of the shipped pool until release. Add `PROTOTYPE_EVENTS = ['wreckingBall']` next to `MEGA_EVENTS` ([stage.ts:206](../src/stage.ts)), widen `MegaEvent` to both lists, and let `setEventPool` and `makeCourse(..., forcedEvent)` accept it. `?events=wreckingBall,truck` isolates it. Seeded sequences stay unchanged until S11.
- Payload: `side`, `warning` (20), `passes` (two items with `distance` 90 and 165 and `side`, opposite sides), `pivot` offset from road center, `cable` length, `radius`, `rimClearance`, `recover`. `cranePose(event, pass, riderDistance)` returns the ball center `{ distance, offset, height }`. The low arc reaches only the marked half, and the ball is above head height while crossing the center line.

| Slice | Tier | Files | Context | Done check | Depends | Status |
| --- | --- | --- | --- | --- | --- | --- |
| S1 Contract: payload, `makeCrane`, `cranePose`, prototype pool, `eventTarget` branch, opening clear | planner | src/stage.ts | stage.ts:200-260 (pool, bridge), 328-394 (helicopter payload and pose), 395-420 (megaTarget), 888-1021 (makeCourse, openingClear 927, spans 966) | `npm run build`, `npm test` unchanged | - | done |
| S2 Simulation: cues at threshold crossings, swept sphere against rider between ticks, one hit with existing wipeout, clear after second pass exits, 300 points via existing path, reset on new course | mid | src/game.ts | game.ts:35, 60-70 (cue union), 210-250 (Run and createRun), 298 (hit), 550-575 (helicopter block to mirror) | `npm test`, new S3 tests pass | S1 | done |
| S3 Unit tests for the payload: same seed gives same course, both sides by seed, low point only in the marked half, ball above head at the center line, `eventTarget` points to the far lane until the trailing edge passes | free | tests/crane.test.ts (new) | tests/events.test.ts:1-60 and 85-115 (imports, seed search, helicopter checks), tests/seeds.ts | `node --test tests/crane.test.ts` | S1 | done |
| S4 Route tests: steering-only driver in both directions, boosted rider cannot skip contact, deliberate miss hits once and recovers, second arrow leaves time for a full lane switch at the 29 s floor | small | tests/crane-routes.test.ts (new) | tests/order-driver.ts, tests/order-routes.test.ts, tests/events.test.ts:189-260 | `node --test tests/crane-routes.test.ts` | S2 | done |
| S5 HUD text and borrowed sounds: messages, safe-lane label, hint text, `clipFor` entries on existing clips | free | src/main.ts, src/audio.ts | main.ts:90, 124, 450-452, 527-528, 570; audio.ts:14-17 | `npm run build`, `npm test` | S2 | done |
| S6 Greybox scene: crane on rolling base, cable, ball, swing shadow, lane markers built only under the course root and disposed with it | mid | src/crane.ts (new), src/world.ts | src/helicopter.ts:1-60 (builder pattern), world.ts:186-190 and 815-830 (build and update hooks) | `npm run build`, manual check via `npm run dev` with `?events=wreckingBall,truck` | S1 | done |
| S7 Game syntax entry for Wrecking Ball | local | GAME_SYNTAX.md | GAME_SYNTAX.md:38-42 (event entries to match), S1 payload | entry matches the code names, no other lines changed | S2 | done |
| S8 Concept inventory and three ComfyUI concepts per item, user picks each | planner | art/wrecking-ball/ (new) | art/comfyui.md, art/README.md, "Required visual choices" above | every item has a recorded choice with settings | - | todo |
| S9 Final art integrated to the chosen concepts, greybox removed | mid | src/crane.ts, art/wrecking-ball/ | S8 choices, src/bridge.ts (finished event example) | `npm run build`, visual check matches concepts | S6, S8 | done 2026-12-22 (models in `art/wrecking-ball/build_models.py`, runtime in `src/crane.ts`) |
| S10 Own sounds: cable whistle, two distinct impacts, replace borrowed clips | small | art/audio/, src/audio.ts | art/audio/render.mjs, audio.ts:14-17 and 83 | `npm run audio`, `npm test`, listening check by owner | S5 | done 2026-12-22 (own warning, swing and hit clips, owner listening check pending) |
| S11 Live browser test of success and failure on a mobile viewport | small | tests/crane.spec.ts (new) | tests/bridge.spec.ts (copy its structure) | `npx playwright test tests/crane.spec.ts --workers=1` | S6 | done |
| S12 Release: join pool, refresh seed fixtures, shared release checks, footage, record results here | planner | src/stage.ts, tests fixtures, this plan | Bridge Opening release checks | all release checks pass | all | todo |

Parallel after S1: S3 and S6, with S8 anytime. After S2: S4, S5 and S7. Shared files have one writer at a time: S5 and S10 both touch audio.ts, so S10 waits for S5.
