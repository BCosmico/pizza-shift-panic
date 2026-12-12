# Crosswalk pedestrians

The [approved ComfyUI concepts](../pedestrian-concepts/README.md) establish the three silhouettes and palettes. The Blender builder follows the [courier workflow](../courier/README.md) with rigid faceted parts and one packed, nearest-filtered 128 × 128 color atlas per figure. Eyes, brows, cheeks and lips are painted into the atlas. A small nose mesh gives each head depth in profile.

The three Blender files have ground-level origins and export facing positive Z. The arms and legs use shoulder and hip pivots for the game’s crosswalk walk cycle. The figures stand about 1.8 to 1.9 units tall. The clothing and shoes are broadened for the chase-camera silhouette, with the bag and backpack kept near the body.

## Regenerate the models and approval images

Run from the repository root with Blender 5.3.1 or a compatible version. The build recreates the three editable Blender files beside the script.

```powershell
$pedestrianApproval = Join-Path $env:TEMP 'pizza-pedestrian-approval'
blender -b --python-exit-code 1 --python art/pedestrians/build_pedestrians.py -- --out $pedestrianApproval
blender -b --python-exit-code 1 --python art/pedestrians/render_previews.py -- --assets $pedestrianApproval
```

The preview script imports the exported GLBs. It renders a [lineup](lineup.png), [facial texture close-ups](faces.png) and a [crosswalk view with the scooter and courier](chase.png). The crosswalk view uses the chase camera’s height, distance and field of view.

After approval, export with `--out src/assets` to replace the models bundled by [pedestrians.ts](../../src/pedestrians.ts). Check the existing crossings in the running game in both directions and across a delivery change.
