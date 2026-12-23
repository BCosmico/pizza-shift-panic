# Wrecking Ball concepts (plan S8)

Three ComfyUI concepts, A, B and C, for each visual item. One labeled sheet per item is in `concepts/sheet-<item>.png`, and each image has its own `<item>-<a|b|c>.png` and `<item>-<a|b|c>.api.json` (full prompt and seed). `generate.py` rebuilds them with the saved Z-Image-Turbo graph from `art/vehicle-concepts/truck-a.api.json` (640 x 640, 8 steps, CFG 1, `res_multistep`, simple scheduler, seeds in the JSON). Start ComfyUI as in [../comfyui.md](../comfyui.md), with port 8197.

The shipped `generate.py` holds the final prompts. `crane`, `ball-cable`, `lane-markers` and `hud-warning` came from earlier runs with slightly different shared wording (a style line that said "arcade"). Their `.api.json` files hold the exact prompts used, so use those to regenerate them.

## Items and choices

| Item | Choice | Notes |
| --- | --- | --- |
| Crane | **A** (`crane-a.png`) | A crawler, B orange mobile crane, C blue and yellow truck crane |
| Ball and cable | **B** (`ball-cable-b.png`) | A plain iron ball, B rusty ball with hazard band, C black ball with orange band and chain |
| Crushed car | pending | Not usable yet: ComfyUI keeps drawing intact cars. Proposal: model it in Blender by squashing the existing car mesh |
| Breakaway facade | **B** (`facade-b.png`) | A red brick shop, B pastel apartment block, C stucco shop with awning |
| Rubble | **C** (`rubble-c.png`) | A concrete and orange brick, B angular slabs, C mixed planks, pipes and bricks |
| Swing shadow | **A** (`swing-shadow-a.png`) | A soft disc, B stretched oval with white outline, C disc with red warning ring |
| Lane markers | **Reuse the helicopter event's markers**, no new concept. Since 2026-12-23 both events use the red arrow floor with low glowing walls in [danger-zone.ts](../../src/danger-zone.ts). | A red hatching and green chevron arrow, B orange hazard stripes and green tint, C red X panel and green arrow panel |
| HUD warning icon | **None.** Dropped, since no other event has one. | A red triangle with ball, B yellow diamond sign, C red and white badge (weakest) |

Choices recorded 2026-12-22 by the owner. The crushed car is still open (see its row).

## Models and footage (plan S9)

Built by [build_models.py](build_models.py) with Blender 5.3 (`blender -b --python-exit-code 1 --python art/wrecking-ball/build_models.py`), previews by [render_models.py](render_models.py) in [models/](models/). Each GLB is in `src/assets/`.

| GLB | Triangles | Notes |
| --- | ---: | --- |
| `wrecking-crane.glb` | 692 | Nodes `Crawler base`, `Mast` (1 m, stretched in Y), `Boom` and `Cable` (1 m along +Z, stretched in Z), `Wrecking ball` (origin at the centre, radius 2) |
| `breakaway-facade.glb` | 696 | Front looks +Z. `Piece 01` to `Piece 12` break away, `Shell` stays, `Debris top` falls first |
| `rubble-pile.glb` | 348 | 4 x 1.1 x 2.9 |
| `crushed-taxi.glb` | 284 | Built to the real taxi's footprint (3.7 x 5.5, 0.97 high) |

Runtime: [crane.ts](../../src/crane.ts). Imported parts live in the loader's mirrored root frame, so `crane.ts` maps scene points through the model root before it places or aims a part.

Footage at normal speed, seed 2, delivery 1, 960 x 540: [clear](footage/final-clear.mp4) and [hit](footage/final-hit.mp4). The `greybox-*` clips show the earlier placeholder.
