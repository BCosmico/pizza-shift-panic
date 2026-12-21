# Runaway Train

Status — Planned, 2026-12-21. Proposed event ID `train`. Suggested rollout 3 of 8. Depends on the [shared integration work](BRIDGE_OPENING_PLAN.md#shared-integration-for-all-eight-events). No dependency on other event assets.

Race a locomotive on a parallel track, then jump its wagons where the rails cut across the avenue.

## Player sequence

At 15 m flash TRAIN CROSSING. From 35–95 m let the locomotive pull alongside on a seeded side. Steer to a loading ramp opposite the train by 110 m. Launch at 122 m, cross the train around 145 m and touch down near 176 m. Distances are proposed tuning points from the course start. Mirror the layout by seed.

## Simulation and guidance

Build one rail path with a parallel segment and a bend into the crossing. Sample cars by arc length behind the engine. Bind train progress to rider distance so one low flatbed always spans the marked flight path. Share oriented car bounds, roof heights and ramp profile. Guide to the lip with jump enabled, then the far lane.

A missed ramp meets a breakaway gate before the rails. Gate or wagon contact triggers one wipeout and moves recovery beyond the last rail. Clear only after a collision-free landing. No near-miss farming from coupled cars.

## Required visual choices

Inventory every new or revised graphical element, including the locomotive, wagons, rails, crossing posts, gate, loading ramp and jump markers. For **each item**, generate **three distinct concepts in [ComfyUI](../art/comfyui.md)**. Show the user the actual images side by side, labeled A, B and C, at gameplay scale from the rider’s viewpoint. Include HUD graphics, textures, animation poses and effects wherever needed. A single set of three scene concepts does not cover individual items.

Wait for the user to choose a concept for each item before producing its final art. Record each choice with its reference and generation settings. Repeat this process for graphics discovered later. Continue independent gameplay work while choices are pending.

## Art and sound

Use a bold locomotive silhouette, a short repeated wagon set and blinking crossing posts. Pan a two-note horn from the track side. Keep the target ramp visible through the barrier arms.

## Implementation and final delivery

Use the greybox only for internal testing. Deliver the complete playable event with all chosen visuals finished and integrated, including final models, materials, animation, lighting, effects, HUD, audio, collisions, scoring and recovery. Remove all temporary assets and debug aids. Verify the finished event in the running game against the chosen concepts and show the user normal-speed footage of both success and failure. Keep the plan open until the full event passes the checks below. Concept sheets, prototypes and partial integrations are intermediate work.

Start with a playable greybox and a steering-only driver in both directions. Check arc clearance over the tallest reachable car at both speed extremes. Test gaps between cars, both approaches and a missed jump. Confirm the engine stays visible alongside before crossing and no car clips the landing.

Apply the [shared release checks](BRIDGE_OPENING_PLAN.md#release-checks) before enabling this event. Record the final dimensions, successful and failed routes and any remaining issues here. No implementation, measured timings or playtest evidence yet.
