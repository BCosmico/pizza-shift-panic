# Neon Night Market art

Art for the [Neon Night Market district](../../plans/NIGHT_MARKET_PLAN.md) (`course.districtId === 'night-market'`): the runaway food cart, the stall-squeeze awnings, stall kerbs, lantern strings, blade signs and the district's textures and effects. Palette: deep plum, teal, warm red and gold. Every design is original and every sign is a pictogram with no lettering.

## Fit sheet

Measured from the hazard and freight data in [stage.ts](../../src/stage.ts) and [game.ts](../../src/game.ts), and from an in-game frame next to a taxi ([market-scale.png](market-scale.png) is the Blender scale check, [screens/cart-beside-taxi.jpg](screens/cart-beside-taxi.jpg) is the game). The chase camera is about 4.35 m above the rider with a 0.82 rad vertical field of view, so on a 540 px tall frame an object at distance *d* is about `270 / (0.434 d)` px per metre.

| Item | Footprint | Height | Ground contact | Pivot and parts | Screen size |
| --- | --- | --- | --- | --- | --- |
| **Food cart** (`foodcart` hazard) | 1.6 m along the road (X) x 2.3 m across it (Z). Collision half extents are 0.8 and 1.15. The node is yawed 90 degrees by the crossing direction, so +Z is the way it rolls. | Top 1.5 m (`FOODCART_TOP`); modeled top 1.48. The scooter's full jump clears it. | Two rear wheels (radius 0.31, axle z -0.56) and two front casters (radius 0.19, axle z +0.74). | Body origin at ground level in the middle of the footprint. Wheel origins sit on their axles (`Wheel.L/R`, `Caster.L/R`) and spin about X. `Steam vent` empty at (-0.5, 1.47, -0.62). Drawn exactly inside the collision box, not yawed off it. | 1.5 m is 31 px tall at 30 m and 20 px at its 46 m lead. A taxi (1.9 m) is 26 px at 46 m, so the cart reads about four fifths of a taxi's height and half its width. Striped canopy and steam carry the read. |
| **Squeeze awning** (`freight.kind === 'squeeze'`) | 8.6 m wide x 1 m deep, from its curb to 0.3 m past the road centre (`SQUEEZE_OVERLAP`). | 2.4 m of canvas hanging from a 2.4 m hinge, modeled to 2.5 m including the roller tube. | Stands on the road at `panel.distance` (410 and 434 in the current course), yawed to the road heading. | Mesh origin is the hinge, the curb-side top edge. `hinge.rotation.z` runs from 0 (down, collision box) to 1.75 rad (swung up and slightly over its stall, stowed). Stall mast, cross arm, lantern and pictogram sign are separate children that do not fold. | 133 px wide x 37 px tall at 40 m; a banner the rider reads from the 350 m warning on. |
| **Stall kerb** (`course.kerbs`) | Stall fronts 1.4 m deep in 3 m bays, with their near face 0.3 m outside the narrowed road edge `course.roadWidth`. | Counter 1.1 m, posts 2.5 m, canvas 2.45 to 3.0 m (never over the road). | Sits on the pavement beside the curb. | Static, batched with the stretch. Painted curb is 1.6 m red and cream blocks, 0.5 m wide, centred on the edge, drawn lit so rain does not hide them. | 1.5 m of narrowing is 8 percent of the road width, so the painted edge does the work: it stays bright in rain and at night. |
| **Lantern string** | Spans building line to building line (about 22 to 25 m). | Wire 7.2 m at the walls, sagging 1 m. Lanterns 0.42 x 0.52 x 0.42 m hang 0.36 m below the wire. | Overhead only. Warm and red light pools on the road under every string. | Wires are rolled facade boxes. Lanterns and signs use their own textures. | Above the lens in landscape; 9 lanterns per string, a string every `STRING_LIGHT_SPACING` (14 m). |

## Concepts

Nine Z-Image-Turbo concepts, saved with their graphs, seeds and the model files named in [market.api.json](../city/concepts/market.api.json). [make_concepts.py](make_concepts.py) rewrites the graphs and reruns them. Each graph is `concepts/<name>.api.json` and the image sits beside it.

