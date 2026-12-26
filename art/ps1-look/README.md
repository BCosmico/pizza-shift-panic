# PS1 look

The street textures, signs, pizza and effects of the clean PS1 style. The style itself is defined in [Art direction](../README.md#art-direction), and the work is tracked in [the plan](../../plans/PS1_ART_PLAN.md).

## Build the textures

```powershell
python art/ps1-look/build.py            # everything, into src/assets
python art/ps1-look/build.py shop fence # only these
```

[build.py](build.py) needs only Pillow (checked with 13.0.0) and gives the same bytes every time. To add a texture, save its picture in `sources/` and add one row to `TILES` or `CELLS`.

| Folder or file | What it holds |
| --- | --- |
| [sources/](sources) | The original pictures. `base/` has the drawn cells and panels that build.py fills in. `rejected/` is kept as a record |
| [generate.py](generate.py) | Every prompt, model and seed, and both ComfyUI graphs. `--list` shows them, `--dry-run` prints a graph |
| `ribs`, `shutter`, `pipe`, `cloud-ramp` | Drawn in code by build.py, with no source picture: the port's containers and roller doors, shaded tubes, and the Cloud Hop ramp |
| [candidates.jpg](candidates.jpg), [candidates-events.jpg](candidates-events.jpg), [candidates-touches.jpg](candidates-touches.jpg) | The three candidates for each new picture: street, events, then crate and sand |
| [capture.mjs](capture.mjs), [baseline/](baseline) | Fixed views for before and after images |
| [perf.mjs](perf.mjs), [review-a/](review-a/README.md), [review-b/](review-b/README.md), [review-c/](review-c/README.md), [review-d/](review-d/README.md), [final/](final/README.md) | Draw calls and frame time of two builds, the review results, and the final clips and checks |

## Paint the people

```powershell
python art/ps1-look/people.py            # pedestrian atlases and courier clothes
python art/ps1-look/build.py helmet jacket-slice
```

The three jacket prints a courier earns come from `python art/ps1-look/jackets.py`, which needs nothing else.

[people.py](people.py) draws everything in code, so it has no source pictures. It writes beside the Blender builders, which must run next: [pedestrians](../pedestrians/README.md) and [courier](../courier/README.md). The owner chose the faces on 2026-12-24: white eyes with a black pupil, no iris, no outline, no glint, and a short neutral mouth. That is the pedestrians' face: the courier's three faces come from [build_heads.py](../courier/build_heads.py). [Before and after](review-a/people.jpg).

FLUX.2 klein 4B (Apache 2.0) made everything except the pizzas and the asphalt, which are Z-Image Turbo.

## Approved mockup

The owner chose clean and fun over grime on 2026-12-24.

- [clean-before-after.jpg](clean-before-after.jpg) and [mp4](clean-before-after.mp4): the approved look.
- [still-to-do.jpg](still-to-do.jpg): the 13 objects that still looked flat beside it.
- `clean/textures/` and `textures/`: the approved pictures. The worn wall, windows, shop, brick and asphalt in `textures/` are rejected.
- [audit.png](audit.png): the original art. [before-after.jpg](before-after.jpg) and [mp4](before-after.mp4): the first, worn mockup.
