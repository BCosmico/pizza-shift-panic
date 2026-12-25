# Courier art workflow

This is a worked example of the [game art workflow](../README.md).

The rider uses an approved image as a visual reference, a scripted Blender scene as editable geometry, and a binary glTF file in the browser. The scooter, delivery box, light emitter and loose pizza belong to the game. The art tools run offline during authoring. Playing the game requires only the exported GLB.

## Reproduce the look in ComfyUI

1. Start with the camera and pose. The Radikal Bikers references established an upright rider on a step-through scooter, bent elbows and boots on the floorboard. Moto Racer informed the strong color separation at chase-camera distance. Use reference images to identify these features. The original generation used text conditioning.
2. Explore a few distinct silhouettes with the same pose and palette. The first pass produced [Bolt](../rider-concepts/01-bolt.png), [Checker](../rider-concepts/02-checker.png) and [Slice](../rider-concepts/03-slice.png). Compare at thumbnail size. Record which elements the art direction selects. Here it selected Slice’s worn orange jacket and pizza emblem, Bolt’s faceted teal helmet and ivory lightning, then asked for realistic adult proportions.
3. For the proportion pass, specify adult limb lengths, shoulders roughly twice helmet width, seat contact, hands at the bars and the whole scooter in frame. Keep the requested geometry and texture budgets in the brief, then measure them in the export. The [approved PNG](../rider-concepts/slice-bolt-adult.png) and [API workflow](../rider-concepts/slice-bolt-adult.api.json) preserve the actual result and complete prompt.
4. Follow the [ComfyUI quick start](../comfyui.md) to submit the saved graph. The courier image appears under `pizza-courier` in the configured output directory. The original concept PNGs also embed their API graph in the PNG `prompt` metadata.

## The jacket slice

The slice on the back is the same pizza as everywhere else. [ps1-look/build.py](../ps1-look/build.py) makes [jacket-slice.png](jacket-slice.png) (48 x 41, stored mirrored) from [sources/pizza.png](../ps1-look/sources/pizza.png), and the builder paints it into the atlas at x 8, y 12. That box is `SLICE_BOX` in [courier-atlas.ts](../../src/courier-atlas.ts): jacket prints repaint all of it, so the slice must stay inside. After changing the pizza, run `python art/ps1-look/build.py jacket-slice`, then the two Blender commands below.

## The face, clothes and helmet

[ps1-look/people.py](../ps1-look/people.py) paints [face.png](face.png) (44 x 24, atlas x 32, y 104) and [clothes.png](clothes.png) (atlas y 72 to 103, twelve 16 x 16 tiles). [ps1-look/build.py](../ps1-look/build.py) `helmet` paints [helmet.png](helmet.png) (64 x 64, atlas x 64, y 0). The first four columns of the helmet must stay free of the bolt: [courier-atlas.ts](../../src/courier-atlas.ts) reads the shading there and gives it to the other helmets, which it paints when the game runs. The helmet's four flat tiles stay flat because the same file recolors them.

## Build the model

Run these commands from the repository root with Blender 5.3.1 or a compatible Blender executable on PATH. On Windows, use the quoted full path to `blender.exe` with PowerShell’s call operator if needed.

```sh
blender -b --python-exit-code 1 --python art/courier/build_courier.py
blender -b art/courier/courier.blend --python-exit-code 1 --python art/courier/render_preview.py
```

The [builder](build_courier.py) writes [courier.blend](courier.blend) and [the game GLB](../../src/assets/courier.glb). The second command renders [two views of the actual mesh](courier-preview.png). The builder recreates the files from scratch, so carry lasting edits into the script or save hand-edited Blender variants under another name.

- **Geometry.** The rider uses 444 exported triangles against a 450-triangle design budget. `Body` (jacket, neck, head and nose) and `Helmet` (shell and black peak) are two meshes with one origin at (0, 1.35, 0), so hats can take the helmet's place; [world.ts](../../src/world.ts) and [pizzeria.ts](../../src/pizzeria.ts) look them up by those names. Four separate rigid limbs have origins at the shoulders and hips. Elliptical sections establish the helmet crown, jacket taper, bent elbows, knees and boots. Most detail comes from paint. Keep the limb names `Arm.L`, `Arm.R`, `Leg.L` and `Leg.R` when revising this model because the wipeout animation rotates these objects.
- **Texture.** One shared material uses a packed 128 × 128 color atlas with nearest magnification. Paint localized detail where the camera can see it. The jacket back spans three faces so the pizza patch stays continuous. The texture and UVs are generated together in the builder. The same image is embedded in the GLB.
- **Fit.** Builder coordinates are lateral offset, height and forward distance. The conversion helper maps these to Blender axes for Y-up glTF export. Keep the tires on the game’s ground plane and compare to the existing scooter dimensions before resizing a rider. For this pose the seat top is 0.99 units high, grip centers are around height 1.34 and forward distance 0.55, and the footboard top is 0.39. The scooter contact meshes live in [world.ts](../../src/world.ts).
- **Runtime.** Vite bundles the GLB through an asset URL so deployment works under the GitHub Pages subpath. Babylon parents the imported root to the steering and jump rig. [wipeout.ts](../../src/wipeout.ts) clones its parts, shares their geometry and material, and rotates the limbs around the exported pivots.

## Check a revision

Run `npm test`, `npm run build` and `npm run test:e2e` with the project’s Node and browser setup. Compare a real [chase-camera frame](chase-view.png) with the Blender view. Check whether the jacket emblem clears the pizza box, the helmet separates from the shoulders, the hands meet the grips and both boots sit on the footboard. Watch a turn, jump, delivery camera move and wipeout for orientation, clipping and pivot errors. The browser suite exercises driving and rendering; visual review catches fit and texture regressions.

To verify the budget independently, read the JSON chunk of the exported GLB. For its triangle primitives, add the index accessor counts and divide by three. Check the embedded PNG dimensions and sampler as well. This asset has six meshes, one material and one 128 × 128 image. Its compressed file size is a separate measurement from its triangle count.
