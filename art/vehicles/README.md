# Vehicle models

The selected concepts are [Taxi A](../vehicle-concepts/taxi-a.png), [Van B](../vehicle-concepts/van-b.png), [Cart A](../vehicle-concepts/cart-a.png), [Truck-event car A](../vehicle-concepts/event-car-a.png) and [Truck B](../vehicle-concepts/truck-b.png).

| Vehicle | Blender source | GLB | Preview | Triangles |
| --- | --- | --- | --- | ---: |
| City bus | [BLEND](city-bus.blend) | [GLB](../../src/assets/city-bus.glb) | [Street Collapse](../street-collapse/street-collapse.mp4) | 892 |
| City taxi | [BLEND](city-taxi.blend) | [GLB](../../src/assets/city-taxi.glb) | [Front and rear](city-taxi-preview.png) | 834 |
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

Each export has a body mesh, separate axle-centered wheel meshes and one embedded 64 × 64 nearest-filtered atlas. The hatchback and van builds reuse one shape per vehicle with three paint palettes each. Keep lasting changes in the builder because it regenerates the source scenes and the runtime GLBs under `src/assets/`.

## Game fit

[vehicles.ts](../../src/vehicles.ts) scales the road vehicles to the individual hazard footprints in [stage.ts](../../src/stage.ts) and positions the headlight beams at the modeled lamps. The truck faces oncoming traffic and has a 19.2-unit-wide cargo box, 26-unit span across the scraper pads, 12-unit length, 10.5-unit cab and 12.4-unit cargo roof. The Tower variant keeps the bumper and scraper pads at the original heights. The collision profile in [stage.ts](../../src/stage.ts) follows the two roof heights. In [game.ts](../../src/game.ts), the jump and truck both advance with distance traveled so the scooter clears the roof even when a boost expires in midair.
