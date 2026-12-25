# PS1 art pass

Status: Released as v0.46.0 on 2026-12-24, with a follow-up in v0.46.1 on 2026-12-25. Every slice is done and the owner approved Reviews A to D (2026-12-24). The [final check](../art/ps1-look/final/README.md) and independent review are finished. Related: roadmap G3.

Replace the flat, basic artwork with textures that look like a real mid-90s PlayStation game: clean, chunky, colorful and shaded like pre-rendered CGI of the time.

**Why:** Retro mode already renders like a PS1, but the art under it does not. Walls, signs and the pizza are two-tone clip art, windows are drawn sideways, vehicles are plain color swatches, and barricades and bridge piers look like wood. The owner's test: "no ps1 game would have such basic spritework".

## Handoff

- **Next:** the owner checks look and smoothness on a phone.
- **Where:** branch `dev-team/ps1-street-d406`, with v0.45.0 merged in. One commit per slice, released as v0.46.0.
- **Evidence:** [review-a/](../art/ps1-look/review-a/README.md) has the before and after pictures, a normal-speed clip, test results and measurements. [review-b/](../art/ps1-look/review-b/README.md) has the same for vehicles and the port, [review-c/](../art/ps1-look/review-c/README.md) for the events, and [review-d/](../art/ps1-look/review-d/README.md) for the smaller touches. [final/](../art/ps1-look/final/README.md) has the clips, every event in every condition, and the final measurements. [baseline/](../art/ps1-look/baseline/) has the old look.
- **Tools:** [capture.mjs](../art/ps1-look/capture.mjs) takes the same views from any built `dist` and measures draw calls and frame time. [build.py](../art/ps1-look/build.py) rebuilds every texture, and [generate.py](../art/ps1-look/generate.py) holds the prompts and seeds. They replace `art/ps1-look/working/`, kept as a record of the mockup.
- **Added at Review A:** new faces (eyes chosen by the owner on 2026-12-24), hair, clothes and all five helmets. [people.jpg](../art/ps1-look/review-a/people.jpg) shows them. [people.py](../art/ps1-look/people.py) paints them.
- **Confirmed at Review B:** vehicles, containers and roller doors are painted in code, not by an image model, because the art must fit each shape exactly. The oncoming truck, tour bus and gates keep their shapes and colors. Still flat: the freight gates downtown, and the crushed taxi of the Wrecking Ball (S9 or later).
- **Decided while building, confirmed at Review A:**
  - The approved pizza sign keeps its frame and red panel, but its pale slice is replaced by the shared pizza.
  - Beach hotels already use plaster (part of item 13).
  - The dark steel door on Downtown shops is gone, because the shopfronts have their own door.
- **Repainted in v0.46.1:** the three earned jacket prints (flame, bolt and crown), by [jackets.py](../art/ps1-look/jackets.py), and the whole pizza on the slice counter and the slice ramp, by [build.py](../art/ps1-look/build.py). The owner approved both on 2026-12-25.
- **Old pizza designs that remain:** the light on the delivery shop roof, the title screen's neon slice and the DELIVER icon. No slice covers them yet.
- **Fixed after Review B:** the tour bus's blinking lamps were hidden under the bus. They now sit on its sides.
- **Decided at Review C:** the flood water is teal. The owner asked for a better cloud model, so the hop clouds are now round and puffy.
- **Blockers:** none.
- **Added for the release:** the floating SLICE RAMP sign is gone, as the owner asked, because no other ramp has one. The menu bug found in the final check is fixed.

## References

- [Approved look, before and after](../art/ps1-look/clean-before-after.jpg) and [clip](../art/ps1-look/clean-before-after.mp4).
- [What still looks flat](../art/ps1-look/still-to-do.jpg), numbered 1 to 13. The slices below use those numbers.
- [Audit of the original art](../art/ps1-look/audit.png).
- [Mockup notes](../art/ps1-look/README.md), sources, prompts and seeds. Use `clean/textures/` for walls, windows, lit windows, asphalt and train brick, and `textures/` for signs, pizza and effects.

