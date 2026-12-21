# Building Demolition

Status — Planned, 2026-12-21. Proposed event ID `demolition`. Suggested rollout 7 of 8. Depends on the [shared integration work](BRIDGE_OPENING_PLAN.md#shared-integration-for-all-eight-events). No dependency on other event assets.

Dive through a temporary underground service tunnel as a tower folds over the street, then steer out through daylight.

## Player sequence

At 15 m show TUNNEL OPEN. Pick the signed portal by 85 m. Descend to 3 m below grade by 115 m, pass beneath the collapse at 135 m and climb from 160–200 m. The surface route closes behind a striped barrier. Distances are proposed tuning points from the course start. Mirror the layout by seed.

## Simulation and guidance

Use a continuous signed road-height adjustment for the passage, separate from airborne height. Split the road mesh around the entrance and exit. Give the tunnel a broad interior and a gently curving centerline returning to road center. Guide through that centerline. Keep the ceiling clear of the chase camera using a cutaway.

A missed entrance hits the surface barrier and recovers inside the lit tunnel before the collapse. Guardrails prevent side escape under terrain. Clear at grade after the exit. Never spawn the rider above an intact ceiling.

## Required visual choices

Inventory every new or revised graphical element, including the tower, collapse stages, tunnel portals, interior, lamps, barriers, dust and guidance signs. For **each item**, generate **three distinct concepts in [ComfyUI](../art/comfyui.md)**. Show the user the actual images side by side, labeled A, B and C, at gameplay scale from the rider’s viewpoint. Include HUD graphics, textures, animation poses and effects wherever needed. A single set of three scene concepts does not cover individual items.

Wait for the user to choose a concept for each item before producing its final art. Record each choice with its reference and generation settings. Repeat this process for graphics discovered later. Continue independent gameplay work while choices are pending.

## Art and sound

Fold a tower in three hinged sections above the road. Show the collapse through the entrance and a side opening. Use tunnel lamps and briefly damp street audio. Keep dust outside the exit sightline.

## Implementation and final delivery

Use the greybox only for internal testing. Deliver the complete playable event with all chosen visuals finished and integrated, including final models, materials, animation, lighting, effects, HUD, audio, collisions, scoring and recovery. Remove all temporary assets and debug aids. Verify the finished event in the running game against the chosen concepts and show the user normal-speed footage of both success and failure. Keep the plan open until the full event passes the checks below. Concept sheets, prototypes and partial integrations are intermediate work.

Start with a playable greybox and a steering-only driver in both directions. Check both portal seams, shadow and tire height, camera near plane, headroom, wrong-side entry and recovery. Trace clearance under both opening profiles and confirm ordinary ground support resumes by 205 m.

Apply the [shared release checks](BRIDGE_OPENING_PLAN.md#release-checks) before enabling this event. Record the final dimensions, successful and failed routes and any remaining issues here. No implementation, measured timings or playtest evidence yet.
