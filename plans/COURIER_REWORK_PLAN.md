# Courier rework

**Status:** Released as v0.51.0 on 2026-12-26, after the owner's approval.

The owner disliked the old courier: the head looked detached and the mouth sat right under the nose. From [eleven options](../art/rider-concepts/courier-rework/all-options.png) they chose A on 2026-12-26, with a separate face for deliveries and one for crashes.

## What changed

- A new body with a visible neck and collar, smooth shading and baked light.
- New heads, faces and hair for all twelve riders and the four full masks.
- Three faces: a smirk while riding, a grin in the delivery close-up and shock in a crash or fall.
- The head turns toward the camera in the delivery close-up. In a crash the courier is thrown backward, facing the camera.
- Hats, outfits, prices, saves and gameplay are unchanged. Hats were refitted to the new heads.

[art/courier/README.md](../art/courier/README.md) explains how to build and change it.

## Evidence

- `npm test`: 779 pass, 0 fail, 1 existing todo.
- `npm run test:e2e`: 152 pass, 5 skipped.
- Frame times match v0.50.1 on downtown, port, market and beach (`art/ps1-look/perf.mjs`, 3 rounds), with 2 more draw calls.
- Watched in the running game: all twelve riders, hat and outfit combinations, title screen, garage, deliveries (landscape, portrait, reduced motion) and crashes into traffic, a road edge and a pier. A fall into a hole was not watched; `tests/expression.test.ts` covers its face.
- [Cast](../art/courier/rework/cast.jpg), [delivery](../art/courier/rework/delivery.mp4), [portrait delivery](../art/courier/rework/delivery-portrait.mp4), [crash](../art/courier/rework/crash.mp4), [crash at quarter speed](../art/courier/rework/crash-quarter-speed.mp4). Seed 1 (portrait: seed 2), delivery 1. The crash uses `--events train --train miss --eventAt 60`.
