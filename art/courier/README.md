# Courier art workflow

This is a worked example of the [game art workflow](../README.md).

The rider is modeled and painted by scripts and exported as binary glTF files for the browser. The owner chose the current design, option A of [these eleven](../rider-concepts/courier-rework/all-options.png), on 2026-12-26. The scooter, delivery box, light emitter and loose pizza belong to the game. The art tools run offline during authoring. Playing the game requires only the exported GLBs.

## How the first look was found in ComfyUI

1. Start with the camera and pose. The Radikal Bikers references established an upright rider on a step-through scooter, bent elbows and boots on the floorboard. Moto Racer informed the strong color separation at chase-camera distance. Use reference images to identify these features. The original generation used text conditioning.
2. Explore a few distinct silhouettes with the same pose and palette. The first pass produced [Bolt](../rider-concepts/01-bolt.png), [Checker](../rider-concepts/02-checker.png) and [Slice](../rider-concepts/03-slice.png). Compare at thumbnail size. Record which elements the art direction selects. Here it selected Slice’s worn orange jacket and pizza emblem, Bolt’s faceted teal helmet and ivory lightning, then asked for realistic adult proportions.
3. For the proportion pass, specify adult limb lengths, shoulders roughly twice helmet width, seat contact, hands at the bars and the whole scooter in frame. Keep the requested geometry and texture budgets in the brief, then measure them in the export. The [approved PNG](../rider-concepts/slice-bolt-adult.png) and [API workflow](../rider-concepts/slice-bolt-adult.api.json) preserve the actual result and complete prompt.
4. Follow the [ComfyUI quick start](../comfyui.md) to submit the saved graph. The courier image appears under `pizza-courier` in the configured output directory. The original concept PNGs also embed their API graph in the PNG `prompt` metadata.

## The jacket slice

The slice on the back is the same pizza as everywhere else. [ps1-look/build.py](../ps1-look/build.py) makes [jacket-slice.png](jacket-slice.png) (48 x 41, stored mirrored) from [sources/pizza.png](../ps1-look/sources/pizza.png), and the builder paints it into the atlas at x 8, y 12. That box is `SLICE_BOX` in [courier-atlas.ts](../../src/courier-atlas.ts): jacket prints repaint all of it, so the slice must stay inside. After changing the pizza, run `python art/ps1-look/build.py jacket-slice`, then `build_courier.py`.

## The clothes and helmet

[ps1-look/people.py](../ps1-look/people.py) paints [clothes.png](clothes.png) (atlas y 72 to 103, twelve 16 x 16 tiles). [ps1-look/build.py](../ps1-look/build.py) `helmet` paints [helmet.png](helmet.png) (64 x 64, atlas x 64, y 0). The first four columns of the helmet must stay free of the bolt: [courier-atlas.ts](../../src/courier-atlas.ts) reads the shading there and gives it to the other helmets, which it paints when the game runs. The helmet's four flat tiles stay flat because the same file recolors them.

## The heads and the three faces

[build_heads.py](build_heads.py) paints and models all twelve riders and the four full masks (skull, astronaut, robot, ninja). Each has three faces:

| Face | When | Texture column |
| --- | --- | --- |
| `smirk` | Riding, the menu and the garage | 1 |
| `grin` | The delivery close-up | 2 |
| `shock` | The tumbling courier in a crash or fall, and the first 1.2 s back on the scooter | 3 |

`head.ID`, `head.ID.grin` and `head.ID.shock` share their points and differ only in texture coordinates, so a new expression adds no mesh, texture or draw call. [expression.ts](../../src/expression.ts) decides which face shows, as a pure function. In the delivery close-up the head also turns toward the camera (`headTurn` in [delivery-camera.ts](../../src/delivery-camera.ts)). In a crash the courier is thrown backward, facing the camera, so the shock can be seen.

To change a rider, edit their entry in `RIDERS` (skin, hair, eyes, lips, jaw). Hair is one function per rider: it returns the bare-headed hair, the flat hair shown under headgear and, for some, a part that swings. Pass a file name to `build_heads.py` to also save a sheet of every face.

## Build the model

Run from the repository root. The first two need only Python with Pillow. The hats still need Blender 5.3.1 or a compatible version.

```sh
python art/courier/build_courier.py    # body, limbs and helmet: src/assets/courier.glb
python art/courier/build_heads.py      # heads, faces, ears, hair, beards: src/assets/heads.glb
blender --background --python-exit-code 1 --python art/courier/build_wardrobe.py    # hats: src/assets/wardrobe.glb
```

After changing skin tones in `RIDERS`, also run `python art/ps1-look/riders.py`, which paints the matching hands. [mesh.py](mesh.py) holds the shared shapes and the GLB writer.

- **Geometry.** The rider without a head uses 994 triangles against a limit of 1,000. `Body` and `Helmet` are two meshes with one origin at (0, 1.35, 0). Four rigid limbs have origins at the shoulders and hips. Keep the names `Arm.L`, `Arm.R`, `Leg.L` and `Leg.R`, because the wipeout rotates these objects. Smooth shading and soft baked light sit in the vertex colors.
- **Heads.** Points are written in the old head's coordinates, and `mesh.head()` scales them to the larger head. The hats get the same transform in `build_wardrobe.py`, so a head, its hair and its hat always fit together.
- **Texture.** The body uses a 128 x 128 atlas, and the heads share one 256 x 1024 sheet with one row per head. Both use nearest magnification. The jacket back stays continuous for the pizza patch.
- **Fit.** The seat top is 0.99 units high, grip centers are around height 1.34 and forward distance 0.55, and the footboard top is 0.39. The scooter lives in [world.ts](../../src/world.ts).
- **Runtime.** [wardrobe.ts](../../src/wardrobe.ts) puts the head, hair and hat on the riding, crash and title couriers by swapping geometry. [wipeout.ts](../../src/wipeout.ts) rotates the limbs around the exported pivots.

## Check a revision

Run `npm test`, `npm run build` and `npm run test:e2e`. `tests/wardrobe-model.test.ts` checks the triangle limits, the three faces, and that hair stays inside the helmet and hats. Then look at the running game: try combinations with `window.tryOn({ rider: 'luna', helmet: 'wizard' })` under `?debug`, and record a delivery and a crash with `scripts/record-delivery.mjs`. Check that the emblem clears the pizza box, the hands meet the grips, both boots sit on the footboard, and nothing clips in a turn, jump, delivery or crash.
