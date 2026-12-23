# Cloud Hop art

Status: owner choices recorded on 2026-12-23 (icon still open); final art not built. The items are listed in [Cloud Hop](../../plans/CLOUD_HOP_PLAN.md). The game still draws greybox shapes.

`python art/cloud-hop/generate.py [item ...]` regenerates the concepts (ComfyUI running, see [comfyui.md](../comfyui.md)). Each image has its prompt and seed in the matching `.api.json`. [concepts/overview.png](concepts/overview.png) shows all nine sheets.

| Item | Sheet | Choice |
| --- | --- | --- |
| cloud-ramp | [sheet](concepts/sheet-cloud-ramp.png) | A |
| cloud-icon | [sheet](concepts/sheet-cloud-icon.png) | open |
| cloud-body | [sheet](concepts/sheet-cloud-body.png) | B |
| landing-marker | [sheet](concepts/sheet-landing-marker.png) | C |
| puff-in | [sheet](concepts/sheet-puff-in.png) | A |
| bounce-squash | [sheet](concepts/sheet-bounce-squash.png) | A, keeping the current bounce motion |
| dispersal | [sheet](concepts/sheet-dispersal.png) | A |
| falling-pose | [sheet](concepts/sheet-falling-pose.png) | keep as built |
| road-landing | [sheet](concepts/sheet-road-landing.png) | keep as built |

The concepts are text-to-image scenes, not composites of the game. Several "in the sky" prompts kept the camera near street level, so judge shape and color rather than framing. `road-landing-b` drew a second scooter by mistake.

## Greybox clips

Frame-stepped at game speed, without sound. The miss and late-start clips predate the higher hops. Seed 3, `?events=clouds,bridge`.

- [greybox-clear.mp4](greybox-clear.mp4): start 100, five clouds, landscape.
- [greybox-clear-portrait.mp4](greybox-clear-portrait.mp4): the same in portrait.
- [greybox-miss.mp4](greybox-miss.mp4): same course, missing the second cloud.
- [greybox-late-start.mp4](greybox-late-start.mp4): start 600, three clouds, portrait, then lining up with the bay.
