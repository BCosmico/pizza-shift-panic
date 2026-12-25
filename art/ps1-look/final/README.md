# Final check of the PS1 art pass

Before is v0.44.0, the game before this work. After is the finished art, just before the v0.46.0 release removed the floating SLICE RAMP sign and fixed the menu bug below. Every pair uses the same seed, moment and camera.

## Clips

Normal speed, no sound. Sharp on the left, Retro on the right.

- [districts.mp4](districts.mp4): Downtown, Port Electric, Night Market, Beach Boulevard. Port Electric and Night Market include a Flash Flood
- [events-1.mp4](events-1.mp4): truck, Street Collapse, Flash Flood, Helicopter Disaster
- [events-2.mp4](events-2.mp4): Bridge Opening, Wrecking Ball, Runaway Train, Cloud Hop

## Every event in every condition

Eight events in five conditions, at the point where the rider has to read the event. Before is on the left of each pair. The districts are spread evenly over the 40 rides.

- [dusk.jpg](dusk.jpg), [dawn.jpg](dawn.jpg), [rain.jpg](rain.jpg)
- [night.jpg](night.jpg), in Retro
- [snow-portrait.jpg](snow-portrait.jpg), on a phone-shaped screen
- [barriers-rain.jpg](barriers-rain.jpg): the approach to a bridge pier or barricade in rain. The striped piers show from farther away than the old dark ones

Each ride also passed a van. To take them again: `node art/ps1-look/capture.mjs dist OUT --only "all-*"`.

**Fixed because of this check:** the cloud over the Cloud Hop ramp had turned gray from below, and the Street Collapse dust hid the orange cracks. The cloud is bright again and the dust is thinner.

## Independent review

A separate, read-only reviewer (Claude Sonnet 5.6) checked S5 to S12 and found no change to simulation, collisions, layout or saved data. It found two visual defects, both fixed:

- The landing clouds looked about 25 cm wider on each side than the area that counts as a landing. Their flat top now ends where a landing starts to miss, and the puffs beside it sit lower.
- In rain, the loose edge of a sand patch stayed brighter than the patch.

It also found outdated lines in three docs and a capture view with the wrong district, now corrected. One suggestion was left alone: the shore foam does not dim at night, as before this work.

## Cost

Measured by [perf.mjs](../perf.mjs) at 1280 × 720 with the 60 Hz cap off, on Intel UHD graphics: three rounds on the streets, two in the events.

| View | Draw calls, before → after | Median frame, ms |
| --- | --- | --- |
| Downtown | 87.0 → 88.0 | 4.7 → 4.6 |
| Port Electric | 73.0 → 74.0 | 4.5 → 4.8 |
| Night Market | 104.7 → 106.7 | 5.4 → 5.6 |
| Beach Boulevard | 102.0 → 105.0 | 5.2 → 4.9 |
| Cloud Hop | 91.1 → 88.1 | 5.1 → 5.2 |
| Flash Flood | 106.0 → 106.0 | 5.4 → 5.5 |
| Bridge Opening | 135.9 → 140.0 | 5.0 → 5.1 |
| Runaway Train | 141.0 → 142.0 | 5.1 → 5.3 |

Draw calls rise by 3% at most. Repeat runs of one build differ by up to 0.4 ms, so the frame times show no clear change.

`dist` is 8,338,454 bytes, 178,727 more than before.

## Checks

- Unit tests: 643 of 644 pass, none fail. The other is an older to-do.
- Browser tests: 121 passed, 5 skipped, 1 failed. The failure is the menu bug below, because the run fell in that hour. The same test passes with the clock set to noon.
- v0.46.0 itself: the same unit result. 122 passed, 5 skipped, 1 failed on the old "min" wording in the test. With the wording updated, all 14 title screen tests pass.
- Simulation, course code, tests and saved test hashes have no changes from this work.

**Menu bug found, not from this work:** in the last hour before midnight UTC, the daily card says "New in 38 min" instead of "New in 1h". On a 640 × 320 window the text wraps and pushes the Garage button 7 px off the bottom.

## Not checked

- Look and smoothness on a real phone or on the RTX card
- Portrait in conditions other than day and snow, and Retro in conditions other than day and night

## Follow-up in v0.46.1

[Slice counter and slice ramp](whole-pizza.png) and [earned jackets](jackets.png), v0.46.0 against v0.46.1, and a [normal-speed clip](slices.mp4) of both pizza ramps and a full set (seed 290420901, delivery 1).
