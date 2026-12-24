# Review B: vehicles and port before and after

Before is the Review A build with v0.45.0 merged in. After adds slices S5 and S6. Every pair uses the same seed, tick and camera.

- [vehicles.jpg](vehicles.jpg): van, taxi, utility cart and food cart up close
- [vehicles-on-the-road.jpg](vehicles-on-the-road.jpg): oncoming truck, tour bus and hatchbacks
- [port.jpg](port.jpg): containers, roller doors, cargo gate and the Helicopter Disaster container
- [vehicles-port-before-after.mp4](vehicles-port-before-after.mp4): normal speed, side by side. Port Electric with Street Collapse and the city bus (seed 561742255), then Downtown with the truck (seed 290420901)

## Cost

Measured by [perf.mjs](../perf.mjs) at 1280 × 720 with the 60 Hz cap off: five rounds of 200 frames per view, builds alternating, on Intel UHD graphics. S0 is the start of the art pass.

| 500 m into | Draw calls: S0, before, after | Median frame, ms: S0, before, after |
| --- | --- | --- |
| Downtown | 87.0, 88.0, 88.0 | 4.6, 4.7, 4.6 |
| Port Electric | 73.0, 75.9, 73.9 | 4.5, 4.3, 4.4 |
| Night Market | 104.7, 107.7, 107.7 | 5.3, 5.4, 5.3 |
| Beach Boulevard | 102.0, 105.0, 105.0 | 5.2, 4.7, 4.7 |

Two rounds of the new build ran at about 13 ms: one in Port Electric (in an earlier three-round run) and one Downtown. The other rounds of the same views were normal. The cause is not known.

`dist` is 8,385,085 bytes: 139,520 more than before S5, and 225,358 more than S0.

## Checks

- Unit tests: 643 of 644 pass, none fail. The other is an older to-do.
- Browser tests: 122 passed, 5 skipped, none failed.
- Vehicle sizes, pivots and node names are unchanged, and triangle budgets are kept. Simulation, course code and saved test hashes are unchanged.

## Not checked

- Frame time on a phone or on the RTX card
- The coral and teal vans up close in the game. They share the cream van's painting

## Found, fixed after this review

The tour bus's blinking lamps sat under the middle of the bus, so nobody saw them. `tour_bus_indicators` in [build_vehicles.py](../../vehicles/build_vehicles.py) measured them from the lamp node instead of the ground. This was so before the art pass.
