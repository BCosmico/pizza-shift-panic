# Title logo concepts

Title logo concepts for Turbo Slice, the game's name since v0.36.0 (formerly Pizza Panic Shift). Only the chosen logo ships.

`turbo-*.png` are the second round, under the new name (same three directions, same sizes and graphs). The table below is the first round.

Name check on 2026-12-22 for "Turbo Slice": no game of that name in Steam or Apple store search, the first itch.io results page, the Google Play search page or web search. TMview, "contains" search for `turbo slice` and `turboslice`: one result, TURBOSLICER (USPTO 77891197, class 8, Ideavillage Products, status Ended). This is not legal clearance.

| File | Direction | Period reference |
| --- | --- | --- |
| `a-oval-badge.png` | Italic gradient and chrome lettering over a checkered oval | Moto Racer, Moto Racer 2 |
| `b-flame-wheel.png` | Pizza wheel trailing a flame on taxi yellow | Crazy Taxi |
| `c-wheelie.png` | Courier wheelie over extruded 3D letters and a checkered ribbon | Crash Team Racing, Paperboy |

Each PNG has its ComfyUI graph beside it (Z-Image-Turbo, 1024x768, 8 steps; prompt in node 4, seed in node 8). See [the ComfyUI guide](../comfyui.md).

Before shipping a choice: redraw the lettering cleanly, cut a transparent background and check it at the title screen size.

## Vector versions

`vector-a-oval.svg`, `vector-b-flame.svg` (transparent) and `vector-b-flame-yellow.svg` redraw Turbo Slice A and B without image generation. The letters are original paths, so no font licence applies. Edit `draw_logos.py` and run `python draw_logos.py` to rebuild them.

## Chosen logo

`turbo-slice-logo.png` is direction A (ComfyUI), 1863x1062 with a transparent background. `turbo-slice-logo.api.json` regenerates the seed 11 image, upscales it to 2048x1536 with a 0.3 denoise second pass and saves it on white. Then run `python cutout.py <that.png> turbo-slice-logo.png`. The game ships a 1000px WebP copy, `src/assets/ui/turbo-slice-logo.webp`. The `mock-menu-*.png` files are the approved menu mock.
