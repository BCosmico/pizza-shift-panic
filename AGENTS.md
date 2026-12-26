# Turbo Slice

Single-player browser arcade game. The scooter drives automatically and the player steers. Each delivery stitches together road sections drawn from the shift seed and delivery number, starting with delivery one. Each delivery has exactly one mega event (truck, Street Collapse, Flash Flood, Helicopter Disaster, Bridge Opening, Wrecking Ball or Runaway Train), chosen at random from the shift seed and never the same kind as the previous delivery. The event sits at a seeded point between the start and the golden bay, and the course under it is built without knowing the event. Each course has a fresh clock and a running score. The clock starts at 32 seconds and drops by one second per course to a minimum of 29 seconds. Wipeouts cost time. The narrow gold bay alternates sides. Lining up triggers automatic braking, while missing it costs time and resets the approach if time remains.

## Where to start

Read the [game syntax guide](GAME_SYNTAX.md) for the variant IDs, coordinate conventions, and simulation and rendering boundaries.

For work toward the first commercial release, use the [v1.0 checklist and implementation notes](V1_ROADMAP.md). Update the relevant task IDs with verification evidence as work lands.

Feature plans and their status are indexed in [plans/README.md](plans/README.md). Check it before starting a feature and update its row when a plan's status changes.

| Change | Entry point |
| --- | --- |
| Handling, jump and landing boost, collisions, scoring, delivery and retry | [src/game.ts](src/game.ts) owns the mutable `Run` and the browser-independent `createRun` / `step` API. |
| Records, tips, achievements and results | [src/progression.ts](src/progression.ts) processes each cue once and saves the profile. [src/results.ts](src/results.ts) reads the shift snapshot. Keep rewards out of rendering. |
| Garage, paints and daily routes | [src/menu.ts](src/menu.ts) handles menu navigation. [src/unlocks.ts](src/unlocks.ts) defines paint prices and daily seeds. Save purchases and daily rewards through [src/progression.ts](src/progression.ts). |
| Outfits, pizza boxes and turbo flames | [src/unlocks.ts](src/unlocks.ts) lists the items. [src/outfits.ts](src/outfits.ts), [src/pizza-boxes.ts](src/pizza-boxes.ts) and [src/flames.ts](src/flames.ts) paint them as pure functions. The pictures come from [outfits.py](art/ps1-look/outfits.py) and [boxes.py](art/ps1-look/boxes.py). `paint` in [src/world.ts](src/world.ts) puts them on. Outfits never touch the headgear, and Super Turbo stays blue. Check prices with `node scripts/tips-balance.mjs`. |
| Riders, hair and hats | [src/wardrobe.ts](src/wardrobe.ts) decides what each look shows (`wear`) and puts it on the riding, crash and title couriers. [src/riders.ts](src/riders.ts) paints hands and jackets, from [riders.py](art/ps1-look/riders.py). [src/wardrobe-motion.ts](src/wardrobe-motion.ts) swings the loose parts. [src/expression.ts](src/expression.ts) picks the face: smirk, grin at the delivery, shock in a crash. Heads, faces and hair come from [build_heads.py](art/courier/build_heads.py), hats from [build_wardrobe.py](art/courier/build_wardrobe.py). `window.tryOn({ rider: 'luna', helmet: 'wizard' })` under `?debug` shows any combination. |
| Scooter patterns | [src/scooter-patterns.ts](src/scooter-patterns.ts) paints them and maps them onto the painted panels. Plain paints recolor the model's own texture in `paint` in [src/world.ts](src/world.ts). |
| Mystery Boxes | [src/mystery.ts](src/mystery.ts) holds the odds, prizes and limits as pure functions. [src/stage.ts](src/stage.ts) picks a spot on every course (`Course.mystery`), and `run.mysteryHere` says whether a box is there. [src/progression.ts](src/progression.ts) rolls and saves the prize at the grab, so nothing afterwards can lose it. [src/mystery-fx.ts](src/mystery-fx.ts) draws the box and the prize pictures. `?mystery=on` puts a box on every delivery. Retune with `node scripts/mystery-balance.mjs`. |
| Title screen: the pizzeria behind the main menu | [src/title-scene.ts](src/title-scene.ts) holds its timing and framing as pure functions. [src/pizzeria.ts](src/pizzeria.ts) builds the shop. [src/main.ts](src/main.ts) decides when it shows and measures the space the menu leaves free, and `setTitle` in [src/world.ts](src/world.ts) draws it and puts the street back exactly. Record it with `node art/menu-concepts/record.mjs --out DIR` after a build. |
| Daily medals and stamps | [src/unlocks.ts](src/unlocks.ts) holds `medalGoals`, `medals` and `stampCount`. Both are derived from the saved daily record, never saved, and [src/progression.ts](src/progression.ts) pays the difference. |
| Courier tickets, ranks and earned items | [src/tickets.ts](src/tickets.ts) holds the ticket table and counting as pure functions. Earned items carry `unlock` in [src/unlocks.ts](src/unlocks.ts), and ownership is derived from the rank or the stamp count, never saved. [src/courier-atlas.ts](src/courier-atlas.ts) draws the helmet colors and the jacket prints, which come from [jackets.py](art/ps1-look/jackets.py). Retune with `node scripts/ticket-balance.mjs`. |
| Road profile, alley, ramps, hazards, boost strips, delivery bay | [src/stage.ts](src/stage.ts) composes section variants in `makeCourse(section, seed)`. Both simulation and rendering consume this data. |
| Keyboard, gamepad, touch, HUD, phase screens, frame loop | [src/main.ts](src/main.ts) feeds steering into the fixed 60 Hz simulation and interpolates for rendering. HUD markup and styles live in [index.html](index.html) and [src/style.css](src/style.css). |
| Session reports and mobile frame budget | [src/session.ts](src/session.ts) collects in-memory playtest events and frame timings. [src/menu.ts](src/menu.ts) exports reports on request. |
| Camera, scooter, scenery, course streaming, crash visuals | [src/world.ts](src/world.ts) builds and draws Babylon.js geometry. [src/wipeout.ts](src/wipeout.ts) animates the crash pieces. [src/flood.ts](src/flood.ts) draws the Flash Flood water, scaffold and debris. [src/helicopter.ts](src/helicopter.ts) draws the helicopter, cable and dropping container. [src/danger-zone.ts](src/danger-zone.ts) draws the red impact zones shared by Helicopter Disaster and Wrecking Ball. |
| Loading: what must be ready before the menu opens | `picturesReady` in [src/world.ts](src/world.ts) waits for the title screen and the first street. [src/shaders.ts](src/shaders.ts) bundles Babylon's shaders: add any new kind of material's shaders there. Load models through `loadModel` in [src/models.ts](src/models.ts), which feeds the LOADING button. A failed load sets `data-load-failed`, in [src/main.ts](src/main.ts) or, if the code itself is missing, [index.html](index.html). |
| Countdown shots and the launch kick | [src/intro-camera.ts](src/intro-camera.ts) holds the shots, timing and skip as pure functions. [src/main.ts](src/main.ts) starts them and [src/world.ts](src/world.ts) blends them into the chase camera. Record them with `node art/countdown-camera/record.mjs --out DIR`. |
| Delivery close-up of the courier | [src/delivery-camera.ts](src/delivery-camera.ts) holds its framing and timing as pure functions. `draw` in [src/world.ts](src/world.ts) blends it into the chase camera and keeps it inside the road. Reduced motion holds it still where the scooter stops. Record it with `scripts/record-delivery.mjs`. |
| Turbo time, sparks, flame, dial ring and whoosh | [src/game.ts](src/game.ts) adds and clears the time (`addTurbo`, `riskTurbo`, `hit`) and keeps it through a delivery (`relaunch`). [src/turbo-feel.ts](src/turbo-feel.ts) holds the shared presentation timing, read by [src/turbo-fx.ts](src/turbo-fx.ts), [src/main.ts](src/main.ts) and [src/audio.ts](src/audio.ts). |
| Sound effects and engine audio | [src/audio.ts](src/audio.ts) synthesizes sound from simulation cues. For new cues, also check the HUD message map in `main.ts`. |

