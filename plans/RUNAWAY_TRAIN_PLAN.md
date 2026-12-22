# Runaway Train

Status — In progress, 2026-12-22, waiting on the owner's concept picks. On branch `dev-team/runaway-train` (not merged or pushed): payload and rail path, simulation and route tests, HUD text with borrowed sounds, greybox scene and corridor, and three concepts per item in `art/runaway-train/concepts/`. The event is a prototype (`?events=train,truck`), outside the live pool. Proposed event ID `train`. Suggested rollout 3 of 8. Depends on the [shared integration work](BRIDGE_OPENING_PLAN.md#shared-integration-for-all-eight-events). Depends on [Mega event placement](EVENT_PLACEMENT_PLAN.md): every distance below counts from the event's `start`, not the course start, and the road shape comes from wherever it is placed. No dependency on other event assets.

Race a locomotive on a parallel track, then jump its wagons where the rails cut across the avenue.

## Player sequence

At 15 m flash TRAIN CROSSING. From 35–95 m let the locomotive pull alongside on a seeded side. Steer to a loading ramp opposite the train by 110 m. Launch at 122 m, cross the train around 145 m and touch down near 176 m. Distances are proposed tuning points from the course start. Mirror the layout by seed.

## Simulation and guidance

Build one rail path with a parallel segment and a bend into the crossing. Sample cars by arc length behind the engine. Bind train progress to rider distance so one low flatbed always spans the marked flight path. Share oriented car bounds, roof heights and ramp profile. Guide to the lip with jump enabled, then the far lane.

A missed ramp meets a breakaway gate before the rails. Gate or wagon contact triggers one wipeout and moves recovery beyond the last rail. Clear only after a collision-free landing. No near-miss farming from coupled cars.

## Rail corridor

The street has no spare room: the road's half width is about 8 to 9.6 m here, and facades start 3.1 m past the road edge, behind a 3 m sidewalk. The train gets its own strip of land. Distances and offsets are proposed tuning points.

- **Lots:** leave out the front row of buildings on the train side from about 25 m to the crossing, and on both sides where the rails cross and leave (about 130–170 m). Follow the `course.crane.site` gap in the scenery loop of `src/world.ts`. District dressing from `lot`, `street` and `reserved` in `src/scenery.ts`, `src/market.ts` and `src/beach.ts` stays out too.
- **Corridor:** fence and track beyond the sidewalk, track centre about 14 m from the road centre, with a set-back back row so it does not read as a vacant lot.
- **Entry and exit:** the locomotive emerges from a tunnel mouth at about 25 m. Past the crossing the rails leave between buildings and out of sight. Nothing pops into view.
- **Hills and bends:** the rail path is defined relative to the road centre and elevation, and cars pitch with the grade. See below.

### Road shape under the event

The event can be placed on a climb, a descent, a crest, flat road or a bend. Check the track, flatbed height, flight arc and landing on each, at both ends of the height scale.

### Visibility

A track 14 m off centre may leave the locomotive partly or fully outside a portrait frame. Test this first in the greybox, on climbing and flat road. If it does not read, try in order: widen the camera while the train is alongside, raise the track on a low viaduct, narrow the road on that stretch.

## Required visual choices

Inventory every new or revised graphical element, including the locomotive, wagons, rails, crossing posts, gate, loading ramp, jump markers, corridor fence, back row and tunnel mouth. For **each item**, generate **three distinct concepts in [ComfyUI](../art/comfyui.md)**. Show the user the actual images side by side, labeled A, B and C, at gameplay scale from the rider’s viewpoint. Include HUD graphics, textures, animation poses and effects wherever needed. A single set of three scene concepts does not cover individual items.

Wait for the user to choose a concept for each item before producing its final art. Record each choice with its reference and generation settings. Repeat this process for graphics discovered later. Continue independent gameplay work while choices are pending.

## Art and sound

Use a bold locomotive silhouette, a short repeated wagon set and blinking crossing posts. Pan a two-note horn from the track side. Keep the target ramp visible through the barrier arms.

## Implementation and final delivery

Use the greybox only for internal testing. Deliver the complete playable event with all chosen visuals finished and integrated, including final models, materials, animation, lighting, effects, HUD, audio, collisions, scoring and recovery. Remove all temporary assets and debug aids. Verify the finished event in the running game against the chosen concepts and show the user normal-speed footage of both success and failure. Keep the plan open until the full event passes the checks below. Concept sheets, prototypes and partial integrations are intermediate work.

Start with a playable greybox and a steering-only driver in both directions. Check arc clearance over the tallest reachable car at both speed extremes. Test gaps between cars, both approaches and a missed jump. Confirm the engine stays visible alongside before crossing and no car clips the landing.

Apply the [shared release checks](BRIDGE_OPENING_PLAN.md#release-checks) before enabling this event. Record the final dimensions, successful and failed routes and any remaining issues here.

## Progress (2026-12-22)

- Built: ramp lip 122 m, gate 139 m, crossing 145 m, recovery 156 m, landing 176 m from `start`. A hit holds the rider for 0.6 s short of the rails, then recovers.
- Portrait visibility: widening the camera while the train is alongside was enough. No viaduct or narrower road.
- Remaining: concept picks, final art, own sounds, browser test, watching it at normal speed, independent review, release checks, joining the live pool.
- Open: the speedometer keeps its reading during the hit hold. A tunnel or corridor at a forced `?eventAt=` can cross structures that normal placement avoids.
