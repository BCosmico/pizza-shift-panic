# Market Mile and Midnight Express

The [market](concepts/market.png) sets the daylight colors and striped awnings. The [downtown street](concepts/metro.png) sets the violet dusk skyline, cyan and pink signs and lit windows. The same shops stay in place as the lighting changes. [Road props](concepts/props.png), [pizza shop](concepts/slice.png) and [clouds](concepts/sky.png) guided the silhouettes. A second pass explored [weather](concepts/skies.png), [shop lighting](concepts/shops.png) and [track materials](concepts/track.png).

The PNG references have matching ComfyUI API graphs in [concepts](concepts). Submit each JSON as the prompt to a local ComfyUI server with Z-Image-Turbo, Qwen 3 4B and ae.safetensors installed. The graphs include the exact filenames, seeds and prompts. Only the baked textures and GLB ship to players.

## Rebuild from the repository root

Use Python 3 with Pillow and Blender 5.3.1.

```powershell
python art/city/paint.py
& 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe' -b --python-exit-code 1 -P art/city/props.py
```

[paint.py](paint.py) draws the six 1536 × 128 panorama strips, the sea, awning and lantern art, and the `paving` and `steel` tiles. Walls, windows, shopfronts, signs, road, concrete, barricade, lawn, yard, fence, sand and ramp sides come from [ps1-look/build.py](../ps1-look/build.py), which paint.py never overwrites.

Keep the panorama row order aligned with [atmosphere.ts](../../src/atmosphere.ts). The shader in [city.ts](../../src/city.ts) samples by camera direction, mixes adjacent delivery conditions and fades the skyline into fog. Asphalt, grass and sand repeat every six course units, and most other track tiles every three (`stripScale` in [city.ts](../../src/city.ts) has the exceptions). The UV origin includes the section distance to keep the pattern continuous through the tunnel.

- **Walls** (`brick`, `bigBrick`, `plaster`) repeat about every 7 m. Each facade color has one wall texture (`wallTile` in [scenery.ts](../../src/scenery.ts)), so variety adds no materials.
- **`windows` and `shop`** are 2 × 2 atlases, 128 × 128 in all. `windows` holds blinds, curtains, shutters and flower box. `shop` holds the lit window, bakery, record shop and pizzeria. Shopfronts go at street level only.
- **Texture direction** comes from `boxUvs` in [city.ts](../../src/city.ts), so pictures stand upright and unmirrored on every wall.
- **Land** behind the buildings is paving, a fence and then a lawn or yard (`land` in each district).

[props.py](props.py) regenerates [street.blend](street.blend), the runtime GLB and the [scale preview](preview.png). The preview imports the scooter after export. The four meshes share one matte material and one 128 × 128 atlas, [street-props.png](street-props.png), painted by `python art/ps1-look/build.py street-props`. Run that first. Positive game Z points down the course. The crate and beacon have faces on both sides.

| Mesh | Triangles | Fit in game units |
| --- | ---: | --- |
| Crate | 12 | Center at 0.57 high, 1.12 tall, 1.236 deep. Scale each box to 0.9 times the hazard half-width. Keep separate scatter pivots. |
| Drum | 200 | Ground origin, 1.65 tall. Fit diameter to the single or paired obstacle and depth to twice the hazard half-length. |
| Cone | 96 | 0.59 square base at 0.2 above the road, 0.7 tall on the barricade. |
| Beacon | 92 | Four units wide, spins around vertical at 8.4 above the shop ground. |

Inspect the start, the paired crates, a steep descent, both delivery sides and the tunnel on a subsequent delivery. Check daylight, dusk, night, dawn, rain and snow. Run `npm test`, `npm run build` and `npm run test:e2e` before release.
