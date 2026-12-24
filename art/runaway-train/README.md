# Runaway Train art

The chosen concepts are in [concepts/](concepts/) (listed in [the plan](../../plans/RUNAWAY_TRAIN_PLAN.md#chosen-concepts-2026-12-22); `generate.py` made them). Footage at normal speed: [jump](runaway-train-jump.mp4) and [gate hit](runaway-train-gate-hit.mp4) (seed 386, delivery 1, Downtown, shipped event pool with its own placement at 356 m, 1280 x 720 landscape, Retro, 30 fps, no audio). Steering is scripted through `?manualClock` by `scripts/record-delivery.mjs --seed 386 --train clear|miss --after 346 --until 586`: the jump steers onto the loading ramp, the hit holds the road centre from the event start.

## Rebuild

Run from the repository root with Blender 5.3.1 or a compatible version, and Python with Pillow.

```sh
blender -b --python-exit-code 1 --python art/runaway-train/build_train.py
python art/runaway-train/build_textures.py
python art/ps1-look/build.py train-plate train-brick
```

| Model (`src/assets/train-*.glb`) | Source | Triangles | Materials |
| --- | --- | ---: | ---: |
| Locomotive (A) | [engine](train-engine.blend) | 1,588 | 3 |
| Boxcar (B), two color orders | [boxcar](train-boxcar.blend), [alt](train-boxcar-alt.blend) | 1,040 each | 1 |
| Flatbed (C) | [flatbed](train-flatbed.blend) | 380 | 1 |
| Wheelset, instanced under every axle | [wheelset](train-wheelset.blend) | 300 | 1 |
| Tunnel mouth (B), placed at both ends of the shed | [portal](train-portal.blend) | 816 | 2 |

Textures: `train-brick.png` (tinted by the district's facade color) and `train-plate.png`, both 64 px from [ps1-look/build.py](../ps1-look/build.py), and `train-chainlink.png` (64 px).

Each model has its own 256 x 128 painted atlas from [skin.py](../vehicles/skin.py), like the traffic: ribs, doors and a cream stripe on the boxcars, a cream and gold band on the locomotive, planks on the flatbed. The `paint_` functions at the end of [build_train.py](build_train.py) draw them. Add `-- engine` to build one model. Do not name a body color `red`: skin.py treats that name as a tail lamp.

## Game fit

[train.ts](../../src/train.ts) builds the rest along the course: track, tunnel shed, fence, back row, loading ramp, jump markers, crossing posts, gate and its break. It merges them by material ([train-shapes.ts](../../src/train-shapes.ts)), about 16,000 triangles for a whole stretch. [train-assets.ts](../../src/train-assets.ts) loads models and textures only when a course has the train.

- Model axes: x across, y up, z direction of travel; y = 0 is the road and the rail tops are at 0.13.
- Car length, width and roof or deck height follow `TRAIN_CARS` in [stage.ts](../../src/stage.ts). The engine's cab roof and chimney lip reach 3.8; its hood and rear body are lower.
- Bogie positions in the builder match `BOGIES` in `train.ts`, and the axle height and gauge match `AXLE_HEIGHT` and `GAUGE`.
- Back row windows light up and brick dims at night. The locomotive casts a headlight patch.
