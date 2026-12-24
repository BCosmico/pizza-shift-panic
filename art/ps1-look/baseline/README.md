# PS1 look: baseline capture

The "before" look of the game, captured with `art/ps1-look/capture.mjs`.

- Build: the frozen pre-change build (v0.44.0 plus the train marker removal). Never rebuilt from the current tree.
- Stills: 82 JPEGs, resaved at q68, 1280x720 (portrait views 780x1688). Each image is named after its view; `manifest.json` lists seed, section, tick, distance, camera, district, weather, event, sync check and draw calls per view.

## Run it

```
node art/ps1-look/capture.mjs <dist folder> art/ps1-look/baseline          # stills
node art/ps1-look/capture.mjs <dist folder> <out folder> --measure         # frame and draw-call numbers, run alone
node art/ps1-look/capture.mjs --diff <folder A> <folder B>                 # repeat-run pixel diff
node art/ps1-look/capture.mjs --grid <folder> <out.jpg> [names]            # contact sheet for review
node art/ps1-look/capture.mjs --sheet <before> <after> <out.jpg> [names]   # before/after sheet
```

Each ride is planned in Node with the same steering as `working/cap2.mjs`, then replayed in the browser on the manual clock. Every view checks that the browser's state matches the plan (`syncOk`).

## Repeatability

A second full stills run (`--diff`): 8 of 75 views are byte-identical. The other 67 differ by a small amount, mostly below 0.3 mean channel difference. Largest: `title-portrait` (mean 0.82, 1.8% of pixels changed by more than 16 levels), then `pier-close`, `food-cart-close` and `ramp-truck-759` at about 0.4 to 0.5%. Expect small noise in before/after comparisons, about 0.2 to 0.5% of pixels on rendered views.

## Measurements (`measurements.json` = pass 1, `measurements-run2.json` = pass 2)

- Renderer: `ANGLE (Intel, Intel(R) UHD Graphics) Direct3D11`. **The browser draws on the integrated Intel GPU, not the RTX 2080 Super that the `nvidia-smi` idle check reads.** The GPU idle check therefore did not cover the device under test.
- Draw calls per frame (WebGL) are stable: 80 to 109 across the nine chase views, same in both passes.
- Frame median is about 16.6 ms on every view in both passes (60 Hz cap). The 95th percentile is 18 to 21 ms.
- Real-time ride (Retro, portrait, 4x CPU throttle, to 900 m): not stable. Downtown seed median is 16.7 to 50 ms and the share of frames over 34 ms ranges from 2% to 66%. Market seed median is 16.7 or 33.3 ms. These runs shared the machine with other developers' Node test runs, so treat them as noisy and do not use them as a before/after number yet.
- Dist (`base-dist`): 8,159,727 bytes in 139 files, of which 334,175 bytes are images.

The frame numbers here are capped at 60 Hz. For a before and after comparison use [perf.mjs](../perf.mjs), as in [Review A](../review-a/README.md).

## Known gaps

- `downtown-night` is not in the measurement set: in both passes its frame measurement hung in the page with no error. It is captured as a still.
- Not covered by any view: a bus or tour-bus pullout, the beach hotel, the train tunnel connector, a dedicated port container or warehouse-door close-up, and a second jacket or paint in the garage.
- Weak views (the scene shows but the subject is hard to read): `event-bridge-opening` (no bridge visible), `event-street-collapse` (the collapse is not visible), `event-helicopter` (helicopter not visible), `gap-street-collapse` (no visible gap), `gap-rail-crossing` (no rail), `ground-section0` and `ground-seam-section1` (mostly sky and dark ground), `ramp-underpass-316` and `ramp-truck-759` (ramp hard to read), `barricade-approach` (barricade small at distance). The `barricade-close`, `pier-side`, `land-*` and `train-depots` views show those subjects clearly.
