# Monster Mayhem

Status — Planned, 2026-12-21. Proposed event ID `monster`. Suggested rollout 8 of 8. Depends on the [shared integration work](BRIDGE_OPENING_PLAN.md#shared-integration-for-all-eight-events). No dependency on other event assets.

Thread between an original pizza-loving creature’s feet, then escape as it bends toward a rooftop pizza sign.

## Player sequence

At 15 m show GIANT STEPS. A broad foot lands on the seeded side at 90 m and stays planted until 112 m. Pass behind its heel, then cross to the vacated side before the opposite stomp at 175 m. Exit by 205 m. Distances are proposed tuning points from the course start. Mirror the layout by seed.

## Simulation and guidance

Use two distance-driven foot poses with approach, plant and lift phases. Attach the legs to the same foot targets used by contact tests. Mark the full sole before descent. Only the low sole and toes can hit. Keep the belly, head and tail clear. Change guidance only when the first foot lifts.

A stomp triggers one normal wipeout. The creature pulls both feet back to the sidewalks on recovery. Clear once the second foot rises. The rooftop pizza is scenery and cannot consume the rider’s order.

## Required visual choices

Inventory every new or revised graphical element, including the creature and its poses, rooftop pizza sign, footprints, stomp effects and warning markers. For **each item**, generate **three distinct concepts in [ComfyUI](../art/comfyui.md)**. Show the user the actual images side by side, labeled A, B and C, at gameplay scale from the rider’s viewpoint. Include HUD graphics, textures, animation poses and effects wherever needed. A single set of three scene concepts does not cover individual items.

Wait for the user to choose a concept for each item before producing its final art. Record each choice with its reference and generation settings. Repeat this process for graphics discovered later. Continue independent gameplay work while choices are pending.

## Art and sound

Design a round dough-bodied city giant with basil ears, oven-mitt feet and a curling crust tail. Make its gaze track the sign. Use two soft bass stomps and a hungry chirp. Approve an original silhouette at phone size before rigging.

## Implementation and final delivery

Use the greybox only for internal testing. Deliver the complete playable event with all chosen visuals finished and integrated, including final models, materials, animation, lighting, effects, HUD, audio, collisions, scoring and recovery. Remove all temporary assets and debug aids. Verify the finished event in the running game against the chosen concepts and show the user normal-speed footage of both success and failure. Keep the plan open until the full event passes the checks below. Concept sheets, prototypes and partial integrations are intermediate work.

Start with a playable greybox and a steering-only driver in both directions. Test the toe and heel boundaries, lingering beside a planted foot, crossing during lift, both mirrored sequences and a late first dodge at high speed. Confirm that the legs never hide the second marker.

Apply the [shared release checks](BRIDGE_OPENING_PLAN.md#release-checks) before enabling this event. Record the final dimensions, successful and failed routes and any remaining issues here. No implementation, measured timings or playtest evidence yet.
