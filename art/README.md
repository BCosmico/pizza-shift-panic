# Game art workflow

Use this workflow for characters, vehicles, buildings, props, road surfaces, signs, effects and interface art. The game uses a late-1990s arcade look. Start with a clear silhouette, broad color groups and a few details that survive the game’s low render resolution. Use faceted geometry and small painted textures where they suit the asset. Take cues from references and design original assets for this game.

## 1. Define how the player will see it

Identify where the asset appears, what it communicates, and the camera angle, lighting and screen size at which it has to work. Use an existing in-game frame for scale when possible. A hazard needs an identifiable outline at driving speed. A storefront needs a recognizable sign and roofline. A rider needs a silhouette that reads from behind and during a lean.

Find the code that owns placement and behavior before choosing dimensions. Record any contact points, pivots, collision boundaries or moving pieces. Choose a triangle count, texture size and material count based on screen coverage and how many copies can appear together. The courier’s 450-triangle budget is one example. A repeating prop, a road tile and a HUD icon have different costs.

## 2. Choose the simplest authoring path

| Asset | Authoring and export | Game entry point |
| --- | --- | --- |
| Character, vehicle or distinctive 3D prop | Use Blender for silhouette, fit, UVs and moving pivots. Use a Blender Python script when dimensions or variants benefit from repeatable generation. Export a textured GLB. | [world.ts](../src/world.ts) and [wipeout.ts](../src/wipeout.ts) for crash pieces |
| Repeating scenery or track geometry | Reuse the procedural mesh builders and materials where they express the shape. Use a reusable GLB when a distinctive silhouette calls for authored geometry. | [world.ts](../src/world.ts) for drawing and [stage.ts](../src/stage.ts) for course geometry and placement |
| Surface texture, decal or sign | Paint a small PNG or use ComfyUI for a starting image. Clean the result at export size, check seams on repeated surfaces and set critical lettering by hand. | The material or geometry that displays it in [world.ts](../src/world.ts) |
| Weather, particles or light | Tune existing effects in code and use a texture where a graphic is needed. Check motion, visibility and reduced-motion behavior. | [atmosphere.ts](../src/atmosphere.ts), [night-lights.ts](../src/night-lights.ts) and [truck-effects.ts](../src/truck-effects.ts) |
| HUD, menus or icons | Use HTML and CSS for layout and readable labels. Author a raster asset when the design calls for an illustration or pixel icon. Check desktop and touch layouts. | [index.html](../index.html), [style.css](../src/style.css) and [main.ts](../src/main.ts) |

## 3. Explore and produce

Use a sketch, a blockout or a few concept images when the silhouette, palette or composition needs exploration. For ComfyUI, prompt for the asset’s purpose, proportions, view and the details that must read in-game. Compare variants at approximate gameplay size. Keep the chosen reference, and save the API graph, model filenames, seed and settings when generation materially informs the result. The [courier example](courier/README.md) includes a runnable graph and local setup for Z-Image-Turbo. Check the installed model and server address before using it. Other tools can produce the same deliverables.

Build the asset against the measurements from step 1. Use geometry for the outline and moving pieces. Put surface detail into paint. Check a texture in place for scale, seams and readability. Check the exported model for triangle count, material count, texture dimensions, orientation and pivots. Keep editable source, any required build script, and regeneration instructions under `art/`. Put new runtime files under `src/assets/` where appropriate and reference them through Vite so the production bundle works under the GitHub Pages subpath.

## 4. Verify in the game

- View the asset at gameplay size and speed. Check representative lighting, background contrast and camera angles. For UI, also check touch layouts and readability.
- Compare visible ramps, hazards and delivery bay markings to the course data used by the simulation. When changing course generation, inspect section 0, a later section and the flat connector.
- Check repeated assets together for obvious seams or repetition and for rendering cost. Exercise any state that changes the asset, such as a vehicle crossing, delivery camera move or wipeout.
- Use the checks in [AGENTS.md](../AGENTS.md). Run `npm run build` for runtime changes and `npm run test:e2e` for rendering, HUD or input changes. Run `npm test` when gameplay or course behavior changes. Review an in-game frame as well, since automated tests exercise behavior and can miss art problems.

The [courier workflow](courier/README.md) walks through the full path from reference and ComfyUI concept to Blender, GLB and a chase-camera frame.
The [scooter workflow](scooter/README.md) shows how to reuse an approved concept and build a second asset around an existing model’s contact points.
The [traffic vehicle workflow](vehicles/README.md) shows how to fit approved Blender models to course hazards and reuse geometry across paint variants.
