# First playable checklist

The [v1.0 roadmap](V1_ROADMAP.md) tracks the commercial release. Use the pending playtests below as the first round of validation.

- [x] Build the browser game with Babylon.js, TypeScript, Vite, WebGL 2, and locally bundled fonts.
- [x] Implement the fixed-step scooter controller, boost, collision response, steering-only keyboard, gamepad, and touch input, and chase camera.
- [x] Build Market Mile with a main street, faster market alley, scripted traffic, boost strips, and a golden delivery zone.
- [x] Add seven ramps, jump clearance, height-based landing boosts, breakable crates, and tighter traffic spacing.
- [x] Implement delivery, timeouts, overshoot recovery, medals, and one-input restart.
- [x] Add original low-poly art, a pixelated 3D view, a full-resolution HUD, and synthesized audio cues.
- [x] Add deterministic simulation tests and production browser tests.
- [x] Document local hosting and future GitHub Pages deployment.

## Pending playtesting

Use **Records → Save session report** after returning to the main menu and before reloading. Ask permission before keeping a tester's file. Keep reports outside Git. Label the test device and graphics mode separately. Compare the truck, collapse, cargo, gates and connector frame buckets. Record any resolution drop, confusing prompt or unexpected contact with the delivery number and seed. [Report details](README.md#local-playtest-report).

- [ ] Ask five first-time players to do three attempts each. Record finish times, route choices, contacts, missed deliveries, restarts, and where players first got confused.
- [ ] After the attempts, ask what built and broke the Pizza on Fire chain. Aim for four of five to explain both without coaching.
- [ ] Tune the largest handling or readability issue first and repeat the same test. Aim for four of five players to finish by their third attempt without coaching.
- [ ] Measure frame pacing at a 1080p browser viewport on a representative desktop with a hardware-accelerated browser. Target 60 FPS.
- [ ] Verify the game with physical controllers from at least two standard-mapped controller families.
- [ ] Publish and verify the Pages build after the repository and hosting are ready.