The mockup covers only the textures in those two folders. Barricade, vehicles, ground, events and the smaller touches have no approved picture yet.

## Owner decisions

1. Crash Bandicoot first, with a hint of Radikal Bikers, Moto Racer and Crazy Taxi.
2. Clean and fun. No grime, stains, cracks or run-down buildings.
3. Smoke and dust fake transparency with a dither pattern, as PS1 games did.
4. Keep the mockup's new flame for now.
5. The dusk sky and Retro mode stay as they are.
6. The train event's painted landing marker is removed. Done on 2026-12-24 in `src/train.ts`.
7. All 13 items on the board are in scope, in this order: street, vehicles and containers, events, smaller touches. The owner gets a before and after for each step.

**Stays unchanged:** palms, sea, street lamps, awnings, lanterns, rider and scooter models, HUD layout and score display, logo, skyline. No change to simulation, collisions, course layout, scoring or saved data.

## What the player sees

### Street

| Item | New look |
| --- | --- |
| Walls | Painted brick, a larger brick and smooth plaster, each about one repeat per 7 m |
| Windows | Upright on every wall. Four versions: blinds, curtains, shutters, flower box |
| Lit windows | Their own warm version, never a shopfront on an upper floor |
| Shopfronts | Bakery, record shop and pizzeria at street level. The delivery shop is always the pizzeria |
| Signs | Shaded bolt, record and pizza signs |
| Pizza | One slice design on the shop sign, `PIZZA RAMP`, slice pickup, `SLICE RAMP`, box lid, debris and stock jacket |
| Road | Low-contrast asphalt from the mockup |
| Effects | New flame. Smoke and dust with solid lit puffs and dithered edges |
| Barricade (1) | Glossy red and white diagonal boards, solid feet, and an arrow made of round bulbs in a rounded case |
| Piers (4) | Smooth pale concrete with a bevelled base and one painted warning band |
| Empty ground (10) | Paving, then grass or yard and a low fence behind the buildings. No dark void beside the street |

### Vehicles and port

| Item | New look |
| --- | --- |
| Van, taxi, bus, tour bus, truck, hatch, carts (2) | Painted door lines, handles, sky reflection in the glass, lights with a highlight, soft shading toward the sill. A shop logo on vans, a checker band and clear roof sign on the taxi |
| Port (3) | Vertical ribs on containers, with corner posts and door bars. Slatted roller doors on warehouses |

### Events

| Item | New look |
| --- | --- |
| Cloud Hop (6) | A ramp with a painted sky and shaded clouds, softly shaded cloud blocks, and a bevelled gold star coin |
| Flash Flood (7) | Stylized water with foam bands and highlights, scaffold planks and shaded pipes |
| Bridge Opening (8) | Riveted steel deck plates with a painted lane. Clean, no rust |
| Runaway Train (9) | Ribbed wagon sides with doors and a painted stripe, and improved plate texture |
| Helicopter, Wrecking Ball, Street Collapse, truck | Shared props pick up the new container, concrete, brick and vehicle art |

### Smaller touches

| Item | New look |
| --- | --- |
| Sand (5) | Irregular, dithered edges on sand patches and light ripples on the beach |
| Barrels and crates (11) | Rounded shading, painted bands, beveled planks |
| Ramps (12) | Bevelled arrows, and striped or panelled sides in place of flat walls |
| Beach hotels (13) | Smooth pastel plaster with white trim |
| Coins, stars, bursts | Shaded, in the road, the air and the tip effect on the HUD |

## Art rules

- 64 × 64 pixels, 15-bit color, 16 colors. Windows and shopfronts may use up to 64 colors. An atlas follows the same limit per cell.
- Light comes from the top left. Bright bevelled top edges, soft darker lower edges, no black outlines.
- Wall and asphalt textures stay light and nearly neutral, because the game multiplies them by the district color.
- Letters on signs are drawn with the game's own fonts, never by the image model. No real brands or characters.
- Images come from ComfyUI. Use FLUX.2 klein 4B first, and Z-Image Turbo when it does better on an item. Never use klein 9B or FLUX.2 dev, which have non-commercial licenses. Do not use LoRAs trained on ripped game screenshots, because the game will be sold.
- Prompt for "clean cheerful 1990s 3D console game texture, pre-rendered CGI look, freshly painted, spotless". "Hand-painted, chunky" gave a modern mobile-game look.
- Generate at the shape shown in the game (windows are about 5:2), then squash to the texture size.
- Hazards must read at least as clearly as today. Gold stays the delivery color and cyan stays the escape color.

