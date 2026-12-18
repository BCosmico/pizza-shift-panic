# P7 delivery verification

Recorded from the integration worktree at `aaca58a` with the uncommitted customer, camera and recorder review fixes, before the final phone layout and mesh batching changes. The three pose clips, seed 3 portrait clip, six layout sheets and final performance figures use the optimized production build. Other footage predates the narrow phone text adjustment and static scenery optimization. All clips were decoded again after the refresh. The comparison clips under [baseline](../baseline/) are v0.25.0 (`6eec010`). This evidence covers plan steps 11, 13 and 14.

## Clips

Delivery 1 is section 0. The recorder replays deterministic steering through the normal renderer with the manual clock and Retro graphics. Two 60 Hz simulation steps per screenshot give a normal-speed, 30 fps H.264 recording without audio. Landscape is 1280×720. Portrait is 390×844 with touch emulation. The standard replay follows course targets and lines up from 900 m, following the delivery jump when present. The clips start five seconds before the bay trigger or miss and end two seconds after the section changes or the miss resets. The late-entry clips extend the tail to three seconds after the section changes. All 16 new clips and all eight baseline clips decoded to the end at the expected resolution and frame rate.

| Seed | Delivery | Course event / finish | Customer / rider pose | Inputs and clips |
| --- | ---: | --- | --- | --- |
| 87 | 1 | Truck / `bay-jump` | Commuter / fist pump | Autopilot. [Landscape](pose-fist-pump-seed87-d1-landscape.mp4) |
| 6 | 1 | Street Collapse / `bay-jump` | Record-shop regular / arms up | Autopilot. [Landscape](pose-arms-up-seed6-d1-landscape.mp4) |
| 10 | 1 | Truck / `street-bay` | Market shopper / box flourish | Autopilot. [Landscape](pose-box-flourish-seed10-d1-landscape.mp4) |
| 1 | 1 | Helicopter Disaster / `street-bay` | Market shopper / arms up | Autopilot. [Landscape](seed-1-d1-landscape.mp4), [portrait](seed-1-d1-portrait.mp4) |
| 3 | 1 | Truck / `street-bay` | Record-shop regular / fist pump | Autopilot. [Landscape](seed-3-d1-landscape.mp4), [portrait](seed-3-d1-portrait.mp4), [reduced motion](reduced-motion-seed3-d1-landscape.mp4) |
| 4 | 1 | Street Collapse / `street-bay` | Market shopper / arms up | Autopilot. [Landscape](seed-4-d1-landscape.mp4), [portrait](seed-4-d1-portrait.mp4) |
| 61 | 1 | Helicopter Disaster / `street-bay` | Market shopper / fist pump | Autopilot. [Landscape](seed-61-d1-landscape.mp4), [portrait](seed-61-d1-portrait.mp4) |
| 8 | 2 | Flash Flood / `court` | Record-shop regular / box flourish | Autopilot through both courses. [Landscape](flood-seed8-d2-landscape.mp4) shows the customer on the left bay and the transition to delivery 3. |
| 316 | 1 | Truck / `bay-jump` | No celebration on a miss | `--overshoot` chases boost pads, then holds road centre after 900 m. [Landscape](overshoot-seed316-d1-landscape.mp4) |
| 3 | 1 | Truck / `street-bay` | Record-shop regular / fist pump | `--lineUpAt 962 --tail 3` holds road centre until 962 m. [Normal motion](late-seed3-d1-landscape.mp4), [reduced motion](late-reduced-motion-seed3-d1-landscape.mp4) |

### Beat and handoff

The four matched seeds enter `delivery` at 928.06–928.74 m with the longer gold pad, versus 940.07–940.74 m in v0.25.0. Across the completed routes, the delivery phase lasts 169 simulation steps (2.817 s) versus 301 (5.017 s) for the four baseline seeds. The cut ends around 7.8 s into the after clips and 10.0 s into the baselines. Steering returns at the cut, followed by travel through the connector. The section change for the four comparison seeds is 4.82–5.18 s after the trigger, versus 6.73–7.00 s in v0.25.0.

In consecutive frames, the early coin cluster can partially cover the rider. At about 5.4–5.9 s the normal sweep reveals the spinning box between the rider and customer, then the customer holds it while the rider celebrates. The tally finishes around 7.1 s, before the cut ends. Each of the four matched portrait recordings keeps both characters in frame through the catch. The baseline uses a longer orbit around the stationary scooter and a longer count.

The late input triggers at 972.48 m. The normal view pulls back as the rider brakes past the pad, shows the box reach the customer by about 5.9 s, and swings back toward the tunnel before the HUD changes to `NEXT DELIVERY`. In the reduced-motion sequence the rider brakes within a fixed wide shot, and the customer already has the box. There are no flying coins or confetti and the tips counter jumps straight to 205. The right kerb at screen row 370 moves by at most 1 px across 84 decoded frames from 5.00 through 7.77 s. Sky lighting changes during this shot. Both late-entry clips show the connector roadway before the cut back to driving and proceed through the tunnel into delivery 2 around 8.77 s. The tunnel exit starts mostly blue and scenery resolves as the next stretch comes into range. The lane stays continuous in the reviewed handoff. The normal-motion tally card briefly masks part of the rider at the end of the sweep.

