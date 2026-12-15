# Dash pad artwork

[Oven Rush](ovenfixed.gif) is the production design. The checkerboard rails and two white chevrons stay fixed as the warm colors move forward. The [riding view](ovenride.mp4) uses the regular camera. The [market alley recording](alley.mp4) starts on delivery 1 of seed 3 at 358 m with an offset of 10.6 m and no steering. The pad follows the slope through the jump approach.

Run `node art/dash-pads/bake.mjs` from the repository root with Playwright Chromium installed. It draws the 24 frames of the one-second loop and the contact frame into a 5 × 5 sheet. Each frame is 128 × 128 pixels. The game loads [the sheet](../../src/assets/oven-rush.png) once and selects frames using shift time. Reduced motion uses the first frame throughout.

Run `node art/capture-markers.mjs` with FFmpeg on the path to refresh the production clips. The capture build starts at the approach, steps the simulation at 60 Hz and records every second frame. It suppresses unrelated callouts from skipped road sections. The close-ups use a fixed camera.

[Turbo Tread](turbofixed.gif) and its [riding view](turboride.mp4) are archived concept studies. The alternate belt animation stays in the art directory.
