# Crosswalk pedestrian concepts

These concepts use the courier’s [approved reference](../rider-concepts/slice-bolt-adult.png) for adult proportions, faceted silhouettes and broad painted color groups. Each character has a different outline and jacket color so they can be recognized at crosswalk distance.

| Design | Features | Reproduce in ComfyUI |
| --- | --- | --- |
| [Market shopper](market-shopper.png) | Coral coat, dark bob and a cream grocery bag held at the hip | [API graph](market-shopper.api.json) |
| [Commuter](commuter.png) | Teal windbreaker, tan trousers and a compact navy backpack | [API graph](commuter.api.json) |
| [Record-shop regular](record-shop-regular.png) | Mustard jacket, ochre beanie and indigo jeans | [API graph](record-shop-regular.api.json) |

The graphs use the same Z-Image-Turbo model files, 640 × 640 canvas and sampler settings as the courier. Follow the [ComfyUI quick start](../comfyui.md). Each graph records its own prompt and seed.

## Fit for the modeling pass

- Replace the existing crosswalk figures in [world.ts](../../src/world.ts). They face across the street, so first check each design in profile and from slightly above. Preview both crossing directions next to the existing courier and scooter.
- Ground the shoe soles at the asset origin and use the existing figure’s height of roughly 1.9 game units. Keep clothes and bags close to the body within the existing 0.68 × 0.68 hazard footprint at rest.
- Face positive Z in the exported GLB. Keep the legs and arms separate with hip and shoulder pivots for the existing walk cycle. Match the courier’s budget of about 450 triangles and one painted 128 × 128 color atlas per figure.

The approval sequence is concept art, then Blender previews of the modeled figures, then game integration and release.
