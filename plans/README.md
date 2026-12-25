# Plans index

One row per plan. Each plan file holds its own status line, evidence and deviations. Roadmap task IDs refer to [V1_ROADMAP.md](../V1_ROADMAP.md), which holds the evidence log. This index is maintained by hand. Update the row when a plan's status line changes.

## Released

| Plan | Release | Roadmap | Still open |
| --- | --- | --- | --- |
| [Delivery overhaul](DELIVERY_OVERHAUL_PLAN.md) | v0.26.0 (fixes in v0.26.1, v0.26.2) | P7, G1, G5, R2 | Nothing recorded |
| [HUD redesign](HUD_REDESIGN_PLAN.md) | v0.25.0 | P6 | Nothing recorded |
| [Pizza on Fire](PIZZA_ON_FIRE_PLAN.md) | v0.27.0 | G1, P6, P7, R1 | Five-player playtest |
| [Progression and replayability](PROGRESSION_REPLAYABILITY_PLAN.md) | v0.28.0 | R1–R6, G1 | Player observation |
| [Visual polish](VISUAL_POLISH_PLAN.md) | v0.29.0, v0.29.1 | Gameplay suggestions, section 3 | Audio by ear, player preference |
| [Neon Night Market](NIGHT_MARKET_PLAN.md) | v0.30.0 | G3 | Listening check of the new cues |
| [Beach Boulevard](BEACH_BOULEVARD_PLAN.md) | v0.31.0 | G3 | Frame budget, listening check, ball shadow playtest |
| [Bridge Opening](BRIDGE_OPENING_PLAN.md) | v0.32.0 | G2 | Custom audio. Also owns the shared integration work and release checks for all eight events |
| [Garage free camera](GARAGE_FREE_CAMERA_PLAN.md) | v0.33.0 (fix in v0.41.1) | P2 | Gamepad re-drive |
| [Courier Tickets](COURIER_TICKETS_PLAN.md) | v0.40.0 | R3, R5, R6, C1 | Five-player playtest, listening check |
| [Daily medals and stamp card](DAILY_MEDALS_PLAN.md) | v0.41.0 | R4, C1 | Player playtest, listening check |
| [Countdown camera](COUNTDOWN_CAMERA_PLAN.md) | v0.42.0 | G4 | Listening check of the engine revs |
| [Title screen: the pizzeria menu](TITLE_SCREEN_PLAN.md) | v0.44.0 (new icons in v0.44.1; loading button in v0.47.1) | P2 | Owner's look on a real phone |
| [Stacking turbo](STACKING_TURBO_PLAN.md) | v0.43.0 (event obstacles in v0.45.0; one speed and Super Turbo in v0.47.0; turbo kept through deliveries in v0.48.0; close calls at holes and planters in v0.49.0) | G1 | Feel, listening check of the whoosh, new-player playtest |
| [PS1 art pass](PS1_ART_PLAN.md) | v0.46.1 | G3 | Owner's look and smoothness on a real phone. Three old pizza designs and a few flat details remain, listed in the plan |

## Test infrastructure

| Plan | Status | Still open |
| --- | --- | --- |
| [Recorded courses for tests](RECORDED_COURSES_PLAN.md) | Merged to `main` | Timing flakes under load |

## Next up

| Plan | Status | Why first |
| --- | --- | --- |
| [Mega event placement](EVENT_PLACEMENT_PLAN.md) | Released as v0.35.1 | Separates course from mega events and places events anywhere before the bay. Planned events build on it |

## Planned garage

In build order. The complete item list and shared contracts are in the first plan. Designs are in [art/rider-concepts/outfits](../art/rider-concepts/outfits/).

| Plan | Status | Depends on |
| --- | --- | --- |
| [Garage looks: outfits, boxes and flames](GARAGE_LOOKS_PLAN.md) | Built on a branch, not released | Nothing |
| [Riders and hats](RIDERS_AND_HATS_PLAN.md) | Built on a branch, not released | Garage looks |
| [Patterned scooters](PATTERNED_SCOOTERS_PLAN.md) | Built on a branch, not released | Garage looks, slice L1 |
| [Mystery Boxes](MYSTERY_BOX_PLAN.md) | Built on a branch, not released | All three above |

## Planned mega events

Each depends on [Mega event placement](EVENT_PLACEMENT_PLAN.md) and the [shared integration work](BRIDGE_OPENING_PLAN.md#shared-integration-for-all-eight-events). Rollout numbers are suggestions. Bridge Opening is number 1. Concept choices (three ComfyUI concepts per visual item) wait on the owner.

| Plan | Event ID | Rollout | Status |
| --- | --- | --- | --- |
| [Wrecking Ball](WRECKING_BALL_PLAN.md) | `wreckingBall` | 2 of 8 | Released as v0.34.0; plan stays open for the owner listening check and the remaining release checks |
| [Runaway Train](RUNAWAY_TRAIN_PLAN.md) | `train` | 3 of 8 | Released as v0.37.0; plan stays open for the owner listening check |
| [Fire Brigade](FIRE_BRIGADE_PLAN.md) | `fireBrigade` | 4 of 8 | Planned |
| [Emergency Landing](EMERGENCY_LANDING_PLAN.md) | `plane` | 5 of 8 | Planned |
| [Tornado Trouble](TORNADO_TROUBLE_PLAN.md) | `tornado` | 6 of 8 | Planned |
| [Building Demolition](BUILDING_DEMOLITION_PLAN.md) | `demolition` | 7 of 8 | Planned |
| [Monster Mayhem](MONSTER_MAYHEM_PLAN.md) | `monster` | 8 of 8 | Planned |
| [Cloud Hop](CLOUD_HOP_PLAN.md) | `clouds` | Owner idea, order open | Released as v0.38.0; plan stays open for the owner listening check and the remaining release checks |

## Planned ramps

Bonus ramps, such as the existing `PIZZA RAMP`, are not mega events and can share a delivery with one.

| Plan | Course field | Status |
| --- | --- | --- |
| [Slice Trail](SLICE_TRAIL_PLAN.md) | `sliceTrail` | Released as v0.39.0, adjusted in v0.39.1; plan stays open for the owner listening check, a phone check and the gap cap |
