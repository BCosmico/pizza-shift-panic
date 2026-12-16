<!-- project-plans:summary -->
## Project plans

2 open · 1 closed. 001 P1 in-progress, 002 P1 in-progress
Start with [the index](plans/README.md) and the relevant plan’s “Resume here”.
Skip history unless needed. Before finishing or pausing, refresh changed handoffs,
index and both summaries together. Run project-plans audit.
<!-- /project-plans:summary -->

# Pizza Panic Shift

Single-player browser arcade game. The scooter drives automatically and the player steers. Each delivery stitches together road sections drawn from the shift seed and delivery number, starting with delivery one. Each delivery has exactly one mega event (truck, Street Collapse, Flash Flood or Helicopter Disaster), chosen at random from the shift seed and never the same kind as the previous delivery. Each course has a fresh clock and a running score. The clock starts at 32 seconds and drops by one second per course to a minimum of 29 seconds. Wipeouts cost time. The narrow gold bay alternates sides. Lining up triggers automatic braking, while missing it costs time and resets the approach if time remains.

## Where to start

Read the [game syntax guide](docs/development/game-syntax.md) for the variant IDs, coordinate conventions, and simulation and rendering boundaries.

For work toward the first commercial release, use the [v1.0 checklist and implementation notes](plans/001-v1-roadmap.md). Update the relevant task IDs with verification evidence as work lands.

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

## Documentation

Keep the documentation index in [README.md](README.md#documentation) up to date. Use lowercase filenames with hyphens for new guides under `docs/`.

- Track roadmaps, feature plans and playtest checklists in the [plan index](plans/README.md). Use the project-plans skill for numbered files and handoffs.
- Put architecture, terminology and technical conventions in [development](docs/development/).
- Put platform integration and release requirements in [publishing](docs/publishing/).
- Put licensing inventories and verification notes in [rights](docs/rights/).
- Keep asset workflows and credits beside their assets in [art](art/).

## Adapting a mechanic from gameplay footage

A game name and a mechanic are enough to start. For example, “Study how drifting works in [game] and adapt it for our scooter.” A clip, GIF, timestamp or description of the desired feel is optional.

1. **Watch the reference in motion before designing.** This includes requests about visual style, markers and effects. Start with supplied footage or find gameplay yourself. Review the continuous sequence at normal speed from approach through action and recovery. Stills and contact sheets alone cannot establish motion. Use video analysis with consecutive, timestamped frames if playback is unavailable. Link the source and time range. If you cannot inspect motion, try another source, then ask for an accessible clip and say what remains unknown.
2. **Describe what changes over time.** Separate camera and player movement from animation in the world, HUD and sound. Follow a fixed landmark through several cycles where possible. Check direction, speed, pulse, opacity, loop timing and state transitions. Use slow motion or frame stepping for fast details and verify the source frame rate. Distinguish observations from inferred inputs, physics or timing. Include the trigger, player control, success, failure and recovery.
3. **Propose an adaptation.** Explain what the rider should feel and how it fits automatic acceleration, steering, the delivery clock and existing cues. Give a testable target, such as how quickly the scooter straightens after steering is released. Use original art and audio. For research-only requests, stop here.
4. **Implement when requested.** Follow the entry points above. Keep gameplay deterministic in the 60 Hz simulation and drive Babylon.js presentation from state and cues. Add tests for the trigger, outcome and recovery, including interrupted attempts where relevant.
5. **Record, watch and compare.** Run the applicable [verification steps](#fast-verification). Capture the running game from the player's viewpoint at normal gameplay speed, including the approach, action and aftermath. Review the recording in motion against the reference. Check a fixed view or slow replay if camera movement masks the effect. Tune and re-record after changes.
6. **Show the result in motion.** Include a playable video or looping GIF in the handoff even if the user did not explicitly ask for one. Keep a normal-speed version and label any slow motion or staged setup. Report the seed, delivery, inputs, checks, intentional differences and anything left unverified. If recording or playback fails, disclose the gap.

## Versioning

When preparing a release, review the changes since the last version tag. While the game is at `0.x`, use a minor bump for new player-facing features and a patch bump for fixes and polish.

Run `npm version <version> --no-git-tag-version` to update both package files. The game reads its displayed version from `package.json`. After verification, commit the bump, create an annotated `v<version>` tag on that commit, and push the commit and tag together.

## Fast verification

- Use Node.js 24 as in CI. Install dependencies with `npm ci`.
- Start with `npm test` for gameplay changes. It runs TypeScript directly with Node, needs no browser, and prints both route timings. The `advance` and `drive` helpers in [tests/game.test.ts](tests/game.test.ts) show how to step a run or complete a route.
- Run `npm run build` for type checking and the production bundle. GitHub Pages serves `dist/` under a repo subpath, so Vite uses relative asset URLs.
- For rendering, HUD, or input changes, use `npm run test:e2e`. Playwright builds and serves the production game on port 4173. Install Chromium and Firefox first with `npx playwright install chromium firefox` if needed. The complete delivery and course transition test runs in Chromium. Firefox can time out intermittently when the suite runs in parallel under load (seen at v0.20.1: 3 to 5 failures that passed alone). For a reliable result, run `npx playwright test --workers=1`, which takes about four minutes.

[README.md](README.md) covers controls and the intended feel. [002-first-playable.md](plans/002-first-playable.md) tracks playtesting, and [tech-stack.md](docs/development/tech-stack.md) records the prototype design.
