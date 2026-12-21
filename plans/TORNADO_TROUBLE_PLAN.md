# Tornado Trouble

Status — Planned, 2026-12-21. Proposed event ID `tornado`. Suggested rollout 6 of 8. Depends on the [shared integration work](BRIDGE_OPENING_PLAN.md#shared-integration-for-all-eight-events). No dependency on other event assets.

Steer into a crosswind while avoiding two objects thrown out of a moving funnel.

## Player sequence

At 15 m show CROSSWIND with a windsock. Ramp the gust in over 50–80 m, hold through 155 m and decay to zero by 190 m. Dodge a car deposited downwind at 105 m and a rolling bin upwind at 175 m. Distances are proposed tuning points from the course start. Mirror the layout by seed.

## Simulation and guidance

Apply a signed lateral acceleration in the fixed step, initially capped at 20% of steering authority. Keep full countersteer effective. Use distance-based envelopes, never accumulated random impulses. Guide upwind first, then downwind. Use shared height and footprint tests for the two marked hazards. Other flying vehicles stay aloft.

On the first hit or event-induced edge wipeout cancel the gust and remove subsequent threats from the road. Do not erase ordinary steering velocity. Award clear after wind and both hazards end.

## Required visual choices

Inventory every new or revised graphical element, including the funnel, windsock, leaning signs, airborne vehicles, bin, debris, wind effects and hazard markers. For **each item**, generate **three distinct concepts in [ComfyUI](../art/comfyui.md)**. Show the user the actual images side by side, labeled A, B and C, at gameplay scale from the rider’s viewpoint. Include HUD graphics, textures, animation poses and effects wherever needed. A single set of three scene concepts does not cover individual items.

Wait for the user to choose a concept for each item before producing its final art. Record each choice with its reference and generation settings. Repeat this process for graphics discovered later. Continue independent gameplay work while choices are pending.

## Art and sound

Sell the wind with leaning signs, streaming leaves and a distant funnel. Show force direction with the windsock and safety with road arrows. Keep the funnel translucent, the rider camera steady and warning sounds audible.

## Implementation and final delivery

Use the greybox only for internal testing. Deliver the complete playable event with all chosen visuals finished and integrated, including final models, materials, animation, lighting, effects, HUD, audio, collisions, scoring and recovery. Remove all temporary assets and debug aids. Verify the finished event in the running game against the chosen concepts and show the user normal-speed footage of both success and failure. Keep the plan open until the full event passes the checks below. Concept sheets, prototypes and partial integrations are intermediate work.

Start with a playable greybox and a steering-only driver in both directions. Compare identical input traces at multiple render rates. Test no input, sustained countersteer, release at the gust peak, pause, edge recovery and timeout. Verify no residual force on the connector.

Apply the [shared release checks](BRIDGE_OPENING_PLAN.md#release-checks) before enabling this event. Record the final dimensions, successful and failed routes and any remaining issues here. No implementation, measured timings or playtest evidence yet.
