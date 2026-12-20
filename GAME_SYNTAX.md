# Pizza Panic Shift game syntax

Use the identifiers in this guide when describing routes, filing bugs, or changing the game.

## Glossary

| Term | Meaning in this game | Examples |
| --- | --- | --- |
| **Shift** | One run from start to timeout. The score carries across deliveries within the shift. | A shift with three completed deliveries before timeout. |
| **Delivery** | The ride to the next gold bay. Player-facing numbering starts at 1. In code, `section` is the current delivery index and starts at 0. | Delivery 1 is `section === 0`. Delivery 2 is `section === 1`. |
| **Course** | The assembled road and gameplay data for one delivery, represented by `Course`. | `makeCourse(0, 1250)` assembles the course for delivery 1 in the shift seeded with `1250`. |
| **Slot** | A position in the course that accepts a defined pool of road options. | `approach`, `finish` |
| **Variation** | One road option that can be drawn for a slot. The code calls it a **variant** and records its ID in `Course.sections`. | `underpass` in the `approach` slot, `court` in the `finish` slot |
| **Road feature** | Extra geometry or gameplay data attached to a variation. The game stores it as `RoadFeature`. | Bridge piers in `underpass`, the planter island in `court` |
| **Event** | A scripted encounter with an activation rule. It unfolds during play and can emit cues or record an outcome. | The oncoming truck encounter, Street Collapse, Flash Flood or Helicopter Disaster on a delivery. |
| **Cue** | A named simulation signal consumed by the HUD, audio, or presentation code. | `truckWarning` on approach, `truckClear` on a successful pass |
| **Condition** | The course's weather and lighting preset. | Dawn lighting, rain with reduced visibility |

## Courses and road variants

`makeCourse(section, seed)` in [src/stage.ts](src/stage.ts) assembles a `Course`. The same zero-based `section` and shift `seed` produce the same course. Report a route as a set of `Course.sections` values, such as `approach: 'underpass'` and `finish: 'court'`.

| `Course.sections` key | Variant IDs |
| --- | --- |
| `opening` | `uphill-switchback`, `boulevard` |
| `approach` | `traffic-street`, `underpass`, `roadworks`, `drainage` |
| `market` | `market-alley`, `market-street` |
| `junction` | `pizza-fork`, `crosswalk` |
| `crossing` | `twin-vans`, `narrow-street` |
| `late` | `rooftop-chain`, `rolling-street` |
| `finish` | `bay-jump`, `court`, `street-bay` |

Each slot draws from its own pool starting on delivery 1. The original Market Mile supplied pieces such as `market-alley` and `rooftop-chain`. **Market Mile** is the historical full-course name. Use the individual variant IDs for current courses.

