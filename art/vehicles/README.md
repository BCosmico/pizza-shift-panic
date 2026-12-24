# Vehicle models

The selected concepts are [Taxi A](../vehicle-concepts/taxi-a.png), [Van B](../vehicle-concepts/van-b.png), [Cart A](../vehicle-concepts/cart-a.png), [Truck-event car A](../vehicle-concepts/event-car-a.png) and [Truck B](../vehicle-concepts/truck-b.png).

| Vehicle | Blender source | GLB | Preview | Triangles |
| --- | --- | --- | --- | ---: |
| City bus | [BLEND](city-bus.blend) | [GLB](../../src/assets/city-bus.glb) | [Street Collapse](../street-collapse/street-collapse.mp4) | 892 |
| City taxi | [BLEND](city-taxi.blend) | [GLB](../../src/assets/city-taxi.glb) | [Front and rear](city-taxi-preview.png) | 836 |
| Crossing van | [BLEND](crossing-van.blend) | [Cream](../../src/assets/crossing-van.glb), [coral](../../src/assets/crossing-van-coral.glb), [teal](../../src/assets/crossing-van-teal.glb) | [Front and rear](crossing-van-preview.png) | 932 each |
| Utility cart | [BLEND](utility-cart.blend) | [GLB](../../src/assets/utility-cart.glb) | [Front and rear](utility-cart-preview.png) | 838 |
| Event hatchback | [BLEND](event-hatch-teal.blend) | [Teal](../../src/assets/event-hatch-teal.glb), [pink](../../src/assets/event-hatch-pink.glb), [gold](../../src/assets/event-hatch-gold.glb) | [Front and rear](event-hatch-teal-preview.png) | 774 each |
| Oncoming truck | [BLEND](oncoming-truck.blend) | [GLB](../../src/assets/oncoming-truck.glb) | [Front and rear](oncoming-truck-preview.png) | 1,658 |

The [street traffic](street-scale.png) and [truck event](truck-scale.png) previews use the actual courier and scooter exports in a Blender scene with the game's chase-camera angle and scale.

## Rebuild

Run from the repository root with Blender 5.3.1 or a compatible version.

```sh
blender -b --python-exit-code 1 --python art/vehicles/build_vehicles.py
blender -b --python-exit-code 1 --python art/vehicles/render_previews.py
```

Add names after `--` to build only those, for example `-- city-taxi`.

Each export has a body mesh, separate axle-centered wheel meshes and one embedded 256 × 128 nearest-filtered atlas. The hatchback and van builds reuse one shape per vehicle with three paint palettes each. Keep lasting changes in the builder because it regenerates the source scenes and the runtime GLBs under `src/assets/`.

## Painted atlases

[skin.py](skin.py) paints each atlas from the finished shape, so a shape change repaints itself:

1. Every large outer face is drawn flat from the side it looks toward: side, front, rear or top. `LAYOUTS` sets how much of the atlas each view gets.
2. Base colors get their shading: lit from above, darker toward the sill, sky and two streaks in the glass.
3. The `paint_...` function of the vehicle in [build_vehicles.py](build_vehicles.py) adds door lines, handles, stripes and logos, in metres on the model.

Small parts (lamps, mirrors) and hidden faces use shaded 8 × 8 chips. Both sides share one picture, so side artwork is mirrored on one of them. Do not put lettering there. The food cart in [night-market](../night-market/README.md) uses the same script.

## Game fit

[vehicles.ts](../../src/vehicles.ts) scales the road vehicles to the individual hazard footprints in [stage.ts](../../src/stage.ts) and positions the headlight beams at the modeled lamps. The truck faces oncoming traffic and has a 19.2-unit-wide cargo box, 26-unit span across the scraper pads, 12-unit length, 10.5-unit cab and 12.4-unit cargo roof. The Tower variant keeps the bumper and scraper pads at the original heights. The collision profile in [stage.ts](../../src/stage.ts) follows the two roof heights. In [game.ts](../../src/game.ts), the jump and truck both advance with distance traveled so the scooter clears the roof even when a boost expires in midair.