| Subject | Variants | Pick and why |
| --- | --- | --- |
| Food cart | [A](concepts/foodcart-a.png), [B](concepts/foodcart-b.png), [C](concepts/foodcart-c.png) | **A.** The striped canopy and the steaming vent give the clearest silhouette at 20 px and say "food" without text. B is a nice glass case but loses the canopy stripes. C is a plum box with no top silhouette. The model takes A's canopy, pot and lantern, in plum, teal and gold so it separates from the grey asphalt A was drawn on. |
| Stall row | [A](concepts/stallrow-a.png), [B](concepts/stallrow-b.png), [C](concepts/stallrow-c.png) | **B for structure, C for daylight.** B's red and white painted curb blocks and counter fronts are the stall kerb. C shows that saturated awnings and unlit lanterns carry the district at noon, and A's strings of lanterns are the model for the overhead lights. |
| Skyline | [A](concepts/skyline-a.png), [B](concepts/skyline-b.png), [C](concepts/skyline-c.png) | **A.** Low roofs, neon pictogram towers, lantern poles and steam read as a market at dusk. B's pagoda roofs lean on a real-world style and C is a flat silhouette. The skyline is only a concept for now: the six-row sky panorama lives in `city.ts` and `art/city/paint.py` and was not changed. |

## Models

[build_market.py](build_market.py) builds both models with Blender 5.3 and reuses the traffic builder's palette atlas ([build_vehicles.py](../vehicles/build_vehicles.py)). Run from the repository root:

```sh
blender -b --python-exit-code 1 --python art/night-market/build_market.py
blender -b --python-exit-code 1 --python art/night-market/render_previews.py
```

| Model | Blender source | GLB | Preview | Triangles |
| --- | --- | --- | --- | ---: |
| Food cart | [food-cart.blend](food-cart.blend) | [food-cart.glb](../../src/assets/food-cart.glb) | [food-cart-preview.png](food-cart-preview.png), [market-scale.png](market-scale.png) | 424 |
| Squeeze awning | [market-awning.blend](market-awning.blend) | [market-awning.glb](../../src/assets/market-awning.glb) | [market-awning-preview.png](market-awning-preview.png) | 428 |

