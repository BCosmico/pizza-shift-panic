# Courier ticket rewards

Concepts for the five rank rewards, made with the saved [ComfyUI graph](../comfyui.md). Each `sheet-*.png` shows options A, B and C with a small copy near gameplay size.

| Rank | Item | Owner's choice (2026-12-23) |
| --- | --- | --- |
| 1 | Flame jacket print | C, flaming pizza |
| 2 | Lightning bolt jacket print | A, dark bolt on a yellow disc |
| 3 | Helmet | C, purple with orange flames |
| 4 | Crown jacket print | A, large gold crown |
| 5 | Scooter paint | A, white and turquoise |

The concepts are references only. The final prints and helmet are original pixel art. [jackets.py](../ps1-look/jackets.py) paints the prints and writes [jacket-prints.ts](../../src/jacket-prints.ts), and [courier-atlas.ts](../../src/courier-atlas.ts) draws the helmet. Names and colors live in [unlocks.ts](../../src/unlocks.ts).

`python generate.py [server] [name ...]` makes any missing concept, with its prompt and seed in the script. `python make_sheets.py` rebuilds the sheets.

Normal-speed clips are in `footage/`, recorded with [record.mjs](record.mjs) on a recorded truck route with a seeded profile. `rank-up.mp4` cuts from the delivery to the results. `full.mp4` wears the crown, Hot Streak and Riviera together.
