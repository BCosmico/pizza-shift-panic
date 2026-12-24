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
| [candidates.jpg](candidates.jpg) | The three candidates for each new street picture |
| [capture.mjs](capture.mjs), [baseline/](baseline) | Fixed views for before and after images |
| [perf.mjs](perf.mjs), [review-a/](review-a/README.md) | Draw calls and frame time of two builds, and the Review A results |

FLUX.2 klein 4B (Apache 2.0) made everything except the pizza and the asphalt, which are Z-Image Turbo.

## Approved mockup

The owner chose clean and fun over grime on 2026-12-24.

- [clean-before-after.jpg](clean-before-after.jpg) and [mp4](clean-before-after.mp4): the approved look.
- [still-to-do.jpg](still-to-do.jpg): the 13 objects that still looked flat beside it.
- `clean/textures/` and `textures/`: the approved pictures. The worn wall, windows, shop, brick and asphalt in `textures/` are rejected.
- [audit.png](audit.png): the original art. [before-after.jpg](before-after.jpg) and [mp4](before-after.mp4): the first, worn mockup.
