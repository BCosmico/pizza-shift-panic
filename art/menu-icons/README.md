# Menu icons

The glossy icons on the title menu, the daily ticket and the results: scooter, trophy, helmet, gear, medals, stamp and speaker. They replaced the pixel icons of v0.44.0, which looked 8-bit instead of 90s PS1.

`python art/menu-icons/build.py` (needs Pillow) cuts each picture in `sources/` off its black background, shrinks it to at most 64 px, limits it to 32 colours at 15-bit depth and writes `src/assets/ui/menu-*.png`. Bronze and silver are recoloured from the gold medal. The speaker is drawn in code. `src/style.css` places the medals and stamps, and `src/menu-icons.ts` the rest.

## Sources

ComfyUI with `flux-2-klein-4b-fp8`, `qwen_3_4b` and `flux2-vae`, all Apache-2.0. Text prompts only, no reference images. 512 × 512, 4 steps, euler, CFG 1.

Every prompt starts with:

> Pre-rendered 1990s 3D computer graphics game item icon, glossy smooth shaded, bright saturated colours, strong highlight from the top left, soft dark shading at the lower right, chunky simple toy-like shape, clean and new.

and ends with:

> Centered, whole object visible with margin, isolated on plain pure black background, no text, no letters, no floor, no shadow.

| Source | Seed | Subject |
| --- | --- | --- |
| `scooter.png` | 7001 | One classic red delivery scooter seen exactly from the side facing right, cream pizza box on the rear rack, chunky dark wheels with silver hubs. |
| `trophy.png` | 7012 | One shiny gold trophy cup with two round handles on a short dark red base, seen straight from the front. |
| `helmet.png` | 7022 | One glossy teal open-face scooter helmet with a cream lightning bolt on the side, seen from the side facing right. |
| `medal.png` | 7032 | One thick round shiny gold medal with a plain raised rim and a raised pizza slice emblem, hanging from a short red and white striped V-shaped ribbon, seen straight from the front. |
| `gear.png` | 7042 | One thick bevelled cream-white cog wheel with eight chunky teeth and a round hole in the middle, seen straight from the front. |
| `stamp.png` | 7061 | One round glossy red wax seal with a plain raised rim and a raised pizza slice emblem in the middle, seen straight from the front. |

## Rules

- Unearned medals and empty stamps must not differ by colour alone: earned ones also get a check mark or the word "Earned".
- `src/results.ts` runs in Node tests, so it must not import PNG files. Medals and stamps are CSS backgrounds for that reason.