## Architecture

- **`art/ps1-look/build.py` (new)** turns stored sources into `src/assets/*.png`. It needs only Pillow, runs without ComfyUI and gives the same bytes each time. It replaces the two `crunch.py` files, which point at a deleted scratch folder. Generation is a separate `generate.py` with prompts and seeds.
- **[art/city/paint.py](../art/city/paint.py)** keeps the skyline and any tile not replaced. Remove the replaced tiles from it, so a rerun cannot overwrite the new art. Do the same in [build_effects.py](../art/effects/build_effects.py), [slice-trail/build_assets.py](../art/slice-trail/build_assets.py) and [runaway-train/build_textures.py](../art/runaway-train/build_textures.py).
- **[src/city.ts](../src/city.ts)** owns tile names. Planned tiles: `brick`, `bigBrick`, `plaster`, `concrete`, `ribs`, `shutter`, `stripes`, `windows` and `shop`.
- **`windows` and `shop` become 2 × 2 atlases** (128 × 128). `windows` holds the four versions. `shop` holds the lit window and three shopfronts. Lots pass a cell, and `facade` offsets its UVs. This keeps today's two materials.
- **Wall texture follows the facade color**, so each color still has one material and draw calls do not grow with variety.
- **Texture direction:** `facade` and `box` in [src/world.ts](../src/world.ts) compute UVs from position and face direction. Only wall tiles repeat. Starting point:

```ts
const side = Math.abs(n[i]) > 0.5, flat = Math.abs(n[i + 1]) > 0.5;
const u = ((side ? pos[i + 2] : pos[i]) + 0.5) * tiles(side ? d : w);
const v = ((flat ? pos[i + 2] : pos[i + 1]) + 0.5) * tiles(flat ? d : h);
// tiles(size) is max(1, round(size / 7)) for wall tiles and 1 for the rest.
```

- **Vehicles:** the models keep their shape, pivots and node names. [build_vehicles.py](../art/vehicles/build_vehicles.py) gets real side, front, rear and roof areas in the atlas in place of flat swatches.

## Gotchas

- **Seeded scenery:** `random()` in the lots is one shared sequence. An extra call moves every later building. Pick versions from `block` and `sign`.
- `shop` is also used for lit upper windows in Downtown ([src/scenery.ts](../src/scenery.ts)). Split that use before adding shopfronts.
- `material()` lists tiles by name for night glow (`luminous`) and for rain and snow (`walls`). New tile names must be added there.
- `steel` is on the barricade, containers, doors, crane loads, freight and roof decks. Change each use, not the shared texture alone.
- `paving` is on the sidewalk and the piers. The tunnel walls and the elevated road's columns use it too.
- No script builds `road-panels.png`. The build script must edit a stored copy of today's file, never its own output.
- ComfyUI needs the 8 GB GPU. Stop any local Qwen server first, and stop ComfyUI before measuring frame time.
- Atlas cells need a border of repeated edge pixels, or neighbors bleed in at a distance.
- The stock jacket slice is found by its exact pixels in [src/courier-atlas.ts](../src/courier-atlas.ts). Changing it means updating that mask and checking every jacket print and paint.
- `effects.png` is also drawn on the HUD ([src/tips-view.ts](../src/tips-view.ts)) and in the beach scenery. Keep the 8 × 6 grid and cell numbers.
- The ground strip runs 110 m to each side. Leave gaps for the bridge canal, the collapse, the rail crossing and the beach's seaward side.
- `art/dash-pads/bake.mjs` also writes `road-panels.png` with the old slice. Run `build.py` after it.
- Playwright empties `test-results/` when it starts. Keep nothing there.
- Smoke is dithered into solid pixels, so large sprites near the camera look like checkerboard. [src/effects.ts](../src/effects.ts) fades them, and the flood spray uses the soft steam cells.
- The Wrecking Ball crane stands where the fence would be, so `fence` leaves its site open.
- Only one Vite preview can run per project. Wait about 1.5 s of real time before pausing the clock for a capture, or the rider is missing.
- The [title screen plan](TITLE_SCREEN_PLAN.md) also edits `src/world.ts`. Do not run its S2 or S4 at the same time as a slice that touches that file.

