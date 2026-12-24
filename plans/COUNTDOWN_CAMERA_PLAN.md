# Countdown camera

Status — Released as v0.42.0 on 2026-12-24. Still open: the owner listening check of the engine revs. Evidence: [Verification](#verification).

The countdown used to be a still chase view with a number on it. Each start now opens with a short camera move and ends in the chase view.

## Reference

Crazy Taxi, Dreamcast, arcade mode start: [longplay, 0:36 to 0:42](https://www.youtube.com/watch?v=70CEGZSTCwY&t=36s), reviewed in timestamped frames at 10 per second.

- The camera slides low across the bumper for about 2 seconds, then cuts to a pull-back over the windscreen (0.7 s) and a side pass while the driver jumps in (1.2 s). It never stops moving inside a shot.
- A last hard cut lands tight behind the taxi and snaps out to the driving view in about 0.3 s.
- Words arrive only after that. "GO!" grows past the camera.

Kept: low angles, constant drift, hard cuts, the snap out and the growing GO. Changed: our countdown is 2.5 s, not about 5 s, so each start plays one idea instead of the whole sequence. All shots and sounds are our own.

## What plays

| Start | Shot |
| --- | --- |
| Start from the menu, 2.5 s | One of four, chosen by the shift seed and never the one used last |
| · Swoop | Low across the front wheel, then round the side and up behind the rider |
| · Slam | The pizza box drops onto the rack on "2", the rider slaps it, and the camera pulls back |
| · Crane | High over the street, then a dive to the scooter while the rider raises an arm |
| · Cuts | Spinning rear wheel on "3", the rider's face on "2", then a snap out from behind the box on "1" |
| Any retry, 0.8 s | One quick move from low behind a shoulder, alternating sides |

At GO the front wheel lifts, the exhaust pops, the rear tire smokes and the lens widens, all back to rest in 0.6 s. The count is larger and lands with a punch.

## Rules

- The chase view is back 0.3 s before GO.
- Countdown lengths, routes, collisions and scores do not change. The shots are presentation only.
- Steering or a tap returns to the chase view in 0.18 s. The countdown keeps running.
- Reduced motion keeps the still chase view, without the kick or the punch.

The timing and views live in [src/intro-camera.ts](../src/intro-camera.ts) as pure functions. `?debug&intro=swoop` (or `slam`, `crane`, `cuts`) repeats one shot.

## Verification

2026-12-24, Node 24, on `countdown-camera`.

- **Unit tests:** 557 passed with the 1 known Cloud Hop to-do. `tests/intro-camera.test.ts` checks both sides and both orientations: the chase view 0.3 s before GO, smooth motion apart from the two planned cuts, no lens inside the scooter or the road, no repeated shot, skipping and reduced motion. The golden hashes and recorded courses are unchanged.
- **Browser suite:** 104 passed, 5 skipped, 1 failed in Chromium and Firefox. The failure is `driving gains send coins to the plate without a burst`, a known timing flake. With two copies running at once it failed 6 of 6 times on v0.41.1 and 5 of 6 on this version. Alone it passed 4 of 4. `tests/intro.spec.ts` covers the four shots, skipping, a retry and reduced motion.
- **Clips at normal speed, no sound:** [swoop](../art/countdown-camera/footage/swoop.mp4), [slam](../art/countdown-camera/footage/slam.mp4), [crane](../art/countdown-camera/footage/crane.mp4), [cuts](../art/countdown-camera/footage/cuts.mp4), [retry](../art/countdown-camera/footage/retry.mp4) and [swoop in portrait](../art/countdown-camera/footage/swoop-portrait.mp4). Recorded with [record.mjs](../art/countdown-camera/record.mjs) on seeds 1 and 5, reviewed as frame sheets.
- **Known limit:** the countdown follows real time, so if the first frame after Start is slow to draw, the shot joins that much later.
- **Not verified:** how the engine revs and the box landing sound by ear.