Simulation uses distance along the course and lateral offset from the road center. Keep visible ramps, hazards, and bay markings aligned with the course data used for collisions. When editing course generation, check both section 0 and a later section, including the flat connector where the renderer joins stretches.

Art is clean mid-1990s PlayStation style: chunky, colorful and shaded like pre-rendered CGI, with no flat clip art and no grime. Read [Art direction](art/README.md#art-direction) before making or changing any texture, model or effect. [art/ps1-look/build.py](art/ps1-look/build.py) builds the street textures, pizza and effects from stored sources.

Start art changes with the [game art quick start](art/README.md#quick-start-for-a-3d-asset). It links to the [Windows ComfyUI setup](art/comfyui.md) and the courier, scooter and traffic vehicle examples.

## Adding a mega event

New mega events use these rewards and costs unless the owner decides otherwise. State them in the plan, and list any difference as an open question for the owner:

- **Success:** 300 points through `award` and 15 escape tips, once per course. Add the clear cue to `escapeTips` in [src/tips.ts](src/tips.ts). The build fails without an entry, and [tests/event-tips.test.ts](tests/event-tips.test.ts) plays every event, including prototypes, to check that it pays.
- **Failure:** one wipeout (`WIPEOUT_PENALTY`, 2 seconds), a broken streak and no success reward.

Before finishing, search `src` for an existing event's cues and payload (such as `trainClear` and `course.train`) and handle the new event everywhere they appear. Then follow the [shared integration work and release checks](plans/BRIDGE_OPENING_PLAN.md#shared-integration-for-all-eight-events).

## Adapting a mechanic from gameplay footage

A game name and a mechanic are enough to start. For example, “Study how drifting works in [game] and adapt it for our scooter.” A clip, GIF, timestamp or description of the desired feel is optional.

1. **Watch the reference in motion before designing.** This includes requests about visual style, markers and effects. Start with supplied footage or find gameplay yourself. Review the continuous sequence at normal speed from approach through action and recovery. Stills and contact sheets alone cannot establish motion. Use video analysis with consecutive, timestamped frames if playback is unavailable. Link the source and time range. If you cannot inspect motion, try another source, then ask for an accessible clip and say what remains unknown.
2. **Describe what changes over time.** Separate camera and player movement from animation in the world, HUD and sound. Follow a fixed landmark through several cycles where possible. Check direction, speed, pulse, opacity, loop timing and state transitions. Use slow motion or frame stepping for fast details and verify the source frame rate. Distinguish observations from inferred inputs, physics or timing. Include the trigger, player control, success, failure and recovery.
3. **Propose an adaptation.** Explain what the rider should feel and how it fits automatic acceleration, steering, the delivery clock and existing cues. Give a testable target, such as how quickly the scooter straightens after steering is released. Use original art and audio. For research-only requests, stop here.
4. **Implement when requested.** Follow the entry points above. Keep gameplay deterministic in the 60 Hz simulation and drive Babylon.js presentation from state and cues. Add tests for the trigger, outcome and recovery, including interrupted attempts where relevant.
5. **Record, watch and compare.** Run the applicable [verification steps](#fast-verification). Capture the running game from the player's viewpoint at normal gameplay speed, including the approach, action and aftermath. Review the recording in motion against the reference. Check a fixed view or slow replay if camera movement masks the effect. Tune and re-record after changes.
6. **Show the result in motion.** Include a playable video or looping GIF in the handoff even if the user did not explicitly ask for one. Keep a normal-speed version and label any slow motion or staged setup. Report the seed, delivery, inputs, checks, intentional differences and anything left unverified. If recording or playback fails, disclose the gap.

## Visual and animation complaints

Reproduce the problem in the running game before changing code, and do not call it fixed until the game shows it. Use the `?manualClock` hook ([tests/delivery-overhaul.spec.ts](tests/delivery-overhaul.spec.ts) shows `driveToBay`, `lineUp` and `run`), read `window.riderRig` (what is drawn: rider and scooter rotations) and take screenshots at several times. Check more than one entry, such as lined up and still turning. `Run` fields such as `lateral` and `skid` stay frozen during the delivery beat, so anything drawn from them must go through `beatSettle` / `riderLean` in [src/rider-poses.ts](src/rider-poses.ts).

## Versioning

When preparing a release, review the changes since the last version tag. While the game is at `0.x`, use a minor bump for new player-facing features and a patch bump for fixes and polish.

Run `npm version <version> --no-git-tag-version` to update both package files. The game reads its displayed version from `package.json`. After verification, commit the bump, create an annotated `v<version>` tag on that commit, and push the commit and tag together.

## Fast verification

- Use Node.js 24 as in CI. Install dependencies with `npm ci`.
- Start with `npm test` for gameplay changes. It runs TypeScript directly with Node, needs no browser, and prints both route timings. The `advance` and `drive` helpers in [tests/game.test.ts](tests/game.test.ts) show how to step a run or complete a route.
- Browser tests about the HUD, delivery, tips, combos or effects drive recorded courses, so generation changes cannot move their road: call `openRecorded(page, name)` from [tests/support/courses.ts](tests/support/courses.ts) before `goto` (`playRecorded(name)` in Node). Add a recording to `RECORDINGS` and run `npm run test:record`, which never replaces an existing file. Tests about generation, or about one event's appearance, keep generated courses. A new `Course` field must be optional for the game, or `tests/course-fixture.test.ts` fails.
- Route tests take seeds from [tests/support/find-seed.ts](tests/support/find-seed.ts): a known seed first, then a search if a layout change broke it. Saved hashes live in `tests/golden/`; after an intended simulation or layout change run `npm run test:golden` and review the diff. Keep each test file under about 20 s, and split a longer sweep across files, which Node runs in parallel.
- Run `npm run build` for type checking and the production bundle. GitHub Pages serves `dist/` under a repo subpath, so Vite uses relative asset URLs.
- For rendering, HUD, or input changes, use `npm run test:e2e`. Playwright builds and serves the production game on port 4173. Install Chromium and Firefox first with `npx playwright install chromium firefox` if needed. Chromium runs every spec; Firefox runs only `browser.spec.ts` and `portal.spec.ts` (rendering, input, audio, storage and embedding). On Windows, Chromium renders on the GPU with four workers (about 2.5 minutes). Elsewhere, or with `E2E_SOFTWARE=1`, it renders in software with one worker, because parallel software WebGL makes real-time waits time out.

[README.md](README.md) covers controls and the intended feel. [TECH_STACK.md](TECH_STACK.md) records the prototype design.
