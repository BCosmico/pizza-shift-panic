# Review C: the events before and after

Before is the Review B build with the tour bus lamps fixed. After adds slices S7 to S9. Every pair uses the same seed, tick and camera.

- [clouds-flood.jpg](clouds-flood.jpg): Cloud Hop (seed 86025130) and Flash Flood (seed 553212399)
- [bridge-train.jpg](bridge-train.jpg): Bridge Opening (seed 612593731) and Runaway Train (seed 705019760)
- [conditions.jpg](conditions.jpg): night, rain and Retro mode, after only
- [flood-color.jpg](flood-color.jpg): the flood in teal (in the game) and in brown
- [events-before-after.mp4](events-before-after.mp4): all four cleared, normal speed, side by side
- [events-missed.mp4](events-missed.mp4): all four missed or hit, normal speed, after only

## Cost

Measured by [perf.mjs](../perf.mjs) at 1280 × 720 with the 60 Hz cap off, on Intel UHD graphics: three rounds inside the events, two on the streets.

| View | Draw calls, before → after | Median frame, ms |
| --- | --- | --- |
| Cloud Hop | 92.2 → 87.9 | 5.1 → 4.9 |
| Flash Flood | 107.0 → 106.0 | 5.4 → 5.6 |
| Bridge Opening | 143.0 → 139.0 | 5.1 → 5.1 |
| Runaway Train | 141.0 → 141.0 | 5.4 → 5.4 |
| Downtown | 88.0 → 88.0 | 4.6 → 4.6 |
| Port Electric | 74.0 → 73.9 | 4.4 → 4.3 |
| Night Market | 107.8 → 106.8 | 5.3 → 5.6 |
| Beach Boulevard | 105.0 → 105.0 | 4.7 → 4.7 |

One of the two Night Market rounds had slow frames after the change (95th percentile 20.7 ms). No event art is on screen there. The cause is not known.

`dist` is 8,371,801 bytes: 13,284 fewer than at Review B, and 212,074 more than S0.

## Checks

- Unit tests: 643 of 644 pass, none fail. The other is an older to-do.
- Browser tests: 121 passed, 5 skipped, 1 failed. The failed test (`ads.spec.ts:67`) looked for the opening countdown after it had ended. It then passed 6 times out of 6.
- Simulation, course code and saved test hashes are unchanged. The boxcars have 624 fewer triangles each, because their ribs are painted.

## Not checked

- Frame time on a phone or on the RTX card
- The events in snow, and in portrait
