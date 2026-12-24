# Cloud Hop art

Status: built in `src/clouds.ts` from the owner's choices below (2026-12-23); released in v0.38.0. The items are listed in [Cloud Hop](../../plans/CLOUD_HOP_PLAN.md). Shapes are built in code, with no imported models. Since the PS1 art pass (2026-12-24) they use three textures from [ps1-look/build.py](../ps1-look/build.py): `cloud.png` on the cushion and puffs, `cloud-ramp.png` on the ramp and `star-coin.png` as the landing marker. The [game clips](#game-clips) show the older flat look.

`python art/cloud-hop/generate.py [item ...]` regenerates the concepts (ComfyUI running, see [comfyui.md](../comfyui.md)). Each image has its prompt and seed in the matching `.api.json`. [concepts/overview.png](concepts/overview.png) shows all nine sheets.

| Item | Sheet | Choice |
| --- | --- | --- |
| cloud-ramp | [sheet](concepts/sheet-cloud-ramp.png) | A |
| cloud-icon | [sheet](concepts/sheet-cloud-icon.png) | none picked: ramp A's painted and floating clouds are the icon |
| cloud-body | [sheet](concepts/sheet-cloud-body.png) | B |
| landing-marker | [sheet](concepts/sheet-landing-marker.png) | C |
| puff-in | [sheet](concepts/sheet-puff-in.png) | A |
| bounce-squash | [sheet](concepts/sheet-bounce-squash.png) | A, keeping the current bounce motion |
| dispersal | [sheet](concepts/sheet-dispersal.png) | A |
| falling-pose | [sheet](concepts/sheet-falling-pose.png) | keep as built |
| road-landing | [sheet](concepts/sheet-road-landing.png) | keep as built |

The concepts are text-to-image scenes, not composites of the game. Several "in the sky" prompts kept the camera near street level, so judge shape and color rather than framing. `road-landing-b` drew a second scooter by mistake.

## Game clips

Frame-stepped at game speed, without sound. Seed 3, `?events=clouds,bridge`.

- [clear-landscape.mp4](clear-landscape.mp4) and [clear-portrait.mp4](clear-portrait.mp4): start 100, five clouds.
- [miss.mp4](miss.mp4): same course, missing the second cloud.
- [late-start.mp4](late-start.mp4): start 600, three clouds, portrait, then lining up with the bay.

## Differences from the concepts

- The ramp keeps its straight collision shape, so it does not curve up like ramp A.
- The clouds use a paler top and blue-grey sides: body B's cream blended into the beach sand.
- The marker has an amber outline so the yellow reads on a pale cloud.
- The landing clouds are no longer square-cut like body B. At Review C (2026-12-24) the owner asked for a better model, so each one is a rounded cushion with a scalloped edge and soft puffs. Its flat top ends where a landing starts to miss (2.2 m from the middle), and the puffs beside it stay lower.