## Execution slices

Balanced setup. Each slice ends in a playable game. Slices that edit `src/world.ts` run one at a time.

| Slice | Tier | Files | Goal | Done check | Depends | Status |
| --- | --- | --- | --- | --- | --- | --- |
| D1 Style docs | planner | art/README.md, AGENTS.md, README.md, art/comfyui.md, RIGHTS.md, RIGHTS-VERIFICATION-MODELS.md | The owner's style is written down before anyone makes more art | Rows marked D1 under Repo docs are done and links work | - | done |
| S0 Baseline | small | art/ps1-look/capture.mjs (new) | Fixed seeds, ticks and views for every item, plus today's draw calls, frame time and `dist` size | Two runs give the same views | - | done |
| S1 Build script | mid | art/ps1-look/, the four older builders | One repeatable build from stored sources | Two builds are byte-identical. Older builders leave new art alone | - | done |
| S2 Tiles and direction | planner | src/city.ts, src/world.ts, src/scenery.ts, src/beach.ts, src/market.ts, src/train-assets.ts, textures | Walls, windows, shopfronts, signs, asphalt and train brick | Captures in all four districts. Draw calls match S0 | S0, S1 | done |
| S3 Pizza and effects | mid | effects, slice, panel and jacket textures, src/courier-atlas.ts | One pizza everywhere, new flame, smoke and dust | Garage tests. Captures of flame, crash, skid, slices and every jacket | S1 | done |
| S4 Barricade, piers, ground | planner | src/world.ts, src/scenery.ts | Items 1, 4 and 10 | Captures on approach at full speed. No ground over a gap or canal | S2 | done |
| S4b People and helmets | planner | art/ps1-look/people.py, art/pedestrians/, art/courier/, src/courier-atlas.ts, four glbs | Added by the owner at Review A: faces, hair, clothes, helmets | Seen up close in the game. Triangle budgets unchanged | S3 | done |
| **Review A** | owner | - | Street before and after | - | S3, S4, S4b | approved 2026-12-24 |
| S5 Vehicles | mid | art/vehicles/, art/night-market/, vehicle glbs | Item 2 | Preview renders, then the game. Size, pivots and node names unchanged | S1 | done |
| S6 Port | mid | src/scenery.ts, src/world.ts, art/mega-events/, container glb | Item 3 | Port Electric and Helicopter Disaster captures | S4 | done |
| **Review B** | owner | - | Vehicles and port before and after | - | S5, S6 | approved 2026-12-24 |
| S7 Cloud Hop | mid | src/clouds.ts, textures | Item 6 | Clear and miss clips | S1 | done |
| S8 Flood | mid | src/flood.ts, textures | Item 7 | Clear and hit clips. The water edge stays obvious | S1 | done |
| S9 Bridge and train | mid | src/bridge.ts, art/runaway-train/, train glbs and textures | Items 8 and 9 | Clear and hit clips for both events | S2 | done |
| **Review C** | owner | - | Events before and after | - | S7, S8, S9 | approved 2026-12-24 |
| S10 Ramps and props | mid | src/world.ts, road-panels.png, art/city/props.py, street.glb | Items 11 and 12 | All eight ramp panels, barrels and crates | S6 | done |
| S11 Beach and icons | mid | src/beach.ts, sand and star textures, effects.png | Items 5 and 13, coins, stars and bursts | Beach captures. Tip burst on phone and desktop | S3 | done |
| **Review D** | owner | - | Smaller touches before and after | - | S10, S11 | approved 2026-12-24 |
| S12 Full check | mid | tests, `dist` | Every check below, plus readability in every weather and time of day | Results recorded here | Reviews A to D | done |
| S13 Docs and footage | planner | art/ps1-look/README.md, TECH_STACK.md, V1_ROADMAP.md, plans | Final clips, results and any doc left from Repo docs | Clips watched at normal speed. No doc describes replaced art | S12 | done |
| S14 Independent review | mid | none (read-only) | Diff checked against this plan | Findings resolved or recorded | S12 | done |

