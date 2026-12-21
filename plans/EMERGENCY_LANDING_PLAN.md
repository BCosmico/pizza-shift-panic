# Emergency Landing

Status — Planned, 2026-12-21. Proposed event ID `plane`. Suggested rollout 5 of 8. Depends on the [shared integration work](BRIDGE_OPENING_PLAN.md#shared-integration-for-all-eight-events). No dependency on other event assets.

Follow an emergency detour as a small cargo plane lands ahead and blocks the main avenue.

## Player sequence

At 15 m show PLANE LANDING and cast a moving shadow down the road. Open a marked service lane on the seeded side by 55 m. Enter by 95 m, ride beside the fuselage from 110–165 m and merge by 205 m. Distances are proposed tuning points from the course start. Mirror the layout by seed.

## Simulation and guidance

Keep the detour on the existing outer pavement. Shift the plane toward the blocked side. Align the wing tip above rider clearance over the detour or shorten the model. Use shared gear, wing and body volumes with a distance-based descent. Guide into the corridor, hold, then blend back to center.

Entering the blocked lane hits a foam barricade before the wheels. Recover in the bypass with forward speed and no second collision. A clean merge beyond the tail awards clear.

## Required visual choices

Inventory every new or revised graphical element, including the aircraft, landing gear, service lane, barricades, runway lights, detour markings and tire smoke. For **each item**, generate **three distinct concepts in [ComfyUI](../art/comfyui.md)**. Show the user the actual images side by side, labeled A, B and C, at gameplay scale from the rider’s viewpoint. Include HUD graphics, textures, animation poses and effects wherever needed. A single set of three scene concepts does not cover individual items.

Wait for the user to choose a concept for each item before producing its final art. Record each choice with its reference and generation settings. Repeat this process for graphics discovered later. Continue independent gameplay work while choices are pending.

## Art and sound

Use runway chevrons, landing lights and a brief tire puff. Let the engine note descend behind the warning. Fade only camera-obstructing geometry and keep all collision silhouettes visible.

## Implementation and final delivery

Use the greybox only for internal testing. Deliver the complete playable event with all chosen visuals finished and integrated, including final models, materials, animation, lighting, effects, HUD, audio, collisions, scoring and recovery. Remove all temporary assets and debug aids. Verify the finished event in the running game against the chosen concepts and show the user normal-speed footage of both success and failure. Keep the plan open until the full event passes the checks below. Concept sheets, prototypes and partial integrations are intermediate work.

Start with a playable greybox and a steering-only driver in both directions. Check both wing tips, steering back early, minimum detour width and camera occlusion in portrait. Verify the plane cannot touch a rider following the arrows even on the uphill opening.

Apply the [shared release checks](BRIDGE_OPENING_PLAN.md#release-checks) before enabling this event. Record the final dimensions, successful and failed routes and any remaining issues here. No implementation, measured timings or playtest evidence yet.
