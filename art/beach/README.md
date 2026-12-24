# Beach Boulevard art

Developer A deliverables for [plans/BEACH_BOULEVARD_PLAN.md](../../plans/BEACH_BOULEVARD_PLAN.md). Game axes: X across the road, Y up, Z along the road (+Z is the nose). One unit is one metre.

## Fit sheet

| Asset | Footprint (X × Z) | Height | Pivot | Triangles | Size on screen (960×540, chase camera) |
| --- | --- | --- | --- | --- | --- |
| Tour bus (`src/assets/tour-bus.glb`) | 2.6 × 11 (collision panel). The model is 2.4 wide with wheels out to 1.07. | 4.2 (rear canopy tops at 4.15) | Floor centre. Wheels are 0.56 radius, axles at z −3.55 and +3.5. Blink nodes `Indicator.L` / `Indicator.R` sit at x ±1.2. | 856 (budget 900) | About 400 px long when settled beside the rider. It reads as a bus at 100 m. |
| Beach ball (`beach-ball.glb`) | Radius 0.45 (`BALL_RADIUS`) | 0.9 | Centre, so it spins without wobble. | 80 | 20 px at 40 m, which is enough for the stripes. |
| Ball shadow | Flat quad, 1.6 to 2.5 m | n/a | Ground point under the ball. Atlas cell 47. | 2 | Reads as the timing tell while the ball is above 1.1 m. |
| Sand patch | Whole sand covers `course.sand` exactly, drawn 0.05 m above the road. Loose sand thins out up to 0.7 m beyond it | flat | n/a | ribbons | Full lane wide. Warm tan against dark asphalt. |
| Palm (`palm.glb`) | 1.6 crown spread, trunk leans +X | 6.0 | Trunk base. The `Sway` empty and the holder node are the sway pivot (±0.035 rad). | 204 | About 150 px tall at 15 m. |
| Parasol | Canopy cone r 1.1 | 2.3 | Pole base | instanced cones | Three colourways. Closed in rain (narrow and tall) and hidden in snow. |
| Hotel facade | 120 m block per material, 14 to 30 m deep, 12 to 26 m tall | stepped tiers | Lot origin on the kerb | procedural | Windows are lit tiles at night. |

`bus-scale.png` shows the bus at the settled 28° yaw beside `city-bus.glb` (3.56 m wide, so about 1.5 m wider) and the scooter. `beach-scale.png` shows the ball, palm and scooter together. The bus is clearly longer than the city bus and reads as an open-top tour bus, not a second city bus. Frames in `screens/` show it against the traffic.

## Concepts (ComfyUI)

Graphs are saved beside each image as `concepts/*.api.json`. They derive from `art/city/concepts/market.api.json` (Z-Image-Turbo). The generator is `make_concepts.py`. Liveries are original.

| Concept | Verdict |
| --- | --- |
| `tourbus-a` | **Picked.** Open-top double-decker with a coral lower deck, white upper deck and turquoise band. |
| `tourbus-b` | Too close to the city bus silhouette. Dropped. |
| `tourbus-c` | Its striped rear canopy was borrowed for the model. |
| `hotel-a` | **Picked.** Stepped white and coral deco with balconies. |
| `hotel-b` | Used as the dusk and night reference (warm window light). |
| `skyline-sea`, `skyline-sea-day` | Sea, pier with lamps, lifeguard hut and sailboats. The same silhouettes were checked at day, dusk and night in the game frames under `screens/`. They hold up in all three. |

## Models

Rebuild with Blender 5.3 from the worktree root:

```
blender -b --python-exit-code 1 --python art/vehicles/build_vehicles.py -- tour-bus
blender -b --python-exit-code 1 --python art/beach/build_beach.py
blender -b --python-exit-code 1 --python art/beach/render_previews.py
```

The first writes `art/vehicles/tour-bus.blend` and `src/assets/tour-bus.glb`. The second writes `beach-ball.glb` and `palm.glb` into `src/assets/`. The previews are `tour-bus-preview.png`, `beach-ball-preview.png`, `palm-preview.png`, `bus-scale.png` and `beach-scale.png`.

## Procedural scenery (`src/beach.ts`)

- Registered through `SCENERY['beach-boulevard']` in `src/scenery.ts`. Hotels sit on the hotel side. The seaward side opposite them has a low white sea wall with a coral cap, parasols and loungers, a lifeguard hut every sixth lot, and promenade lamps with halos.
- One scrolling sea ribbon follows the road's centre and elevation, with a foam line along the shore. The pier sits at `190 + mod(seed + section * 97, 380)`, with lamps.
- The hotel bay is an apron, coral kerb line, portico posts and striped canopy, with a hotel block behind a lobby. Hotel-side lots within 12 m of the bus bay are skipped (`reserved`).
- `sea.png` comes from `art/city/paint.py`. `sand.png` (the beach), `sand-drift.png`, `sand-fringe.png` (the ragged edge of a drift) and `shore-foam.png` come from [ps1-look/build.py](../ps1-look/build.py). Sea seams were checked in `tiles-sea.png`. Running `paint.py` leaves all earlier PNGs unchanged.

