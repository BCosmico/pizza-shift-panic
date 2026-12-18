# Current in-run HUD baseline

Screenshots of the in-run HUD in build **v0.24.3** (`package.json` version at capture time), taken with `capture-hud.mjs` in this folder. Use them to compare against upcoming HUD concepts.

All files are full-page PNGs at 1x device scale, Sharp graphics (the default), reduced motion, shift seed 448778 (truck, then Flash Flood, the same shift as `tests/browser.spec.ts`).

| File | Viewport | State |
| --- | --- | --- |
| `1280x720-mid-drive.png` | 1280x720 | Mid-drive at 470 m, approaching the pizza ramp, all readouts visible |
| `1280x720-low-time.png` | 1280x720 | Low time, clock at 3.0 s, straight steering |
| `1280x720-tally.png` | 1280x720 | Delivery tally after the pizza bay |
| `1920x1080-mid-drive.png` | 1920x1080 | Mid-drive (as above) |
| `1920x1080-low-time.png` | 1920x1080 | Low time (as above) |
| `1920x1080-tally.png` | 1920x1080 | Delivery tally |
| `390x844-mid-drive.png` | 390x844 (portrait) | Mid-drive |
| `390x844-low-time.png` | 390x844 (portrait) | Low time |
| `390x844-tally.png` | 390x844 (portrait) | Delivery tally |
| `360x640-mid-drive.png` | 360x640 (portrait) | Mid-drive |
| `360x640-low-time.png` | 360x640 (portrait) | Low time |
| `360x640-tally.png` | 360x640 (portrait) | Delivery tally |
| `844x390-mid-drive.png` | 844x390 (short landscape) | Mid-drive |
| `844x390-low-time.png` | 844x390 (short landscape) | Low time |
| `844x390-tally.png` | 844x390 (short landscape) | Delivery tally |

## How the states are reached

The page is loaded with `?manualClock`, so the simulation advances only through `stepSimulation` calls.

- **mid-drive**: countdown (152 steps), then the scripted route to 470 m.
- **low-time**: countdown, then straight steering in 60-step chunks until the `#clock` readout reads 3.0 s or less. The run is still in the `run` phase.
- **tally**: the full scripted route through the pizza bay (lined up with `lineUp`-style steering), then 220 steps so the tally reads complete (`#delivery-tally` visible).

No state was skipped in the final run. The run logged no page errors.

## Regenerate

Run from the repo root (`C:\Projects\pizza-shift-panic`). Node 24 is required. Run `npm ci` only if `node_modules` is missing.

```
npm ci                                   # only if node_modules is missing
npm run build
npx vite preview --port 4173 --strictPort   # leave running in the background
node art/hud/baseline/capture-hud.mjs http://localhost:4173 art/hud/baseline
```

Stop the preview server afterwards. Only one viewport can be captured with `ONLY=1280x720` set in the environment before the `node` command.

Chromium must be installed for Playwright. If it is missing, run `npx playwright install chromium`.

The script depends on the `?manualClock` test hook in `src/main.ts`. If that hook changes, the step counts in `capture-hud.mjs` will need updating.
