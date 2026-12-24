# Game art workflow

For music, sound effects, Audacity projects and local ACE-Step concepts, use the [audio workflow](audio/README.md). For recorded effects, follow the [Freesound sourcing and mixing steps](audio/README.md#freesound-workflow).

Use this workflow for characters, vehicles, buildings, props, road surfaces, signs, effects and interface art. The look is defined in [Art direction](#art-direction). Start with a clear silhouette, broad color groups and a few details that survive the game’s low render resolution. Use faceted geometry and small painted textures where they suit the asset. Take cues from references and design original assets for this game.

## Art direction

**Clean mid-1990s PlayStation art: chunky, colorful and shaded like pre-rendered CGI of the time.** Crash Bandicoot first, with a hint of Radikal Bikers, Moto Racer and Crazy Taxi. This section is the one home for the style. Other docs link here.

![Before and after in the approved mockup](ps1-look/clean-before-after.jpg)

- **Clean and fun.** Freshly painted and spotless. No grime, stains, cracks, rust or run-down buildings.
- **Shaded, never flat.** Two-tone clip art and plain color swatches look wrong here. Light comes from the top left, with bright bevelled top edges, soft darker lower edges and no black outlines.
- **Texture size.** 64 × 64 pixels, 15-bit color, 16 colors. Windows and shopfronts may use up to 64 colors. An atlas follows the same limit per cell.
- **Quiet walls and road.** Wall and asphalt textures stay light and nearly neutral, because the game multiplies them by the district color. Save bright, glossy color for what the player must see.
- **Hazards read first.** A new hazard texture must be recognized at least as early as the one it replaces. Gold stays the delivery color and cyan stays the escape color.
- **Smoke and dust** fake transparency with a dither pattern, as PlayStation games did.
- **Lettering** is drawn with the game's own fonts, never by an image model. No real brands or characters.
- **Upright textures.** Windows, doors and shopfronts must never be sideways or stretched. Generate them at the shape shown in the game (windows are about 5:2), then squash them to the texture size.

For image models, prompts and the models that may not be used, see [Choose a model](comfyui.md#choose-a-model).

## Quick start for a 3D asset

1. **Check the fit.** Read the placement and collision code, then write down the footprint, height, ground contact, facing direction and any pivots or effects the mesh must meet. For road vehicles, start with [stage.ts](../src/stage.ts), [game.ts](../src/game.ts) and [vehicles.ts](../src/vehicles.ts).
2. **Compare concepts.** Use the [ComfyUI quick start](comfyui.md) for the saved graphs and Windows launcher. Show variants from the angle the player sees. Use the measured proportions for the modeling pass when the generated reference differs from the game.
3. **Build and preview.** Follow the [courier](courier/README.md), [scooter](scooter/README.md) or [traffic vehicle](vehicles/README.md) example. Use Blender 5.3.1 or a compatible version. Render the model from gameplay angles with an existing asset for scale, and check its GLB export. When approval is requested, show the concepts first, then the modeled result before runtime integration.
4. **Integrate and verify.** Keep Blender sources and scripts under `art/` and runtime GLBs under `src/assets/`. Check the model in the running game and use the checks below.

On Windows, if `blender` is missing from PATH, invoke the installed executable with PowerShell’s call operator. Adjust the path for your Blender version.

```powershell
& 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe' --version
```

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

Use a sketch, a blockout or a few concept images when the silhouette, palette or composition needs exploration. For ComfyUI, prompt for the asset’s purpose, proportions, view and the details that must read in-game. Compare variants at approximate gameplay size. Keep the chosen reference, and save the API graph, model filenames, seed and settings when generation materially informs the result. The [ComfyUI quick start](comfyui.md) covers the model files, server launch and graph submission. Other tools can produce the same deliverables.

Build the asset against the measurements from step 1. Use geometry for the outline and moving pieces. Put surface detail into paint. Check a texture in place for scale, seams and readability. Check the exported model for triangle count, material count, texture dimensions, orientation and pivots. Keep editable source, any required build script, and regeneration instructions under `art/`. Put new runtime files under `src/assets/` where appropriate and reference them through Vite so the production bundle works under the GitHub Pages subpath.

## 4. Verify in the game

- View the asset at gameplay size and speed. Check representative lighting, background contrast and camera angles. For UI, also check touch layouts and readability.
- Compare visible ramps, hazards and delivery bay markings to the course data used by the simulation. When changing course generation, inspect section 0, a later section and the flat connector.
- Check repeated assets together for obvious seams or repetition and for rendering cost. Exercise any state that changes the asset, such as a vehicle crossing, delivery camera move or wipeout.
- Use the checks in [AGENTS.md](../AGENTS.md). Run `npm run build` for runtime changes and `npm run test:e2e` for rendering, HUD or input changes. Run `npm test` when gameplay or course behavior changes. Review an in-game frame as well, since automated tests exercise behavior and can miss art problems.

The [effects, lettering and font workflow](effects/README.md) covers the sprite atlas, textured signs and the HUD pixel font.
