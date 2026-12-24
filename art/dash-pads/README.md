# Dash pad artwork

[Oven Rush](ovenfixed.gif) is the production design. The checkerboard rails and two white chevrons stay fixed as the warm colors move forward. The [riding view](ovenride.mp4) uses the regular camera. The [market alley recording](alley.mp4) starts on delivery 1 of seed 3 at 354 m with an offset of 10.1 m. Ride straight, then steer left from 468 to 500 m to catch the landing pad and merge.

Run `node art/dash-pads/bake.mjs` from the repository root with Playwright Chromium installed. It draws the 24 frames of the one-second loop and the contact frame into a 5 × 5 sheet. Each frame is 128 × 128 pixels. The game loads [the sheet](../../src/assets/oven-rush.png) once and selects frames using shift time. Reduced motion uses the first frame throughout.

The same command bakes the road panels from [road-panels.js](road-panels.js) into [ps1-look/sources/base](../ps1-look/sources/base/road-panels.png). Then run `python art/ps1-look/build.py road-panels`, which repaints the arrows, adds the pizza and writes [the shipped file](../../src/assets/road-panels.png). Each ramp face uses a full arrow. The fast lane repeats a teal chevron pattern every eight meters. Keep the eight columns in the order defined by `roadPanels` in [city.ts](../../src/city.ts).

Run `node art/capture-markers.mjs` with FFmpeg on the path to refresh the production clips. The capture build starts at the approach, steps the simulation at 60 Hz and records every second frame. It suppresses unrelated callouts from skipped road sections. The close-ups use a fixed camera.

[Turbo Tread](turbofixed.gif) and its [riding view](turboride.mp4) are archived concept studies. The alternate belt animation stays in the art directory.