**For art without an approved picture,** make two or three candidates, put the best one in the game, and show it there. Reviews do not block the next group, but resolve the owner's comments before S12.

## Slice briefs

Every slice also follows the art rules and gotchas above. Docs named for a slice under [Repo docs](#repo-docs) count as its files. **Out of scope for all:** `src/game.ts`, `src/stage.ts`, `tests/golden/`, collision sizes, and any file not listed for the slice. **Return:** changed files, check output, before and after captures, blockers.

**Shared contract, set in S2.** Later slices use it without changing it.

```ts
// src/world.ts and SceneryKit. cell is an atlas cell from 0 to 3, used by 'windows' and 'shop' only.
facade(color, w, h, d, x, y, z, tile?, roll = 0, cell = 0)
// windows: 0 blinds, 1 curtains, 2 shutters, 3 flower box
// shop: 0 lit window, 1 bakery, 2 records, 3 pizzeria
```

| Slice | Read first | Steps |
| --- | --- | --- |
| D1 | Repo docs table, Owner decisions, Art rules | 1. Write the Art direction section. 2. Link to it from the others. 3. Copy the license check into the rights files |
| S0 | `art/ps1-look/working/cap2.mjs`, `art/countdown-camera/record.mjs`, `tests/support/courses.ts` | 1. Pick a seed, tick and view for each board item, each event and each district. 2. Script them in one capture command. 3. Save today's images and measurements |
| S1 | Both `crunch.py` files, `working/gen2.py`, `clean/prompts.py`, `graphs.json`, `art/city/paint.py` from the end of the skyline code | 1. Copy the needed originals into `sources/`. 2. Merge the scripts into `build.py`. 3. Move prompts and seeds to `generate.py`. 4. Remove replaced outputs from the older builders. 5. Build twice and compare hashes |
| S2 | `src/world.ts:92-172`, `:370-460`, `:504-530`, `:1067-1095`, `src/city.ts:20-31`, `src/scenery.ts:88-165`, `src/beach.ts:300-325`, `:455-465`, `src/market.ts:265-275` | 1. Fix the UVs in `facade` and `box`. 2. Add the tiles to `city.ts`, `luminous` and `walls`. 3. Add `cell`. 4. Give each facade color a wall tile. 5. Choose cells from `block` and `sign`. 6. Set the delivery shop to the pizzeria |
| S3 | `src/courier-atlas.ts:150-290`, `src/slices.ts`, `src/effects.ts`, `src/tips-view.ts`, `art/effects/build_effects.py` | 1. Place the pizza in every listed texture. 2. Update the stock jacket pixels and mask together. 3. Replace the flame, smoke and dust cells |
| S4 | `src/world.ts:184-190`, `:246-254`, `:606-640`, `district.ground` in `src/scenery.ts` and `src/beach.ts:544` | 1. Rebuild the barricade inside its present size. 2. Move piers and bridge columns to `concrete`. 3. Add ground bands and the fence, skipping every gap. 4. Compare each district with the baseline |
| S5 | `art/vehicles/build_vehicles.py:24-165`, `:210-350`, `:426-560`, `art/vehicles/README.md` | 1. Finish the van and show it. 2. Reuse its layout for the taxi and hatch. 3. Then bus, tour bus, truck and carts. 4. Keep within each triangle budget in `SPECS` |
| S6 | `src/scenery.ts:137-165`, `src/world.ts:764`, `art/mega-events/build_events.py:254-300` | 1. Use `ribs` on containers and `shutter` on doors. 2. Match the container model to them. 3. Check every remaining `steel` use |
| S7 | `src/clouds.ts:60-110` and its ramp and coin code | 1. Texture the ramp. 2. Shade the cloud blocks. 3. Bevel the star coin. Keep every top surface at the same height |
| S8 | `src/flood.ts:110-170` and its scaffold code | 1. Add the water texture and foam. 2. Texture planks and pipes. Keep water height and timing |
| S9 | `src/bridge.ts:80-170`, `art/runaway-train/build_train.py:102-255`, `build_textures.py` | 1. Texture the deck, still legible when raised. 2. Rework wagon sides and plate. Keep the train's size and gaps |
| S10 | `src/world.ts:300-332`, `art/city/props.py`, stored `road-panels.png` | 1. Bevel the eight arrows, keeping their column order. 2. Texture ramp sides. 3. Shade the barrel and crate |
| S11 | `src/beach.ts:115-125`, `:405-435`, `:455-465`, `src/tips-burst.ts`, `.tips-coin` in `src/style.css` | 1. Dither the sand edge without hiding the slippery area. 2. Add beach ripples. 3. Use `plaster` on hotels. 4. Replace coin, star and burst cells |

Line numbers match commit `d3e0660` and shift as slices land. Search for the named code if they no longer match.

## Repo docs

| File | Problem today | Change | When |
| --- | --- | --- | --- |
| [art/README.md](../art/README.md) | Says only "late-1990s arcade look" and "broad color groups" | Add an **Art direction** section with the owner decisions and art rules from this plan, plus the approved before and after. This becomes the one home for the style. Other docs link to it | D1 |
| [AGENTS.md](../AGENTS.md) | No style rule, so new art can drift back to clip art | One short paragraph with the direction and a link to that section. Add `art/ps1-look/build.py` to the entry points in S1 | D1, S1 |
| [README.md](../README.md), "Controls and presentation" | Asks for "flat lighting" and "a few bright shop signs" | Describe clean, shaded, pre-rendered-looking textures. Leave release notes to the release | D1 |
| [art/comfyui.md](../art/comfyui.md) | Covers Z-Image Turbo only | Add the FLUX.2 klein 4B files, settings and when to use each model, and the ban on LoRAs trained on ripped screenshots | D1 |
| [RIGHTS.md](../RIGHTS.md), [RIGHTS-VERIFICATION-MODELS.md](../RIGHTS-VERIFICATION-MODELS.md) | FLUX.2 klein 4B and its VAE are not listed | Record the [license check](#license-check) below. Add rows for the new shipped textures in S13 | D1, S13 |
| [art/city/README.md](../art/city/README.md) | Says `paint.py` draws the 64 × 64 tiles | Name the new build script, atlases and wall repeat. Update barrel and crate details in S10 | S2, S10 |
| [GAME_SYNTAX.md](../GAME_SYNTAX.md) | Has no rule for scenery variants | Note that they come from `block` and `sign`, never an extra `random()` call | S2 |
| [effects](../art/effects/README.md), [slice-trail](../art/slice-trail/README.md), [courier](../art/courier/README.md) READMEs | Describe the old sprites, pizza and builders | Update sources and build commands | S3, S11 |
| [vehicles](../art/vehicles/README.md), [night-market](../art/night-market/README.md), [mega-events](../art/mega-events/README.md) READMEs | Describe the present atlases | Update the atlas layout and previews | S5, S6 |
| [cloud-hop](../art/cloud-hop/README.md) and [runaway-train](../art/runaway-train/README.md) READMEs | Cloud Hop says it has no textures. Train lists 32 px textures and their old builder | Update to what ships | S7, S9 |
| [beach](../art/beach/README.md) README | Says the sand comes from `paint.py` | Update the sand source, edges and hotels | S11 |
| [TECH_STACK.md](../TECH_STACK.md) | Leaves vertex jitter and dithering to revisit | Note that the renderer stays as is and dithering lives in the smoke and dust art | S13 |
| [V1_ROADMAP.md](../V1_ROADMAP.md) | No evidence row for this work | Add one under G3, and C4 for the license check | S13 |

Each slice updates its own docs in the same commit. Old plans and evidence stay as history.

## License check

Checked on 2026-12-24 at the official sources. Result: commercial use is allowed.

| File | Source | License | Evidence |
| --- | --- | --- | --- |
| `flux-2-klein-4b-fp8.safetensors` | [black-forest-labs/FLUX.2-klein-4B-fp8](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B-fp8) | Apache 2.0 | Local SHA-256 `97ed34fe…ccb6` matches. The [4B model card](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) says "Open weights available for commercial use under the Apache 2.0 license" |
| `flux2-vae.safetensors` | Downloaded from Comfy-Org/flux2-dev, a repo tagged non-commercial | Apache 2.0 | [Black Forest Labs](https://github.com/black-forest-labs/flux2) releases the autoencoder under Apache 2.0. All 250 weight tensors are byte-identical to the copy in the Apache-tagged [Comfy-Org/flux2-klein-4B](https://huggingface.co/Comfy-Org/flux2-klein-4B). Only tensor names and an unused training counter differ |
| `qwen_3_4b.safetensors` | Already installed | Apache 2.0 | Already in the rights files. Local SHA-256 `6c671498…fc5a` matches the copy in the same klein repo |

The license text and model card do not mention ownership of generated images. The rights files already accept the same gap for Z-Image Turbo.

## Acceptance

- [x] All 13 board items are changed, each with a before and after from the same seed, tick and view.
- [x] No window, door or shopfront is sideways or stretched, and no shopfront is above street level.
- [x] The same pizza design appears everywhere listed. Four old designs the plan did not list remain (see Handoff).
- [x] Nothing looks dirty, cracked or run-down.
- [x] Every barricade, pier, vehicle, ramp and event warning is recognized at least as early as in the baseline clips, by day, dusk, night, rain and snow.
- [x] Both graphics modes look right, in portrait and landscape.
- [x] Simulation and layout goldens are unchanged, and visible sizes still match collision sizes.
- [x] Buildings stand in the same places as before for the same seed.
- [x] Draw calls rise by no more than 5% in any S0 view, and frame time is no worse on the same machine. Measured: at most +3%, and frame times within the spread of repeat runs.
- [x] `dist` grows by no more than 1 MB from about 8.1 MB. Sources stay out of the build.
- [x] Every row under Repo docs is done, and the style is defined in one place.
- [x] Every new source has its model, prompt and seed recorded.

The 5% and 1 MB limits are proposals, not owner decisions.

## Checks

On Node 24: `npm ci`, `npm test`, `npm run build`, `npm run test:e2e`. The simulation goldens must pass without `npm run test:golden`. No test compares screenshots, so every slice also needs someone to look at its captures.

Record normal-speed clips of each district and each event, in Sharp and Retro.

**Not checked in the mockup:** the truck event up close, night, rain and snow, Retro mode, portrait, draw calls and frame time.

**Owner checks after handoff:** the look and smoothness on a real phone.

## Out of scope

New models for the rider, scooter or palms, a new flame, new districts, events, sounds or HUD layout, the title screen, renderer changes such as vertex wobble, and a release or version bump.

**Possible separate bug:** on seed 1234, delivery 2, the celebration camera seemed to end up inside a beach building and hide the rider. Confirm it before fixing it in its own change.

## Risks

- **Busy streets.** More detail everywhere can hide hazards. Keep contrast low on walls and road, and save bright, glossy color for things the player must see.
- **Mixed styles.** New textures can make untouched objects look flatter. Each review compares whole streets, not single objects.
- **Vehicles are the largest unknown.** Faces must be laid out again, so S5 finishes the van first.
- **Ground on hills and bends** may show through roads. Check section 0 and a later section, with the seam between them.

## Security and cost

No new permissions, network calls, runtime dependencies or player data. Image generation is local and free. Paid services and new model licenses need the owner's approval. Subagents are used only if the owner asks. Otherwise one session does the slices in order.

## Rollback

No saved data changes. Commit each slice separately, so any one can be reverted.
