# Review A: the street before and after

Before is v0.44.0 plus the removed train landing marker. After is slices S1 to S4. Every pair uses the same seed, tick and camera.

- [street.jpg](street.jpg): the four districts by day
- [conditions.jpg](conditions.jpg): night, rain, snow, Retro mode and the delivery
- [walls-signs-pizza-effects.jpg](walls-signs-pizza-effects.jpg): close-ups
- [barricade-piers-ground.jpg](barricade-piers-ground.jpg): close-ups
- [street-before-after.mp4](street-before-after.mp4): normal speed, side by side. Downtown (seed 290420901), then Port Electric (seed 578468705)

## Cost

Measured by [perf.mjs](../perf.mjs) at 1280 × 720 with the 60 Hz cap off: three rounds of 200 frames per view, builds alternating, on Intel UHD graphics.

| 500 m into | Draw calls | Median frame, ms |
| --- | --- | --- |
| Downtown | 87.0 → 88.0 (+1.1%) | 4.6 → 4.9 |
| Port Electric | 73.0 → 76.0 (+4.1%) | 4.5 → 4.6 |
| Night Market | 104.7 → 107.6 (+2.8%) | 5.3 → 5.6 |
| Beach Boulevard | 102.0 → 105.0 (+2.9%) | 5.2 → 4.9 |

At 60 frames per second a frame has 16.7 ms. `dist` grew from 8,159,727 to 8,208,840 bytes (+49 KB).

## Checks

- Unit tests: 630 of 631 pass, none fail. The other is an older to-do.
- Browser tests: 121 passed, 5 skipped, 1 timed out. The timed-out Firefox audio test then passed twice on its own.
- `driving gains send coins to the plate` fails now and then, on the old code too (2 of 4 runs before, 1 of 4 after).
- 21,888 building positions are the same before and after. Saved test hashes, simulation and course code are unchanged.
- Two texture builds give identical files.

## Not checked

- Frame time on a phone or on the RTX card
- Every garage jacket and paint in the game. The stock jacket was viewed and the garage tests pass