- `Course.approach` and `Course.finish` expose optional `RoadFeature` data. `Course.features` contains the features that were drawn. The current feature kinds are `underpass`, `roadworks`, `drainage`, and `court`.
- `Course.alley`, `Course.rooftop`, `Course.jumps.vans`, and `Course.jumps.delivery` are optional. `Course.rampForks` contains the ramp pairs present on the course.
- **Twin Van Crossing** is the `twin-vans` variation. Two vans cross in sequence, with a split ramp for a short jump between them or a long jump over both.
- **Mega events** are the four scripted opening-stretch encounters: `truck`, `collapse`, `flood` and `helicopter` (`MEGA_EVENTS`). `megaEvent(section, seed)` in [src/stage.ts](src/stage.ts) chooses one per delivery from the shift seed. Each pick is uniform over the pool minus the previous delivery's pick, starting from delivery 1, so no two consecutive deliveries share an event and any event can open a shift. `Course.event` names the pick and exactly one of `Course.truck`, `Course.collapse`, `Course.flood` and `Course.helicopter` is present. Simulation and renderer call `makeCourse` separately and agree because the pick depends only on `section` and `seed`. Tests should find courses by searching seeds with `megaEvent`, never by delivery parity. `eventTarget(course, distance)` gives the lane (`offset`, `jump`) that clears the collapse, flood or helicopter event, and `collapseTarget` is an alias. Collapse, flood and helicopter courses replace the opening traffic (distance 222 and below) and the early street fork. Flood and helicopter courses also drop the first small ramp.
- **Street Collapse** retains the opening profile and replaces its traffic, first jump and early fork. `Course.collapse.breaks` gives each opening's start, end and safe side (−1 left, +1 right, 0 requires a jump). The last gap begins at `Course.collapse.ramp.lip`. The simulation and HUD use the same seeded sides and ramp offset. A fall returns the rider one unit beyond that gap after half a second. Only a successful landing awards the 250-point escape or 500-point perfect escape. See [the recorded run](art/street-collapse/street-collapse.mp4).
- **Flash Flood** (`Course.flood`) bursts a water main. `jets` are render-only geysers between 40 and 95 m. `warning` (20 m) and `surge` (70 m) place the cues. The rider steers onto the construction `scaffold` (`start` 96, `top` 112, `descent` 192, `end` 206, `height` 4.4, seeded `side`, `offset` at `side * 4.3`, `halfWidth` 2.3) and rides `floodDeck(course, distance, offset)` above the `water` (104 to 200 m). Steering off the deck drops the rider like leaving the underpass deck, and that fall is not a scored jump. Being below 0.8 height inside the water is one wipeout and caps the speed at `FLOOD_SPEED` (24) until the water ends. Reaching `scaffold.end` without a hit scores 300. `debris` is render-only. Cues are `floodWarning`, `floodSurge`, `floodHit` and `floodClear`, and the outcome is `Run.floodOutcome`.
- **Helicopter Disaster** (`Course.helicopter`) has a helicopter carry a container along the road and drop it three times. `swings` hold the `distance` of each drop (near 85, 130 and 175 m) and the `side` of the lane it falls on, with at least one side change. `helicopterPose(event, swing, riderDistance)` returns lateral `offset`, base `height`, `cargoDistance` and `heliDistance` for one strike. The load travels 4 m behind the hook at `side * 3.2`, slowing as it approaches the marked footprint. It descends from `HELI_HANG` (5.2 m) at `HELI_DROP` (9 m before) and stops at the strike point by `HELI_LAND` (3 m before). The helicopter pulls ahead while the load stays on the road through the collision window. At 2.5 m past the strike the load slides into the roadside target. `helicopterFlight(event, distance)` blends into the next moving approach as the container lifts at 7.5 m past the strike, lining up 24 m before the next drop. The road X marks the next strike lane and the HUD arrow points to safety. A hit needs the rider within `halfDepth + 0.75` of the swing, within `halfWidth + 0.52` laterally of the pose and below `top`. Each swing can wipe the rider out once (`Run.heliHits`). Staying `HELI_LANE` (3.6) opposite the next swing clears it. Passing the last swing without a hit scores 300. `wreck` and `crash` are render-only. Cues are `heliWarning`, `heliSwing` (when each drop starts, 9 m before), `heliHit`, `heliClear` and `heliCrash` (the container breaks loose at `crash.distance - 10` and lands behind the rider, so the cue fires when the rider reaches `crash.distance + 6`), and the outcome is `Run.heliOutcome`.
- The **truck event** can coexist with any slot draw. On a truck delivery, an oncoming truck smashes three parked cars near the opening stretch. The rider follows cyan markings and the `TRUCK RAMP` prompt to jump clear. A collision costs time. `Course.truck` holds the ramp and cars. Its cues are `truckWarning`, `truckSmash`, `truckHit`, and `truckClear`.
- [src/atmosphere.ts](src/atmosphere.ts) selects the first condition from the shift seed and draws later conditions from a shuffled pool. Condition selection and blending live in rendering.

## Coordinates and course objects

