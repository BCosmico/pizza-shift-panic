# Courier ticket rewards

Concepts for the five rank rewards, made with the saved [ComfyUI graph](../comfyui.md). Each `sheet-*.png` shows options A, B and C with a small copy near gameplay size.

| Rank | Item | Owner's choice (2026-12-23) |
| --- | --- | --- |
| 1 | Flame jacket print | C, flaming pizza |
| 2 | Lightning bolt jacket print | A, dark bolt on a yellow disc |
| 3 | Helmet | C, purple with orange flames |
| 4 | Crown jacket print | A, large gold crown |
| 5 | Scooter paint | A, white and turquoise |

The concepts are references only. The final prints and helmet are pixel art written by hand in [courier-atlas.ts](../../src/courier-atlas.ts), and names and colors live in [unlocks.ts](../../src/unlocks.ts).

`python generate.py [server] [name ...]` makes any missing concept, with its prompt and seed in the script. `python make_sheets.py` rebuilds the sheets.
