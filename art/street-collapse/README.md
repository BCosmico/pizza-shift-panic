# Street Collapse

[Gameplay recording](street-collapse.mp4) · Delivery 2, seed 1008, scripted steering in the running browser game.

The chosen references are [Street A](break-a.png), [Ramp A](slab.png) and [Bus A](bus-a.png). Each PNG has a matching ComfyUI API graph. See the [local setup](../comfyui.md) to regenerate a concept.

## Fit and animation

- [Course geometry](../../src/stage.ts) defines two 12-unit half-road breaks followed by a 28-unit full-width gap. [Rendering](../../src/collapse.ts) splits each opening into four falling panels, with debris, exposed pipes and dust below the edge.
- At 50 units before each break, a low rumble and spreading cracks mark the failing side. Dust rises and the streetlight sways before the pavement drops at 24 units. Reduced motion keeps the cracks and directional hints without the camera shake or dust.
- The asphalt ramp is 4.3 wide and 11 long with a 2.4 rise. Its hinge at the approach edge stops moving before the rider reaches it. The cyan guide and the jump share the same offset.
- The [bus](../vehicles/city-bus.blend) has a 3.65 by 12.02 body, 4.41 high. Wheels touch the ground at zero. The front faces local +Z and the rear faces the chase camera. A parent transform pitches it into the opening opposite the ramp. The [export](../../src/assets/city-bus.glb) uses 892 triangles and one material with a 64 by 64 atlas. Rebuild with the [vehicle script](../vehicles/build_vehicles.py) following the [vehicle workflow](../vehicles/README.md).

## Review references

- [Approach](approach.png) and [jump](jump.png)
- Street [A](break-a.png) and [B](break-b.png). B shows the pipe treatment only. Exclude the unrelated car and sign.
- Ramp [A](slab.png) and [B](ramp-b.png). The [first sketch](ramp-a.png) was too steep and its arrows pointed sideways.
- Bus [A](bus-a.png) and [B](bus-b.png)
