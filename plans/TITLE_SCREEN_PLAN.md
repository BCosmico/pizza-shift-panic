# Title screen: the pizzeria menu

Status: Released as v0.44.0 on 2026-12-24. Related: roadmap P2.

The main menu becomes a real title screen. The courier waits on the scooter outside a neon pizzeria at night, and the menu gets one dominant button, a daily run ticket and a one-row rank strip.

**Why:** every block on today's menu is the same dark box, so nothing stands out. The start button is plain, the Daily run button packs date, medal, requirement, tips and stamps into three misaligned lines, the tagline is corny, and Graphics falls below the fold on phones.

## Approved mockup

- Images: [phone](../art/menu-concepts/phone.png) (390 × 680) and [desktop](../art/menu-concepts/desktop.png) (1280 × 720).
- [Interactive page](../art/menu-concepts/mockup.html), with hover, press, the open rank strip, neon flicker and steam. Its markup and CSS are in [build.mjs](../art/menu-concepts/build.mjs).
- [scene.py](../art/menu-concepts/scene.py) holds every position, size and color of the shop. Blender axes: X right, Y away from the camera, Z up, units match the game.

The mockup scene is a Blender render. The owner knows the live version has flatter light and faked reflections, and wants it **drawn live by the game engine**, not shown as a picture or video.

## Owner decisions

1. Scene: the pizzeria at night. The courier wears the equipped paint, helmet, box and jacket.
2. Label: **DELIVER**.
3. The logo and the PIZZA sign both stay, on phone and desktop.
4. The tagline goes. No replacement slogan.
5. The painted CrazyGames covers are not used here.

Decisions 2 and 3 were the proposed defaults. The owner approved the mockup showing them without asking for a change.

## What the player sees

**Order.** Phone: logo, scene, rank strip, daily ticket, Garage and Records, DELIVER at the bottom. Desktop: a left column with logo, DELIVER, rank strip, daily ticket, Garage and Records, and the scene on the right. Focus order follows the visual order, and DELIVER has initial focus.

**DELIVER (`#play`).** Banded gold face, thick red bottom edge, slice icon. It sinks when pressed. A light sweep crosses it every few seconds. No effect makes the label hard to read.

**Rank strip.** Rank, three progress pips, "Next: Bolt print" and an arrow. Opening it shows the three goals with their counts and Skip. Keep the inline skip question, the ticket note and the focus rules. With all ranks earned it reads "All ranks earned" and does not open.

**Daily run ticket (`#daily`).** Cream paper with a perforation:

| Place | Content |
| --- | --- |
| Left | "Daily run", then the next goal on one line and its medal and tips on the next |
| Right | Three medals: full color when earned, faded and solid when not |
| Bottom left | Seven stamp slots, then the helmet |
| Bottom right | "New in 5h", or "New in 38m" under one hour, counting to UTC midnight |

- Today's best score, if any, stays visible on the ticket.
- States to cover: nothing earned, some medals, all medals ("All medals earned"), 0 to 7 stamps, card complete.
- The screen-reader text names the medals earned and the stamp count. Never rely on color alone.
- The date changes at UTC midnight without a reload, as today.

**Garage and Records.** Side by side, with icons, tips and best score.

**Sound and settings.** Two icon buttons at the top right replace the masthead while the main menu shows. Settings opens a panel with Graphics (Retro, Sharp), Controls, Feedback and the version. Escape and gamepad back close it and return focus to the icon. The masthead stays as it is during a run and in the results.

**First-time players.** The tagline was the only menu text naming the goal. In the first countdown of a new profile, `#coach` shows "Steer to the gold bay" unless an existing coach message already says it.

## Scene

- Shop front with warm window, oven, counter and pizza boxes, striped awning, PIZZA neon with a slice, string lights, neighbours, curb, pavement and road. Shapes follow `scene.py`.
- Built from merged boxes in code. No new model, image or font downloads.
- The **existing** scooter and courier are used, not copies, so equipped gear shows with no extra work.
- Glow is painted, not lit: warm light from the window, pink from the sign, on pavement, road and walls, with additive patches as in [src/night-lights.ts](../src/night-lights.ts). Wet-road reflections are soft vertical streaks of the sign and window colors.
- Motion: the courier breathes and looks around, the neon flickers briefly now and then, steam rises, and a vehicle passes occasionally behind the camera side of the road without hiding the courier for more than a moment. The flicker stays below three flashes per second.
- Reduced motion: a still scene, steady neon, no sweep, no steam and no traffic.
- Framing: portrait puts the courier between the sign and the rank strip. Landscape puts courier and shop right of the menu column. Check wide, square and short windows.

