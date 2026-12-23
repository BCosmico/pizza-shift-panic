# Slice Trail art

The owner chose these concepts on 2026-12-23 (see [the plan](../../plans/SLICE_TRAIL_PLAN.md#concept-choices-owner-2026-12-23)). The game draws them with [slices.ts](../../src/slices.ts).

| Item | Concept | In the game |
| --- | --- | --- |
| Ramp deck | deck-a | `slice-trail-deck.png`, with red and cream checked rails, lip and sign drawn in code |
| Slice | slice-a | `slice-trail-slice.png`, stacked in layers for thickness |
| Launch burst | burst-c | Gold ribbon meshes drawn in code, ending on the slices |
| Collect | collect-a | A ring of `slice-trail-star.png` |
| Full set | fullset-a | `slice-trail-pizza.png` over a turning `slice-trail-sunburst.png` |
| HUD counter | counter-b | `slice-trail-counter.png`, redrawn with exactly five wedges |

Rebuild the textures in `src/assets/` with `python art/slice-trail/build_assets.py` (needs Pillow). The sounds are in [the audio bank](../audio/README.md#slice-trail-cues). Concepts come from [make_concepts.py](make_concepts.py); the captures of the greybox are in [footage](footage).