The seed 316 miss shows `OVERSHOT · LINE UP SOONER` for about 0.70 s after crossing 974 m. At 996 m the road-centre replay gets `MISSED IT! −6 SEC` and resets to 900 m with about 2.0 s on the clock. The customer stays idle. The tunnel exit shows blue beyond the old course before this reset, where the success-path recordings show the next stretch.

## Layout matrix

Chromium Retro, seed 448778, first delivery. The harness drives straight through the 700 m play shot, then lines up with the bay from 905 m. Each sheet includes play at about 700 m and the throw, catch, mid-tally, completed tally and pre-handoff shots at about 0.40, 0.95, 1.50, 2.20 and 2.70 s into the beat. Coin animation uses render time, so bursts appear at different points in different runs.

| Viewport | Observed |
| --- | --- |
| [360×640](layout/layout-360x640.jpg) | At throw, the subtitle and best-record text clear the tips plate by 24.2 and 14.7 px. |
| [390×844](layout/layout-390x844.jpg) | At throw, the subtitle and best-record text clear the tips plate by 40.4 and 31.0 px. |
| [820×1180](layout/layout-820x1180.jpg) | The tips plate stays clear. The central tip label briefly crosses the customer in the mid-tally shot. |
| [1280×720](layout/layout-1280x720.jpg) | The tips plate stays clear. The central coin label crosses the customer area during the delivery. |
| [1920×1080](layout/layout-1920x1080.jpg) | The tips plate stays clear. The subtitle reaches the customer silhouette at mid-tally, and the tally card covers part of the rider at the end of the cut. |
| [900×420](layout/layout-900x420-short-landscape.jpg) | The tips plate stays clear. The tally card covers part of the rider at the throw and near the end of the cut. |

The tips plate itself stays clear of the customer in all 36 views. Reserving space to the right of the two delivery messages fixed the 360×640 overlap. The harness flagged HUD bounding-box intersections in 30 views, including boxes for hidden or full-width elements. Screenshot review caught the narrow-phone text collision that those selector boxes missed. Before the fix, text-range checks at throw measured 1.0 px of horizontal overlap against the subtitle and 14.3 px against the best-record strip at 360×640.

## 4× CPU-throttled mobile comparison

Three paired runs, alternating build order, on headless Chromium at 390×844, DPR 2, touch and mobile emulation, Retro graphics and CDP CPU throttling at 4×. The baseline was served from `baseline-main/dist` at `6eec010`. Both builds used seed 448778, first delivery, with the layout harness route. There was one 60 Hz simulation step per requestAnimationFrame sample. The integration reached a 50-coin burst and a peak of 50 live coins in every run.

Each table cell shows v0.25.0 → integration. Beat p95 uses the first 168 samples after entering delivery. The live-coin window pairs the integration samples with coins on screen to the same frame indices in the baseline. The exported session report measures the broader run phase and excludes the delivery beat.

| Pair | Approach p95, 120 frames | Beat p95 | Beat frames over 34 ms | Live-coin window p95 | Live-coin frames over 34 ms | Session FPS | Session frames over 34 ms |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 33.4 → 33.4 ms | 50.1 → 33.4 ms | 22 → 6 | 66.7 → 33.4 ms | 21/120 → 5/120 | 34 → 33 | 55/350 → 57/380 |
| 2 | 33.4 → 33.4 ms | 50.0 → 33.4 ms | 22 → 8 | 66.6 → 50.0 ms | 21/125 → 7/125 | 34 → 34 | 56/349 → 49/379 |
| 3 | 33.4 → 33.5 ms | 50.1 → 33.4 ms | 23 → 5 | 50.1 → 33.4 ms | 21/125 → 5/125 | 33 → 34 | 59/349 → 52/379 |

The initial implementation raised the median from 16.7 to 33.3 ms and had 28–30 frames over 34 ms. The renderer now batches static facades directly, freezes static transforms and excludes disabled and off-camera static meshes before material checks. HUD text updates avoid forced layout for single-line labels.

In the [final paired samples](perf-paired.json), beat p50 was 16.7 ms for all baselines and 16.7, 16.7 and 16.8 ms after. Beat p95 and frames over 34 ms improved in all three pairs. This measures the combined build. Individual stalls still reached 216.7 ms in both versions. Session FPS ranged from 33 to 34 for both. The approach had 4, 3 and 5 frames over 34 ms versus 3, 2 and 3. These figures cover one seed on the Windows host, with an emulated phone profile. The recordings are silent. Both late-entry recordings cover landscape.
