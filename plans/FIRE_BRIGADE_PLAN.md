# Fire Brigade

Status — Planned, 2026-12-21. Proposed event ID `fireBrigade`. Suggested rollout 4 of 8. Depends on the [shared integration work](BRIDGE_OPENING_PLAN.md#shared-integration-for-all-eight-events). No dependency on other event assets.

Dodge an engine crossing from a side street, then jump the charged hoses behind a second parked engine.

## Player sequence

At 18 m show FIRE CREW and point away from the station. The first engine noses into the station half at 85 m. Once past it, point toward a hose protector ramp on that same station side, lip at 151 m. Clear two hoses at 160 and 166 m and land near 184 m. Distances are proposed tuning points from the course start. Mirror the layout by seed.

## Simulation and guidance

Settle the moving engine before contact using the district bus approach to oriented bounds. Keep the parked engine outside the road. Model both raised hoses as one obstacle group with two contact spans. Use a low automatic ramp. Switch guidance from dodge to jump only after rear clearance.

An engine hit leaves a clear recovery lane and lowers the hoses before arrival. A grounded hose strike costs one wipeout for the entire pair. Resolve clear on safe touchdown past both hoses.

## Required visual choices

Inventory every new or revised graphical element, including the station, engines, hoses, protector ramp, emergency lights, spray and route markings. For **each item**, generate **three distinct concepts in [ComfyUI](../art/comfyui.md)**. Show the user the actual images side by side, labeled A, B and C, at gameplay scale from the rider’s viewpoint. Include HUD graphics, textures, animation poses and effects wherever needed. A single set of three scene concepts does not cover individual items.

Wait for the user to choose a concept for each item before producing its final art. Record each choice with its reference and generation settings. Repeat this process for graphics discovered later. Continue independent gameplay work while choices are pending.

## Art and sound

Lead with a garage door opening and a short siren. Use contrasting hose sleeves, a raised ramp arrow and steady emergency lights in reduced motion. Keep spray behind the curb.

## Implementation and final delivery

Use the greybox only for internal testing. Deliver the complete playable event with all chosen visuals finished and integrated, including final models, materials, animation, lighting, effects, HUD, audio, collisions, scoring and recovery. Remove all temporary assets and debug aids. Verify the finished event in the running game against the chosen concepts and show the user normal-speed footage of both success and failure. Keep the plan open until the full event passes the checks below. Concept sheets, prototypes and partial integrations are intermediate work.

Start with a playable greybox and a steering-only driver in both directions. Check bumper corners on bends, a late lane change, clearing only the first hose and a first-hit recovery. Ensure full steering can reach the ramp from the widest safe dodge at top speed.

Apply the [shared release checks](BRIDGE_OPENING_PLAN.md#release-checks) before enabling this event. Record the final dimensions, successful and failed routes and any remaining issues here. No implementation, measured timings or playtest evidence yet.
