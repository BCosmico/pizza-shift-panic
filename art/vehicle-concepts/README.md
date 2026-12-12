# Vehicle concepts

The [courier workflow](../courier/README.md) starts with variants in ComfyUI, then uses the selected image to build a low-poly Blender model. The [scooter workflow](../scooter/README.md) fits that geometry to the game and exports a textured GLB. The [vehicle model files](../vehicles/README.md) record the selected concepts and final geometry.

| Vehicle | A | B |
| --- | --- | --- |
| City taxi | [Box sedan](taxi-a.png) | [Fastback taxi](taxi-b.png) |
| Crossing van | [Flat-nose panel van](van-a.png) | [High-roof delivery van](van-b.png) |
| Utility cart | [Canopy cart](cart-a.png) | [Open runabout](cart-b.png) |
| Truck-event cars | [Hot hatch](event-car-a.png) | [Sport coupe](event-car-b.png) |
| Oncoming truck | [Round lamps and steel bumper](truck-a.png) | [Square lamps and split windshield](truck-b.png) |

Each PNG embeds the graph used to generate it. The matching `.api.json` files can be submitted directly to ComfyUI. They reuse the courier's Z-Image-Turbo graph, 640 × 640 latent, eight steps, sampler and scheduler. The prompts and seeds differ by concept.

## Fit for the model pass

- Size each render to the footprint from [stage.ts](../../src/stage.ts). The van and utility cart turn across the road, so their side profiles need to read at driving speed. The taxi and truck-event cars are mainly seen from behind.
- Give the event cars one body with teal, pink and gold paint variants. They currently use the taxi geometry and share its jump clearance, lighting and impact behavior. Fit the rooflines of the smaller vehicles against the clearance thresholds in [game.ts](../../src/game.ts).
- Use the truck images for the cab and bumper treatment. Their proportions resemble standard box trucks. The approved model uses a 19.2-unit-wide body, a 9.4-unit roof height and a 12-unit collision length. Position the scraper pads at the existing 13-unit reach on both sides so the effects meet the visible hardware. See [world.ts](../../src/world.ts) and [truck-effects.ts](../../src/truck-effects.ts).