| Identifier | Convention |
| --- | --- |
| `distance` | Course-local distance along the road. It wraps at `TRACK_END` when the rider enters the next course. |
| `offset` | Lateral distance from the local road center. Negative is left, zero is centered, and positive is right. |
| `center(distance)`, `elevation(distance)`, `roadWidth(distance)` | Lateral center, road height, and drivable half-width at that distance. Use the functions on the current `Course` for placement and collision checks. |
| `Hazard` | A traffic vehicle, pedestrian, prop, or obstacle. `distance` and `offset` locate its center. `width` and `length` are half-extents in the hazard's own orientation. A crossing hazard turns sideways and uses signed `crossing` travel from its original offset. `hazardOffset(hazard, age)` gives its live offset. |
| `Ramp` | `lip` is the takeoff distance. The incline starts at `lip - length`, spans `offset ± halfWidth`, and rises by `rise`. `kick` controls launch velocity. Optional fields cover a short side, a target landing distance, a pizza toss, or a truck jump. |
| `Course.pads` | Oven Rush dash pads. The painted bounds extend `PAD_HALF_LENGTH` either side of `distance` and `width` either side of `offset`. Only grounded contact adds the pad index to `Run.usedPads` and triggers the boost. |
| `deliveryOffset` | Center of the gold bay. Its side alternates with delivery number. `DELIVERY_START`, `DELIVERY_END`, and `DELIVERY_HALF_WIDTH` define the scoring bounds. |

The [Market Alley fast lane](art/dash-pads/alley.mp4) runs from 357 to 476 m beyond `ALLEY_EDGE`. Teal chevrons mark sustained speed. The first Oven Rush pad is centered on the ramp approach at 368 m and ends one meter before the slope. The second covers 472–476 m for a boosted landing. Both use the normal grounded pad rules.

Use the assembled course's `hazards`, `ramps`, and `pads` at runtime. The simulation indexes hazard ages, impacts, and used pads against those course arrays. When editing the truck event, preserve the truck cars at the end of the hazard array because the simulation uses that ordering.

## Districts and freight events

`DISTRICTS` in [stage.ts](src/stage.ts) lists every district with its `id`, display `name` and `freight` kind: `downtown` (gates), `port-electric` (cargo), `night-market` (squeeze) and `beach-boulevard` (pullout, not built yet). `districtFor(section, seed)` picks each delivery's district from `DISTRICT_POOL`, which holds only districts with content, with the same chain as `megaEvent` but its own salt: every pick is uniform over the pool minus the previous pick, from delivery one. The same seed and delivery always give the same district. `makeCourse(section, seed, districtId?)` takes an optional district for tests. `Course.districtId` is the id and `Course.district` the display name that the HUD and session reports read. Every district uses the same road profiles, flat connectors and shared hazard coordinates. Downtown and Port Electric courses are identical apart from the freight kind. Bay sides keep alternating by `section % 2`.

`Course.freight` is absent on delivery one. Otherwise `freightEvent(section, seed, kind)` builds the district's obstacle with a seeded side. `gates` has a center opening and `cargo` a marked safe side, both at 420 m. The `squeeze` hangs two awnings (`SQUEEZE_AWNINGS`, 410 and 434 m) from opposite curbs. Each reaches `SQUEEZE_OVERLAP` (0.3 m) past the centre, so the rider has to switch sides between them. Each `FreightPanel` carries its own `distance` and, for the squeeze, the `side` it hangs from. `lanes` gives the open-lane centres for the mint guides (`SQUEEZE_LANE`, 2.6 m, for the squeeze), and `target` is the first lane. At 350 m the warning starts (`freightWarning`, plus `awning` for the squeeze). Every panel settles by `FREIGHT_SETTLE` (405 m), so braking or boosting cannot change the safe line. `freightPose` provides the panel positions, a `lift` for cargo and a `fold` (0 stowed, 1 down) for awnings. Half of each panel's full width and depth defines the collision bounds around its own distance. Gates and cargo are measured square to the street. Awnings follow the road, so they are measured across it. The first contact ends the event as `hit`. Passing the last panel clear awards 300 once. The rider can resume steering through a hit. `eventTarget` also returns the squeeze lanes. `Run.freightOutcome`, `Run.floodOutcome`, `Run.heliOutcome` and `Run.heliHits` reset at the connector, and a retry builds a fresh run.

Night Market courses add their own obstacles from a separate seeded stream, so the shared layout is unchanged. They are kept clear of ramps, pads, features, the mega event, the freight traffic gap and the bay approach.

