# Review D: smaller touches before and after

Before is the Review C build for the clouds. For everything else it is that build with the new clouds. After adds S10 and S11. Every pair uses the same seed, tick and camera.

- [clouds.jpg](clouds.jpg): the new cloud model the owner asked for at Review C
- [ramps-props.jpg](ramps-props.jpg): arrows, ramp sides, barrels and crates
- [beach.jpg](beach.jpg): sand on the road, the beach and the shoreline
- [coins.jpg](coins.jpg): tip coins
- [conditions.jpg](conditions.jpg): the beach at dusk, at night, in rain and in snow, after only
- [touches-before-after.mp4](touches-before-after.mp4): street, slice ramp, beach and clouds, normal speed, side by side. Recorded just before the last barrel change, which made the shading smoother

## Cost

Measured by [perf.mjs](../perf.mjs) at 1280 × 720 with the 60 Hz cap off, on Intel UHD graphics, against the Review C build: three rounds on the streets, two in the events.

| View | Draw calls, before → after | Median frame, ms |
| --- | --- | --- |
| Downtown | 88.0 → 88.0 | 4.8 → 4.9 |
| Port Electric | 74.0 → 74.0 | 4.5 → 4.6 |
| Night Market | 106.7 → 106.7 | 5.4 → 5.4 |
| Beach Boulevard | 105.0 → 105.0 | 5.2 → 5.0 |
| Cloud Hop | 88.2 → 88.0 | 5.0 → 5.1 |
| Flash Flood | 106.0 → 106.0 | 5.4 → 5.5 |
| Bridge Opening | 138.7 → 139.9 | 4.8 → 4.8 |
| Runaway Train | 141.0 → 142.0 | 6.0 → 5.2 |

The slow frames seen once in Night Market at Review C did not come back.

`dist` is 8,338,346 bytes: 33,455 fewer than at Review C, and 178,619 more than S0.

## Checks

- Unit tests: 643 of 644 pass, none fail. The other is an older to-do.
- Browser tests: 122 passed, 5 skipped, none failed. The sand color and barrel shading changed after that run. The main browser file then passed again on Chromium (9 of 9).
- Simulation, course code and saved test hashes are unchanged.

## Not checked

- Frame time on a phone or on the RTX card
- The new touches in portrait
- The star that pops when a slice is collected, and the crash star, up close in the game
