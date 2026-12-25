# Effects, lettering and fonts

Everything here is built by scripts, so the game assets can be rebuilt from the repository. The approved ComfyUI concepts are in [city/concepts](../city/concepts) (`fx-*` and `lettering-*`).

| Script | Output |
| --- | --- |
| [build_effects.py](build_effects.py) | The atlas base [sources/base/effects.png](../ps1-look/sources/base/effects.png) (8 x 6 cells of 32 px; the game's atlas adds a seventh row), the gantry signs and [sign-arrow.png](sign-arrow.png), plus [preview.png](preview.png). Copy the signs to `src/assets/`. |
| [ps1-look/build.py](../ps1-look/build.py) | `src/assets/effects.png`: the base with the flame (cells 0-5), smoke (8-13), dust (14-16), impact stars (17-19), pizza slice (21), glint (23) and tip coin (29-31) filled in, plus the blue Super Turbo flame (48-53), from the stored pictures in [sources/](../ps1-look/sources). |
| [build_font.py](build_font.py) | `src/assets/fonts/pizza-pixel-{15,20,25}.woff2` from the [Jersey](fonts/OFL.txt) fonts, with the arrow and diamond glyphs the HUD needs added. |

```sh
python art/effects/build_effects.py
python art/ps1-look/build.py effects
```

Cell numbers are fixed (`FX` in [effects.ts](../../src/effects.ts)). Smoke and dust fake transparency with a 4 x 4 dither in the sprite's alpha.

[motion-preview.html](motion-preview.html) plays effects from `src/assets/effects.png` without the game.

## How it fits the game

- [effects.ts](../../src/effects.ts) draws every sprite with one billboarded mesh. Frame indices are in its `FX` table. The tips coin (`FX.coin`, 3 frames) is drawn by [tips-view.ts](../../src/tips-view.ts) on a 2D canvas over the HUD and also serves as the plate icon in CSS.
- [signs.ts](../../src/signs.ts) hangs the textured gantry signs. The delivery arrow is one sprite, mirrored by the bay side.
- Text uses one pixel scale. `--p` in [style.css](../../src/style.css) is one pixel of the 3D view (480 px wide, or 360 in portrait), `--ps` is half that for small text and `--pb` is 1.5x for the largest lettering. Jersey N has capitals N pixel rows tall, so larger text gets finer detail rather than bigger pixels.
- Elements with the `shade` class get the sign-style outline and extrusion. [main.ts](../../src/main.ts) keeps their `data-text` copy in sync.