The awning uses a 64 x 64 palette atlas. The food cart has its own painted 256 x 128 atlas, made by [skin.py](../vehicles/README.md#painted-atlases). Bounds measured in the game with the node yaw removed: awning 8.61 x 2.5 x 1.0 m about its centre; cart x +-0.79, z -1.15 to 1.04, top 1.48.

## Procedural scenery

[market.ts](../../src/market.ts) builds the district and [scenery.ts](../../src/scenery.ts) holds the shared scenery interface, with Downtown and Port Electric moved over unchanged. A district is a `facades` palette, a lot height, a per-lot builder and an optional per-street builder; [world.ts](../../src/world.ts) picks one with `SCENERY[course.districtId]`.

- **Lots.** Plum, teal and red buildings 7.5 to 13.5 m tall, a lit shopfront under striped canvas, pavement barrows with produce, a pictogram blade sign on every other lot.
- **Kerbs.** Stall fronts and painted curb blocks follow `course.roadWidth` through the 8 m ramps at each end, leave an open bay where a food cart starts, and keep clear of crossings.
- **Lantern strings.** `STRING_LIGHT_SPACING` (market.ts) is the one knob for density. Strings are left out of mega-event spans, ramps, road features, the rooftop chain and the last 45 m before the bay, so nothing overhead clips a truck, helicopter or the gold bay.
- **Squeeze framing.** Each awning gets a stall mast, cross arm, lantern and sign instead of the gantry; mint guides run per lane, and the second lane starts after the first awning.
- **Light.** Lantern and curb glow are on `night-lights.ts` patches (`neon[2]` warm, `neon[3]` red) so they follow `night` and add the wet-road reflection.

Textures come from [paint.py](../city/paint.py): [market-awning.png](../../src/assets/market-awning.png) (four 16 px colourways with a scalloped valance) and [lantern.png](../../src/assets/lantern.png) (red, gold, teal and plum lanterns).

## Signs and effects

[build_effects.py](../effects/build_effects.py) now makes a 8 x 6 atlas. Cells 0 to 31 are unchanged (verified pixel for pixel); 32 to 37 are steam (`FX.steam`) and 38 to 41 are lantern flicker (`FX.glow`). [sign-market.png](../../src/assets/sign-market.png) is four 32 px pictograms: noodle bowl, skewer, lantern and tea cup. Sprite use stays well under the 600 sprite capacity: at most 24 lantern halos, a few steam puffs per stall and three per cart.

## Sky conditions

Frames are in [screens](screens). Each condition has a kerb view and a cart view; the squeeze is shown in all six too.

| Condition | What it shows |
| --- | --- |
| Daylight | Lanterns unlit (30 percent emissive), awnings saturated, steam readable, no road pools. |
| Dusk | Full glow begins; halos at 0.47 alpha. |
| Night | Full lantern glow, halos and warm and red road pools; signs lit. |
| Dawn | Low glow (the night value is 0.32). |
| Rain | Wet road with warm and red lantern reflections; painted curbs stay bright. |
| Snow | Frost lifts the awnings toward pale blue-white and glow stays low. |

## Frame budget

Per-frame counts from the Babylon scene, 960 x 540, averaged over distances 120, 240, 400, 560 and 720 m of a section 0 course:

| Course | Draw calls | Active indices | Scene meshes |
| --- | ---: | ---: | ---: |
| Downtown (seed 2726892157) | 112 | 56,300 | 747 |
| Neon Night Market A (seed 87628868) | 114 | 61,300 | 677 |
| Neon Night Market B (seed 1424954246) | 117 | 61,600 | 778 |

The market adds about 1 to 4 draw calls and 9 percent more indices than Downtown, because lot meshes are batched per 120 m block and the new materials (awning, lantern, sign, two light pools) are shared. Raise `STRING_LIGHT_SPACING` first if a phone is over budget.

## Before and after

Downtown and Port Electric render pixel for pixel as before: the same seeds, camera and frames were rendered from the base commit and from this branch and compared (0 differing pixels in every pair). [Downtown](screens/before-downtown-s0-240.jpg) vs [after](screens/after-downtown-s0-240.jpg), [gates](screens/before-downtown-gates-390.jpg) vs [after](screens/after-downtown-gates-390.jpg), [Port Electric cargo](screens/before-port-cargo-395.jpg) vs [after](screens/after-port-cargo-395.jpg). Draw calls and indices are identical too.

## Recordings

Normal-speed clips from the rider's view, recorded with `node scripts/record-delivery.mjs --delivery 2 --from start` (the clip starts 4 s before delivery 2's course: the connector, then the whole market course to the bay). No audio track. The sky is the one each seed draws for delivery 2.

| Clip | Seed | Shows |
| --- | --- | --- |
| [market-d2-day-landscape.mp4](clips/market-d2-day-landscape.mp4) | 774553834 | Daylight. Connector into the market, squeeze cleared (+300), carts and kerbs |
| [market-d2-night-landscape.mp4](clips/market-d2-night-landscape.mp4) | 1013904226 | Night. Squeeze cleared, a cart at 492 m beside a kerb |
| [market-d2-night-portrait.mp4](clips/market-d2-night-portrait.mp4) | 1013904226 | The same run at 390 × 844 with touch controls |
| [market-d2-rain-landscape.mp4](clips/market-d2-rain-landscape.mp4) | 3668339987 | Rain. Carts at 676 and 734 m, a kerb at 773–837 m |
| [market-d2-night-squeeze-hit.mp4](clips/market-d2-night-squeeze-hit.mp4) | 1013904226 | `--squeezeHit`: the rider holds the first awning's side and crashes into it (−2 s), then recovers |

Known gap: on an awning hit the chase camera briefly passes inside the canopy, so one frame or two fill with red. Clips above 3 MB are encoded at crf 42 and look soft.

Frame budget: `node scripts/perf-district.mjs <preview url> 147926525 352355708` (Downtown and market delivery 1, both truck openings in daylight). At 4× CPU throttle and 390 × 844, frames over 34 ms averaged 0.78% Downtown and 1.27% in the market over three runs each, within the plan's one-point target.