**Leaving the menu.** On DELIVER or Daily run, the camera pushes in on the scooter and cuts on that motion to the existing countdown shot. It happens inside the current countdown, takes at most 0.35 s, and never delays GO or changes the simulation. Steering or tapping skips it. Reduced motion cuts directly. `?intro=` must still work.

**Elsewhere.** The scene shows only on the main menu and its Settings and Records panels. The garage, results and retry keep today's backgrounds. Returning to the menu brings the scene back.

## Architecture

Scene code goes in a new `src/pizzeria.ts`, with timing and framing as pure functions in `src/title-scene.ts`, so Node tests can cover them. Freeze this contract in S1, adjusting names only if the code demands it:

```ts
// title-scene.ts: no Babylon or DOM imports
interface TitlePose { neon: number; steam: number[]; look: number; breathe: number; traffic?: number }
function titlePose(time: number, reduced: boolean): TitlePose;
function titleView(aspect: number): View;            // View from intro-camera.ts, in the scooter's frame
const LEAVE_TIME = 0.35;
// pizzeria.ts
function createPizzeria(scene: Scene, root: TransformNode): { setEnabled(on: boolean): void; draw(pose: TitlePose): void };
```

- [src/world.ts](../src/world.ts) owns switching: while the title shows, course stretches, sky, fog and run-only effects are hidden and restored exactly after. The desktop framing needs an off-centre courier, which `View.aim` gives.
- [src/main.ts](../src/main.ts) decides when the title shows, from phase and the open panel.
- [src/menu.ts](../src/menu.ts) keeps one owner for menu state. Medal and stamp art comes from [src/medal-art.ts](../src/medal-art.ts).
- No change to the simulation, saved profile, prices, rewards or daily seed.

## Gotchas

- **Another session is changing the same files.** On 2026-12-24 the thread "Improve ticket tips display" had uncommitted v0.43.1 work in `index.html`, `src/style.css`, `src/main.ts`, `src/results.ts`, `src/tickets.ts` and ticket and medal tests. Do S2 first. Before S3, wait until that work is on `main` and rebase. Never copy or commit its edits.
- `#play`, `#headline`, `#summary`, `#eyebrow`, `#graphics` and `.controls` are shared with the results screen. `menu.ts` `reset()` restores them. The results must look the same as before.
- `reset()` and the results write the button label through `#play`'s first child text node. New markup must keep that working.
- About 15 browser tests find the button by the name "Start delivery". Move them to `#play` and assert the new name once.
- `menu.navigate` steps through buttons, links and `summary` only, so the Graphics radios cannot be reached with a gamepad. Settings must be fully usable with one.
- The rider stays frozen in some phases. Read what is drawn from `window.riderRig`, not from `Run`.
- `text` with the class `shade` is copied by `main.ts` into `data-text`.
- Text sizes use the pixel scale variables `--p` and `--ps`. The mockup's `--u` unit is not for the game.
- `scene.py` imports `kit.py` from the uncommitted `crazygames-covers` worktree. It is only a reference, and nothing here needs to run it.
- Fieldnotes #76, #81, #82, #83: browser tests flake while another session runs them, the first frame after Start is slow, only one Vite preview can run per project, and recordings need about 1.5 s of real time before pausing the clock.

## Execution slices

Balanced setup. S2 needs no file another session is editing.