- **Food carts** (`kind: 'foodcart'`, two or three per course) are crossing hazards at the top of a downhill grade. They roll from one curb to the other. A cart's `hazardAges` entry follows the rider's distance at `TOP_SPEED` rather than the clock, so a rider holding the centre line at any speed sees it pass `FOODCART_PASS` (2 m) clear, just outside close-call range. Leaning into its path earns a `near` close call, and steering toward the side it rolls to hits it. The collision top is `FOODCART_TOP` (1.5 m). The cue `cartBell` fires when it starts. A cart never shares a 40 m window with a pedestrian crossing and replaces any crossing that close.
- **Stall kerbs** (`Course.kerbs`) narrow `course.roadWidth` by `KERB_NARROWING` (1.5 m) per side, tapering over `KERB_TAPER` (18 m) at each end, on up to two stretches between 120 and 860 m. The plan's 120–300 m window was nearly always taken by the mega event, the approach feature and ramps. Parked hazards in a kerb stretch are clamped onto the narrower road.

## Simulation and presentation

- [src/game.ts](src/game.ts) owns the mutable `Run`. Use `createRun(phase, seed)` and `step(run, { steer }, emit)` to reproduce gameplay without a browser. `step` advances one fixed `STEP` of 1/60 second. Steering ranges from `-1` for full left to `1` for full right, with `0` for neutral. Throttle is automatic.
- `Run.phase` uses `menu`, `countdown`, `run`, `delivery`, and `timeout`. The delivery phase brakes and shows the tally. Once it ends, the rider enters the connector in the `run` phase. During that handoff, `run.deliveries > run.section` means the current delivery has already scored.
- [Delivery lights](src/delivery-zone.ts) trace the scoring bounds. Gold bands rise one stripe every 0.4 seconds and pulse twice per second. Reduced motion freezes the bands and pizza marker. Once the delivery scores, the bands lower and turn green. Adding the tally clock to shift time keeps them rising and pulsing while the bonus counts up. See the [fixed camera loop](art/delivery-zone/walls-fixed.gif) and [quarter-speed approach](art/delivery-zone/walls-slow.gif). The [normal-speed recording](art/delivery-zone/delivery.mp4) starts on delivery 1 of seed 4 at 876 m, centered at 32 m/s. Steer fully right from 908 to 919 m, then release.
- [Oven Rush](src/dash-pads.ts) plays a [one-second loop](art/dash-pads/ovenfixed.gif) and switches to the contact frame on activation. Reduced motion holds the first frame. The [normal-speed recording](art/dash-pads/ovenride.mp4) starts on delivery 1 of seed 4 at 662 m, centered at 32 m/s. Steer fully right from 671 to 684 m, then release to hit the pad at 700 m. Run `node art/dash-pads/bake.mjs` to rebuild the pad and road texture sheets and `node art/capture-markers.mjs` to record the staged scenarios with Chromium and FFmpeg.
- `elapsed` tracks time charged to the current delivery. `deliverySecondsLeft(run)` gives the remaining time. `totalTime` is used for timing effects during the shift. Course transitions reset hazard and pad tracking and carry the score forward.
- When changing a cue, check the `Cue` union in [src/game.ts](src/game.ts), the HUD message map in [src/main.ts](src/main.ts), and [src/audio.ts](src/audio.ts).
- [src/main.ts](src/main.ts) translates controls into steering and interpolates simulation state. [src/world.ts](src/world.ts) renders that state and prepares the next course from the same seed and section used by the simulation. Keep visible geometry and collision data aligned.

## Working on a variant

1. Pick the compatible slot in `sectionVariants` and add a kebab-case ID. Define its bend and grade steps in `roadProfiles` and wire its content into `makeCourse`. Use `RoadFeature` where the simulation or renderer needs extra geometry data.
2. Derive ramps, hazards, markings, guidance, and collisions from the same course data. Check their approach and exit space, especially beside adjacent variants and any mega event.
3. Check section 0, a later section, and the flat connector. Test a draw with the variant and a draw with another option from the same slot. Use the `fixture`, `advance`, and `drive` helpers in [tests/game.test.ts](tests/game.test.ts) as examples. Follow [AGENTS.md](AGENTS.md#fast-verification) for the applicable commands.

When reporting a problem, include the shift seed if available, the player-facing delivery number, the variant ID, and the distance and offset where it happened. That is enough to reconstruct the course and narrow down the affected mechanic.
