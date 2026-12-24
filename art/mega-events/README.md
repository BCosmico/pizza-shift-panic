# Mega events: Flash Flood and Helicopter Disaster

Concepts came from the local Z-Image-Turbo graph described in the [ComfyUI guide](../comfyui.md). Each PNG sits beside its API graph. Output prefix is `mega/<name>`, 960 x 544, eight steps.

| Concept | Graph | Used for |
| --- | --- | --- |
| [Helicopter](helicopter.png) | [graph](helicopter.api.json) | Orange cargo helicopter, cable, swinging red container with a beacon |
| [Container](container.png) | [graph](container.api.json) | Container smashing a storefront, streetlight and parked taxi |
| [Flood](flood.png) | [graph](flood.api.json) | Brown surge with a floating taxi and dumpster, manhole geysers |
| [Scaffold](scaffold.png) | [graph](scaffold.api.json) | Orange scaffold ramp with cyan chevrons and hazard kickboards |

## Models

Built by [build_events.py](build_events.py), one nearest-filtered atlas per GLB (64 x 64, or 128 x 128 for the container), faceted boxes only. The container uses the ribbed side and doors of [ribs.png](../../src/assets/ribs.png), drawn by [art/ps1-look/build.py](../ps1-look/build.py). Rebuild from the repository root with Blender 5.3. Add `-- shipping-container` to build one asset.

```sh
blender -b --python-exit-code 1 --python art/mega-events/build_events.py
blender -b --python-exit-code 1 --python art/mega-events/render_events.py
```

| Asset | Blend | GLB | Triangles | Notes |
| --- | --- | --- | ---: | --- |
| Cargo helicopter | [BLEND](cargo-helicopter.blend) | [GLB](../../src/assets/cargo-helicopter.glb) | 488 | Origin at the cargo hook, nose +Z. Nodes `Helicopter body`, `Main rotor` (spin about Y), `Tail rotor` (spin about X) |
| Shipping container | [BLEND](shipping-container.blend) | [GLB](../../src/assets/shipping-container.glb) | 308 | 6.0 x 2.9 x 2.6, long axis X, origin at base centre. Four slings meet 5.6 above the base. Node `Warning light` blinks |
| Dumpster | [BLEND](dumpster.blend) | [GLB](../../src/assets/dumpster.glb) | 144 | 2.0 x 1.2 x 1.1 |
| Market stall | [BLEND](market-stall.blend) | [GLB](../../src/assets/market-stall.glb) | 240 | Striped awning faces +Z |

Previews: [helicopter](cargo-helicopter-preview.png), [container](shipping-container-preview.png), [dumpster](dumpster-preview.png), [stall](market-stall-preview.png) and [gameplay scale](gameplay-scale.png) with the real courier and taxi. Cars in the water and parked cars reuse the taxi, van and hatchback GLBs through [vehicles.ts](../../src/vehicles.ts).

## Runtime

- [flood.ts](../../src/flood.ts): manhole covers rattle from the warning, geysers (rain streaks, puffs, ripples) build as the rider nears, a gridded water surface whose front is the surge wall, debris carried by the flood with visual collisions, and the scaffold. The water is teal with white foam since the PS1 art pass, because textured brown water looked like sand. `flood-water.png`, `planks.png` and `pipe.png` come from [ps1-look/build.py](../ps1-look/build.py). Deck strips follow `floodDeck()` on its three straight pieces, so the visible surface matches the simulation. Cyan guide lines lead 24 m to the foot like the truck ramp.
- [helicopter.ts](../../src/helicopter.ts): the helicopter and load fly together on approach. The shadow follows the container while a fixed red danger zone with arrows to the safe side ([danger-zone.ts](../../src/danger-zone.ts)) shows where it will land. After touchdown the cable drags the container off the road and lifts it toward the next lane. Storefront, streetlight and parked car targets break about 6.5 m after each drop, when the dragged container reaches them. After the last swing the container arcs over the rider and lands at the roadside just behind them.
- The moving parts (water, geysers, debris, helicopter, cable, container, shadows) build hidden and are enabled only when the active stretch is in range, so the connector never shows them early. The merged scaffold geometry and the wreck targets are static scenery: they are visible whenever they fall within the camera's 165 m range, like ramps. Reduced motion keeps the layout but removes the rattle, ripples, rotor blur, shard flight and dust.
- The container's base centre follows `helicopterFlight()` with an extra height offset shared by the helicopter during entry. A small lean brings the slings toward the hook. At `crash.distance - 10` the cable snaps and the container arcs over the rider and lands at the roadside about 5 m behind the rider 16 m later (rider at `crash.distance + 6`).
- Camera shake comes from each module's `quake(distance)`, folded into the existing tremor in [world.ts](../../src/world.ts).

## Screenshots

[Watch all three drops in v0.22.2](helicopter.mp4) on delivery one of seed 1.

Earlier stills captured from the running game (seed 0 for the flood, seed 1 for the helicopter, delivery one).

[Geysers](screens/flood-jets.png) · [Surge](screens/flood-surge.png) · [Scaffold](screens/flood-scaffold.png) · [Warning](screens/heli-warning.png) · [Swing](screens/heli-swing.png) · [Storefront](screens/heli-storefront.png) · [Parked car](screens/heli-demolition.png) · [Crash](screens/heli-crash.png)
