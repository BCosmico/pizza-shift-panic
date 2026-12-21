# Beach Boulevard district

Status — Released in v0.31.0, 2026-12-21. Sections 1–4 done, including the optional surf and gull ambience. Open: the frame budget (above target on the desktop SwiftShader measurement), a listening check of the new cues, and a playtest of the ball shadow as the timing tell. Continues roadmap item G3 in [V1_ROADMAP.md](../V1_ROADMAP.md).

Deviations recorded during implementation: the registry id is `beach-boulevard`, as reserved by the Night Market registry. The tour bus settles angled (0.49 rad, nose toward the centre) so one 2.6 × 11 m panel covers the curb to 0.3 m past the centre; it is a rigid box at the road heading plus that yaw and is hit-tested as drawn (`busContact`). Balls bounce 2.2, 1.4 and 0.8 m over about 3.2 s from pavement to pavement and give two or three per course only where the gaps between crossings allow (about nine in ten; the rest get one), because shared crossings are never moved. Sand eases toward 80% of entry speed on its own clock and holds there until the drift ends. Palm and parasol density were cut for the frame budget. Test seeds were re-picked for the four-district rotation (unit: 44, 10, 1257 and replay fingerprints; browser: 14922, 15, and delivery 2 of 448778 is now the beach). Evidence: the `Beach Boulevard` row in V1_ROADMAP.md and `art/beach/README.md#recordings`.

## Player experience

A seafront road between hotels and sand. Palm trees and parasols on one side, the sea and a sunset skyline on the other. It should feel more open and faster than the market, with traffic that is big and slow but unpredictable: tourist buses pulling out and beach balls bouncing across the road. Sand blown onto the road rewards a clean line. The district should be recognizable in every sky condition. In daylight it is bright and saturated. At dusk it has a sunset glow. At night the hotels and pier lights are lit. In rain the parasols are closed and the waves are rough. In snow it is an out-of-season beach with frost on the palms.

All numbers below are starting values for playtesting.

## 1. District registration

After the registry lands, add `beach` (display name **Beach Boulevard**) with freight kind Tour Bus Pull-out. Add it to the random rotation pool, so it can come up on any delivery but never twice in a row. Keep the shared road profiles, ramps and bay rules. The beach is distinguished by scenery and its own obstacles, not by new road shapes. The seaward side can be lower and open (low walls, sand, sea plane) as long as the road edge and its collision stay unchanged.

## 2. Exclusive obstacles

Beach obstacles appear only on Beach Boulevard courses. Keep them away from the bay approach, ramps, boost pads, the flat connector and the freight traffic gap.

| Obstacle | Behavior | Rules |
| --- | --- | --- |
| **Bouncing beach ball** | New hazard kind `beachball`. Crosses the road on the seeded crossing path while bouncing. Its height follows a fixed function of age (for example three bounces, 2.2 m peak, decaying). It collides only when its height is below 1.1 m. | A soft hazard: contact pushes the scooter about 1.5 m sideways, plays a boing and breaks the Pizza on Fire streak, with no wipeout and no time penalty. Riding under it while it is high counts as a near miss. Two or three per course, never within 30 m of another crossing. |
| **Tourist bus pull-out** | Freight event for this district. At the 350 m warning a long open-top tour bus signals and pulls out from a hotel bay, settling across one half of the road by 405 m. The rider passes on the open side at 420 m. | Seeded side, as with cargo. One panel about 2.6 m wide and 11 m deep (`freightPose` uses the panel depth for collision). Settled before contact, so speed changes cannot shift the safe lane. Clear gives 300 once. A hit is the normal freight hit. |
| **Sand drifts** | Static patches of sand on the road. Riding through costs speed (scale toward about 80% of current speed over 0.4 s) and kicks up a spray. Boost pads stay clean. | Placed on straights, covering one or two lanes and never the whole width, so a clean line always exists. Never on a ramp approach, landing zone or the bay. Deterministic in the 60 Hz step from course data, so the simulation and renderer agree. Add a `surface` field so the landing dust in [Visual polish](VISUAL_POLISH_PLAN.md) can spray sand. |

The HUD hint for the bus reads `BUS PULLING OUT · KEEP LEFT` or the mirror. The ball needs no hint: its shadow on the road is the tell. Draw the shadow from the simulated ground position so players can judge it. The beach ball streak break must still allow a fresh streak on the next action and must not count as a wipeout for records or achievements.

## 3. Art (follow the [art quick start](../art/README.md#quick-start-for-a-3d-asset))

