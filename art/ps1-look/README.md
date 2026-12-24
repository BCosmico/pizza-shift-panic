# PS1 look: mockup

Mockup art for replacing the flat textures. Not used by the game yet.

- `audit.png`: the weak art. `before-after.jpg` and `before-after.mp4`: the same rides with today's art and with the mockup.
- `sources/`: ComfyUI output. `graphs.json` holds each API graph with its prompt and seed. FLUX.2 klein 4B (Apache 2.0) made everything except the pizza and asphalt, which are Z-Image Turbo.
- `textures/`: the sources reduced to 64 x 64 and 16 colors by `crunch.py`, kept as the record of the crops and settings (its paths point to the original scratch folder).
- Smoke and dust fake transparency with a 4 x 4 ordered dither in the sprite's alpha.
- The mockup also turns window textures upright on street-facing walls, where `facade` in `src/world.ts` draws them sideways, and repeats wall texture about every 7 m.

## Clean version (current direction)

The owner chose clean and fun over grime on 2026-12-24: no stains, cracks or run-down buildings. `clean/` holds the new walls, brick, windows, lit windows and asphalt, with `clean-before-after.jpg` and `.mp4`. Signs, pizza, flame, smoke and dust carry over from the first version. `clean/prompts.py` has the prompts and seeds.

`still-to-do.jpg` shows the objects that still look flat beside the clean version.
