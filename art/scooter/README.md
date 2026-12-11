# Scooter model

The [approved courier concept](../rider-concepts/slice-bolt-adult.png) already established the red step-through scooter. This pass used its curved rear cowl, narrow apron, dark saddle and front fender as the modeling brief. The tail lamp and plate give the rear silhouette a focal point beneath the delivery box. See the [Blender fit preview](scooter-preview.png) for the scooter and courier together.

## Rebuild

Run from the repository root with Blender 5.3.1 or a compatible version. On Windows, invoke the full path to `blender.exe` if Blender is outside PATH.

```sh
blender -b --python-exit-code 1 --python art/scooter/build_scooter.py
```

The [builder](build_scooter.py) regenerates [the editable Blender file](scooter.blend) and [the game GLB](../../src/assets/scooter.glb). The Blender file keeps the parts named and separate. The export joins them into a body mesh and two wheel meshes with 650 triangles in total and one material using an embedded 64 × 64 nearest-filtered atlas. Broad paint shades define the main panels, while a few atlas pixels give the rear cowl its cooling vents.

## Fit and integration

Builder coordinates are lateral offset, height and forward distance, in the same units as the [courier builder](../courier/build_courier.py). The seat top is at 0.99 over the hips, grip centers sit at height 1.34 and forward distance 0.55, and the footboard top is at 0.39. The wheel centers retain the original height and front-to-back spacing.

[world.ts](../../src/world.ts) parents both GLBs to the existing ride rig so they lean and pitch together. The game positions the headlight beam origin just ahead of the modeled front lens. Two flat pizza boxes are strapped to the rear rack at height 0.925. Their lower profile exposes the red cowl and tail lamp in the [chase view](chase-view.png). The game draws a separate slim box when the pizza goes airborne. Each wheel is its own GLB node with its origin on the axle, and the game rolls both by distance travelled. The tire facets alternate two rubber shades so the rotation shows.

Check the fit with the courier mounted, then run a delivery in-game. Review the rear silhouette in the chase view and the scooter profile during the delivery camera move. Check the headlight beam in dark conditions, the mounted box and the wipeout transition. Use the build and browser checks in [AGENTS.md](../../AGENTS.md).