Load the game-graphics skill for each asset. Keep sources under `art/beach/` and runtime files under `src/assets/`.

1. **Fit sheet.** Write `art/beach/README.md` with footprint, height, pivots and screen size for the tour bus, beach ball, sand patch, palm tree, parasol and hotel facade. Take bus dimensions from the freight panel and check them against `oncoming-truck.glb` and `city-bus.glb` in an in-game frame.
2. **Concepts.** Use the [ComfyUI setup](../art/comfyui.md) and save graphs as `art/beach/concepts/*.api.json`. Request three variants of the tour bus (an open-top double-decker or a tram-style shuttle, clearly different from the city bus), a hotel frontage and the sea skyline. Compare at gameplay size in daylight, at dusk and at night. Use original liveries with no real operator or resort branding.
3. **Models.** Add the tour bus to `art/vehicles/build_vehicles.py` alongside the existing vehicles: wheel pivots, a blinking indicator node for the pull-out tell, under about 900 triangles. Build the beach ball (a low-poly striped sphere, about 80 triangles) and the palm tree (with a sway pivot at the trunk base) with a script in `art/beach/`. Render scale previews next to the scooter and check the GLB exports.
4. **Procedural scenery.** Build hotels, low sea walls, parasols, lifeguard huts and the sea plane in a `beach` builder in [world.ts](../src/world.ts) using the facade and `batchMesh` helpers. Palette: sand, coral, turquoise, white, sunset orange. Make the sea a single, cheap, scrolling textured plane, not a water simulation. Put sand-on-asphalt and sea textures through `art/city/paint.py` and check seams on repeated tiles.
5. **Effects.** Use the [effects workflow](../art/effects/README.md) for sand spray, sea foam and ball-shadow cells in the shared atlas. Palm sway and wave scroll stop under reduced motion.
6. **Sky conditions.** Check all six. In daylight: high-contrast parasols. At dusk: warm rim light on the hotels (a good default for promotional captures). At night: lit hotel windows and pier lamps through `night-lights.ts`. In rain: parasols closed, darker sea. In snow: frost on palms, empty beach. Sand drifts must stay distinguishable from wet asphalt and snow, so give them a lighter warm tint and an edge line.

## 4. Audio (follow the [audio workflow](../art/audio/README.md))

Load the game-audio skill.

- **Cues.** Add `ballBoing` (a short rubbery bounce, ZzFX in `sounds.mjs`, pitched by impact), `busPullout` (air-brake release plus a two-tone horn, from CC0 Freesound recordings) and `sand` (a short gritty hiss while crossing a drift, gated so it cannot retrigger every tick). Map the beach `freightWarning` to `busPullout` layered under the shared warning. Record sources and trims in the audio README table and in `render.mjs`.
- **Ambience (optional).** Add a quiet waves-and-gulls bed on beach courses, ducked under warnings and music and crossfaded at the connector. Keep gull calls sparse so they are never mistaken for a warning.
- **Checks.** Run `npm run audio`. Compare the bus horn against the truck horn and car honk at low volume. They must be told apart. Test on phone speakers, with mute and with a hidden tab.

## Verification

1. `npm test`. Cover the beach ball bounce height function and the collision height threshold, the soft-hit push with no penalty, the streak break and recovery, the near miss under a high ball, bus settle before 405 m, clear and hit on both sides, the sand speed scale and recovery, retry and connector resets, and that no beach obstacle overlaps a ramp, pad, bay or crossing window. Check an early and a later beach delivery under two seeds, found by searching seeds with `districtFor`.
2. `npm run build`, then `npx playwright test --workers=1`. Add a browser check that the bus panel and ball positions match the simulation and that the connector preview hides the bus.
3. Record normal-speed clips from the rider's view: the connector into the beach, a ball bounced under and a ball hit, the bus cleared and hit, a sand drift crossed and avoided, at dusk, at night and in rain, in portrait and landscape. Confirm the ball shadow reads as the timing tell.
4. Mobile budget: compare three matched runs with [session reports](../src/session.ts) against a Downtown baseline. Target at most a one percentage point rise in frames over 34 ms. Cut parasol and palm density first, then the sea plane animation.
5. Update `README.md`, [GAME_SYNTAX.md](../GAME_SYNTAX.md) and the G3 row in `V1_ROADMAP.md` with evidence.

Blocked until the shared district registry from the Neon Night Market plan step 1 passes its tests. Other prerequisites are local tools only: ComfyUI, Blender 5.3 and FFmpeg.