| Slice | Tier | Files | Goal | Done check | Depends | Status |
| --- | --- | --- | --- | --- | --- | --- |
| S1 Contract and timing | planner | src/title-scene.ts, tests/title-scene.test.ts (new) | The contract above, with framing for portrait, landscape, square and short windows | Unit tests: reduced motion is still, flicker rate, leave time, framing | - | done |
| S2 Pizzeria scene | mid | src/pizzeria.ts (new), src/world.ts | The live scene, equipped gear, motion, painted glow, clean switching | Captures beside the mockup at 390 × 680 and 1280 × 720 in Sharp and Retro, draw calls and frame time | S1 | done |
| S3 Menu layout | mid | index.html, src/style.css, src/menu.ts, src/results.ts if shared text moves | The new layout, ticket, rank strip, settings and icons | Every state above at 360 × 640, 390 × 680, 640 × 320, 768 × 1024 and 1280 × 720 | v0.43.1 on main | done |
| S4 Wiring and transition | planner | src/main.ts, src/world.ts, src/intro-camera.ts if needed | Show, hide and leave the scene; first-time coach line | Menu → run, daily, garage, records, settings, results → menu, with reduced motion too | S2, S3 | done |
| S5 Browser tests | small | tests/*.spec.ts | Existing specs moved to `#play` and the new layout, plus a title screen spec | `npm run test:e2e` | S4 | done |
| S6 Docs and footage | planner | README.md, AGENTS.md, art/menu-concepts/, plans | Entry points, clips at normal speed | Clips watched | S4 | done |
| S7 Independent review | mid | none (read-only) | Diff checked against this plan, focus on the results screen, focus order and leaks when switching scenes | Findings resolved or recorded | S5 | done |

**After S2**, show the owner a live capture beside the mockup and continue without waiting. If the glow is clearly weaker than the mockup, improve the painted light before moving on.

## Acceptance

- [x] The scene is drawn live and shows the equipped paint, helmet, box and jacket.
- [x] On a 390 × 680 screen everything is visible without scrolling, with the rank strip closed. At 360 × 640 DELIVER is fully visible.
- [x] Every touch target is at least 44 CSS pixels in its smaller direction.
- [x] All daily, stamp and rank states read correctly, including at UTC midnight.
- [x] Mouse, touch, keyboard and gamepad reach every control, including Graphics.
- [x] Reduced motion shows a still scene and a direct cut.
- [x] GO comes at the same time as before, and the simulation goldens do not change.
- [x] After leaving the menu nothing of the pizzeria is drawn, and sky, fog and lighting match today's game.
- [x] Results, retry and garage look and work as before.
- [x] Menu frame time and draw calls are no worse than today's menu on the same machine. Record both. The bundle grows by code only.

## Checks

On Node 24: `npm ci`, `npm test`, `npm run build`, `npm run test:e2e`. Record normal-speed clips of the menu idling, DELIVER into the countdown, and a return from the results, in portrait and landscape.

**Owner checks after handoff:** the look on a real phone, and whether the start feels quick.

## Verification (2026-12-24)

- **Tests:** 631 Node tests, 630 passed, with the 1 known Cloud Hop to-do. Full Playwright run in Chromium and Firefox: 122 passed, 5 skipped. No change to the goldens, the simulation or the saved profile.
- **After the title:** menu, countdown and garage matched v0.43.1 pixel for pixel at 390 × 680. This was not repeated after the last review fixes, which touch only framing and page layout.
- **Cost, against v0.43.1 on the same PC:** 19 to 25 draw calls instead of 109, and a menu frame of 1.6 ms instead of 4.8 ms.
- **Start:** button ready in 1,305 ms instead of 1,257 ms, click to GO 2,560 ms instead of 2,590 ms, and slowest frame at the start 50 ms instead of 117 ms.
- **Bundle:** JS 1,701.5 to 1,725.5 kB, CSS 37.6 to 44.0 kB. No new downloads.
- **Clips at normal speed:** idle ([phone](../art/menu-concepts/footage/idle-phone.mp4), [desktop](../art/menu-concepts/footage/idle-desktop.mp4)), DELIVER ([phone](../art/menu-concepts/footage/deliver-phone.mp4), [desktop](../art/menu-concepts/footage/deliver-desktop.mp4)), return from results ([phone](../art/menu-concepts/footage/return-phone.mp4), [desktop](../art/menu-concepts/footage/return-desktop.mp4)). Reviewed as frame sheets, not in playback.
- **Review:** no blockers. The picture jumped when Settings, the strip or DELIVER opened, and short landscape windows needed scrolling. Both are fixed and tested.
- **Not run:** the recorders and measuring tools in `scripts/`, `art/hud`, `art/turbo` and `art/countdown-camera` were moved to the new button, but only checked for syntax.

## Deviations

- The daily ticket shows the time to the next run, not the UTC date.
- On phones the open rank strip covers part of the scene. At 1280 × 720 it pushes Garage and Records below the fold until closed.
- In landscape windows up to 430 px tall the logo sits beside DELIVER, so everything fits.
- Below 380 px wide the sound and settings icons stack.
- v0.44.1: the owner found the pixel icons too 8-bit. The menu icons, medals, stamps and neon sign were redrawn, and DELIVER lost its slice icon and took the lettering of the game's big messages. See [art/menu-icons](../art/menu-icons/README.md).
- v0.47.1: the menu waits until the scene can be drawn whole. Until then DELIVER reads LOADING and fills up, and a failed load offers Try again. Tested in [loading.spec.ts](../tests/loading.spec.ts).
- The passing taxi is drawn at about half size to keep the courier visible, and steam rises from the pizza box.

## Out of scope

New music or sounds, new garage or results designs, changes to rewards or medals, CrazyGames covers, and a release or version bump.

## Risks

- **The night glow may look flat** without the render's lighting. It is the main visual risk, so S2 is judged on it first.
- **Startup time.** The scene must not delay the first menu frame noticeably. Compare before and after.
- **A longer path to the first run** if the transition feels slow. Shorten or drop it before touching the countdown.

## Rollback

No saved data changes. Reverting the branch restores the old menu.