## Effects (atlas `src/assets/effects.png`, 8 × 6 cells of 32 px)

| Cells | Effect |
| --- | --- |
| 42–44 | Sand spray (3 frames), used for rider spray in drifts and sand landings. |
| 45–46 | Sea foam (2 frames), as sprites along the shore. |
| 47 | Ball shadow, with a stacked alpha ramp. |

Cells 0–41 were checked pixel-identical to the previous atlas. The atlas size is unchanged. Under reduced motion the palm sway, wave scroll and foam stop, the sand puff is static and the indicator stays lit.

## Sky conditions

| Condition | What shows | Frame |
| --- | --- | --- |
| Day | Bright sea, tan drifts, open parasols. | `screens/bus-settled.png`, `sand-day.png` |
| Dusk | Warm rim light on hotels and lamp glow. | `screens/dusk-bus.png` |
| Night | Lit hotel windows and pier lamp halos. | `screens/night-bus.png`, `sand-night.png` |
| Dawn | A lighter version of the dusk rim. | `screens/dawn-bus.png` |
| Rain | Darker sea, closed parasols. | `screens/rain-bus.png`, `sand-rain.png` |
| Snow | Frosted palms, parasols hidden, white beach. | `screens/snow-bus.png`, `sand-snow.png` |

Seeds used for section 1 (the bus appears from section 1): day 774553834, dusk 147926525, night 1013904226, dawn 2027808452, rain 3668339987, snow 3493733942.

## Contract notes

- The bus is drawn at `center(at)+offset`, `elevation(at)`, `at`, with `rotation.y = atan2(center(at+1)-center(at-1), 2) + yaw`. `screens/bus-topdown-settled.png` shows the footprint reaching from the bay to the centre line. On strongly bent roads the world-rotated bus does not exactly match the collision rectangle measured in road coordinates, because collision does not compensate for the bend.
- A `sand` case in `tests/landing-fx.test.ts` would be worth adding, since `landingStyle` now returns `'sand'`.
- `?manualClock` / `?debug` gained `window.setCamera({eye, aim, fov, absolute})` and the `pullout` and `beachballs` fields in `window.sceneStats()`.

## Recordings

Normal-speed clips from the rider's view, recorded with `node scripts/record-delivery.mjs --delivery 2 --from start` (the connector, then the whole beach course to the bay). No audio track. The sky is the one each seed draws for delivery 2. `--bus`, `--ball` and `--sand` steer the autopilot through the beach obstacles.

| Clip | Seed | Flags | Shows |
| --- | --- | --- | --- |
| [beach-d2-dusk-landscape.mp4](clips/beach-d2-dusk-landscape.mp4) | 683129967 | `--ball under --sand cross` | Dusk. Connector into the beach, sand drifts crossed, balls ridden under, bus cleared (+300) |
| [beach-d2-dusk-portrait.mp4](clips/beach-d2-dusk-portrait.mp4) | 683129967 | `--ball under` | The same course at 390 × 844 with touch controls |
| [beach-d2-night-landscape.mp4](clips/beach-d2-night-landscape.mp4) | 1309757276 | | Night. Lit hotels and pier lamps, bus cleared |
| [beach-d2-night-portrait.mp4](clips/beach-d2-night-portrait.mp4) | 1309757276 | | The same run in portrait |
| [beach-d2-rain-landscape.mp4](clips/beach-d2-rain-landscape.mp4) | 3668339987 | `--sand avoid` | Rain. Closed parasols, darker sea, sand drifts steered around |
| [beach-d2-dusk-hits.mp4](clips/beach-d2-dusk-hits.mp4) | 408858366 | `--bus hit --ball hit` | The rider holds the bus side and hits it (−2 s), then a low ball shoves them aside (`BOING!`, streak ends, no time lost) |

Known gap: at gameplay size the ball reads clearly, but its shadow is faint from the chase camera once the ball is high (see `screens/ball-shadow-closeup.png` for the close view). Whether players use it as the timing tell needs a playtest; a darker or larger shadow cell is the first thing to try.

Frame budget: `node scripts/perf-district.mjs <preview url> 147926525 352355708` (Downtown and Beach delivery 1, both truck openings in daylight). At 4× CPU throttle and 390 × 844 on SwiftShader, frames over 34 ms averaged 2.65% Downtown and 4.73% Beach over three runs each. After halving palms, cutting parasols (60/50% to 40/30%) and the animated range (125 to 90 m) they averaged 2.41% and 4.26%: 1.85 points, still above the plan's one-point target. A CPU profile shows identical JavaScript time in both districts; the difference is in the software rasteriser, so this desktop number may not carry over to phones. Under reduced motion the gap is 0.82 points (0.64% and 1.46%). The baseline on this machine was higher than for the Night Market measurement (0.78% Downtown), so compare within a run only.
