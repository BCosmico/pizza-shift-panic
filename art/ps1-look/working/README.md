# Mockup helpers

Saved from the mockup session so the plan does not depend on a temporary folder. Reference only. S0 and S1 of [the plan](../../../plans/PS1_ART_PLAN.md) replace them, then this folder can go.

- `gen2.py`: the ComfyUI graphs for both models. `../clean/prompts.py` and `../graphs.json` hold the prompts and seeds.
- `cap2.mjs`, `close.mjs`: capture stills and frames at fixed seeds and ticks from a built `dist`. Run from the repository root: `node art/ps1-look/working/cap2.mjs dist OUT 4399 "1234:460,560"`.
- `sheet.py`: joins captures into one sheet.
- `mockup-world.diff`: the only code change in the approved mockup, turning windows upright and repeating walls.
