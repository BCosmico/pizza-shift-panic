# Pizza Panic Shift

Single-player browser arcade game. The scooter drives automatically and the player steers. Each delivery stitches together road sections drawn from the shift seed and delivery number, starting with delivery one. Each delivery has exactly one mega event (truck, Street Collapse, Flash Flood or Helicopter Disaster), chosen at random from the shift seed and never the same kind as the previous delivery. Each course has a fresh clock and a running score. The clock starts at 32 seconds and drops by one second per course to a minimum of 29 seconds. Wipeouts cost time. The narrow gold bay alternates sides. Lining up triggers automatic braking, while missing it costs time and resets the approach if time remains.

## Where to start

Read the [game syntax guide](GAME_SYNTAX.md) for the variant IDs, coordinate conventions, and simulation and rendering boundaries.

For work toward the first commercial release, use the [v1.0 checklist and implementation notes](V1_ROADMAP.md). Update the relevant task IDs with verification evidence as work lands.

| Change | Entry point |
| --- | --- |
| Handling, jump and landing boost, collisions, scoring, delivery and retry | [src/game.ts](src/game.ts) owns the mutable `Run` and the browser-independent `createRun` / `step` API. |
| Records, tips, achievements and results | [src/progression.ts](src/progression.ts) processes each cue once and saves the profile. [src/results.ts](src/results.ts) reads the shift snapshot. Keep rewards out of rendering. |
| Garage, paints and daily routes | [src/menu.ts](src/menu.ts) handles menu navigation. [src/unlocks.ts](src/unlocks.ts) defines paint prices and daily seeds. Save purchases and daily rewards through [src/progression.ts](src/progression.ts). |
| Road profile, alley, ramps, hazards, boost strips, delivery bay | [src/stage.ts](src/stage.ts) composes section variants in `makeCourse(section, seed)`. Both simulation and rendering consume this data. |
| Keyboard, gamepad, touch, HUD, phase screens, frame loop | [src/main.ts](src/main.ts) feeds steering into the fixed 60 Hz simulation and interpolates for rendering. HUD markup and styles live in [index.html](index.html) and [src/style.css](src/style.css). |
| Session reports and mobile frame budget | [src/session.ts](src/session.ts) collects in-memory playtest events and frame timings. [src/menu.ts](src/menu.ts) exports reports on request. |
| Camera, scooter, scenery, course streaming, crash visuals | [src/world.ts](src/world.ts) builds and draws Babylon.js geometry. [src/wipeout.ts](src/wipeout.ts) animates the crash pieces. [src/flood.ts](src/flood.ts) draws the Flash Flood water, scaffold and debris. [src/helicopter.ts](src/helicopter.ts) draws the helicopter, cable and dropping container. |
| Sound effects and engine audio | [src/audio.ts](src/audio.ts) synthesizes sound from simulation cues. For new cues, also check the HUD message map in `main.ts`. |

Simulation uses distance along the course and lateral offset from the road center. Keep visible ramps, hazards, and bay markings aligned with the course data used for collisions. When editing course generation, check both section 0 and a later section, including the flat connector where the renderer joins stretches.

Start art changes with the [game art quick start](art/README.md#quick-start-for-a-3d-asset). It links to the [Windows ComfyUI setup](art/comfyui.md) and the courier, scooter and traffic vehicle examples.

## Versioning

When preparing a release, review the changes since the last version tag. While the game is at `0.x`, use a minor bump for new player-facing features and a patch bump for fixes and polish.

Run `npm version <version> --no-git-tag-version` to update both package files. The game reads its displayed version from `package.json`. After verification, commit the bump, create an annotated `v<version>` tag on that commit, and push the commit and tag together.

## Fast verification

- Use Node.js 24 as in CI. Install dependencies with `npm ci`.
- Start with `npm test` for gameplay changes. It runs TypeScript directly with Node, needs no browser, and prints both route timings. The `advance` and `drive` helpers in [tests/game.test.ts](tests/game.test.ts) show how to step a run or complete a route.
- Run `npm run build` for type checking and the production bundle. GitHub Pages serves `dist/` under a repo subpath, so Vite uses relative asset URLs.
- For rendering, HUD, or input changes, use `npm run test:e2e`. Playwright builds and serves the production game on port 4173. Install Chromium and Firefox first with `npx playwright install chromium firefox` if needed. The complete delivery and course transition test runs in Chromium. Firefox can time out intermittently when the suite runs in parallel under load (seen at v0.20.1: 3 to 5 failures that passed alone). For a reliable result, run `npx playwright test --workers=1`, which takes about four minutes.

[README.md](README.md) covers controls and the intended feel. [TASKS.md](TASKS.md) tracks playtesting, and [TECH_STACK.md](TECH_STACK.md) records the prototype design.
