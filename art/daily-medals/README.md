# Daily medals

Concepts for the Daily run rewards, made with the saved [ComfyUI graph](../comfyui.md). Each `sheet-*.png` shows options A, B and C with a small copy near in-game size.

| Item | Owner's choice (2026-12-23) |
| --- | --- |
| Stamp card helmet | C, green with melted cheese (Extra Cheese) |
| Medal set | A, round medals on a red and white ribbon |
| Stamp card | A, cream loyalty card with red ink stamps |

The concepts are references only, and the final art is drawn by hand. The generator miscounted the card's slots; the game's card has exactly seven.

`python generate.py [server] [name ...]` makes any missing concept, with its prompt and seed in the script. `python make_sheets.py` rebuilds the sheets.

Normal-speed clips are in `footage/`, recorded with [record.mjs](record.mjs) on a recorded truck route with seeded profiles. The medal and stamp pixel art is in [medal-art.ts](../../src/medal-art.ts) and the helmet in [courier-atlas.ts](../../src/courier-atlas.ts).
