# Slice Trail art

The owner chose these concepts on 2026-12-23 (see [the plan](../../plans/SLICE_TRAIL_PLAN.md#concept-choices-owner-2026-12-23)). The game draws them with [slices.ts](../../src/slices.ts).

| Item | Concept | In the game |
| --- | --- | --- |
| Ramp deck | deck-a rails | `slice-trail-deck.png`: the concept's checked rails with the whole five-slice pizza, so it can't be mistaken for the pizza ramp; lip drawn in code. The floating sign was removed in v0.46.0 |
| Slice | [sources/pizza.png](../ps1-look/sources/pizza.png) | `slice-trail-slice.png`, stacked in layers for thickness |
| Launch burst | burst-c | Gold ribbon meshes drawn in code, ending on the slices |
| Collect | collect-a | A ring of `slice-trail-star.png` |
| Full set | fullset-a | The full counter over a turning `slice-trail-sunburst.png` |
| HUD counter | counter-b | `slice-trail-counter.png`, cut into five wedges from [sources/whole-pizza.png](../ps1-look/sources/whole-pizza.png) |

Rebuild the textures in `src/assets/` (needs Pillow). The first command draws the deck's rails into [sources/base/](../ps1-look/sources/base). The second draws everything else.

```sh
python art/slice-trail/build_assets.py
python art/ps1-look/build.py slice-trail-deck slice-trail-slice slice-trail-counter slice-trail-sunburst slice-trail-star
```

The sounds are in [the audio bank](../audio/README.md#slice-trail-cues). Concepts come from [make_concepts.py](make_concepts.py); the captures of the greybox are in [footage](footage).
