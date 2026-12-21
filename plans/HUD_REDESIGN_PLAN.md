# Arcade HUD redesign plan (target v0.25.0, roadmap task P6)

Status: released in v0.25.0 (Option 2, cabinet cluster). Plan below is the original; boost meter, ghost digits and the "Time left" wording were dropped during review. Last updated 2026-12-18.

## Goal

Make the in-run HUD read like a late-1990s arcade cabinet: chunky framed readouts, a segmented fuel-style gauge, a big speedometer and a hot low-time state. The player must read time, score, speed, delivery progress and boost at a glance at driving speed, on desktop and phones. No gameplay, scoring or simulation change.

## Current state

- Markup: `#hud` in [index.html](../index.html) (`.hud-top` Time left / messages / Score, `.hud-bottom` speed + two `<progress>` gauges, `#delivery-tally`).
- Styles: HUD block in [src/style.css](../src/style.css) (about lines 187 to 235). Plain text on the 3D view, thin-border `<progress>` bars.
- Updates: [src/main.ts](../src/main.ts) writes ids `clock`, `score`, `speed`, `progress`, `remaining`, `boost`, `boost-state`, `callout`, `route`, `coach`, `milestone`. The `.shade` outline is kept in sync by a MutationObserver there.
- Pixel scale tokens `--p`, `--ps`, `--pb` and the `Pizza Pixel` fonts are documented in [art/effects/README.md](../art/effects/README.md).

## Design direction

1. **Framed readout plates.** Time and Score sit in dark, 1 px (pixel-scale) bordered plates with a colored header strip, in the cabinet palette (`--ink`, `--gold`, `--heat`, `--mint`, `--cream`). Digits use Pizza Pixel 20/25, tabular, with ghost "8" digits behind the live value for the LED look.
2. **Time urgency.** Below 10 s the Time plate flips to `--heat` and blinks at a steady 2 Hz. Under `prefers-reduced-motion` it stays solid red with no blink. Ties into the existing low-time music cue; no new audio needed.
3. **Segmented gauges.** Replace `<progress>` visuals with 20 stepped segments. Delivery is gold with a small scooter marker. Boost is mint and flashes when full. Keep the native `<progress>` elements (hidden visually, still exposed to assistive tech) so `main.ts` value writes and tests keep working.
4. **Speedometer.** Larger KM/H number inside a half-dial or bracketed plate bottom-left. No needle physics; number plus a segmented arc driven by speed / max speed.
5. **Pixel icons.** Clock, pizza (score) and bolt (boost) icons from the effects atlas where a cell fits; otherwise new 16 px icons added to `build_effects.py` so the atlas stays regenerable.
6. **Messages unchanged in role.** Callout, route, coach and milestone keep their positions and stamp animation; they gain only a shared plate/outline style so they match.
7. **Delivery tally** gets the same plate frame so the results beat matches the HUD.

Keep the HUD out of the road: top plates under about 14% of height and bottom cluster above the steer buttons, as now, in portrait (360 px scale) and landscape (480 px scale).

## Workflow (existing graphic pipeline)

Follow the HUD, menus or icons row of [art/README.md](../art/README.md#2-choose-the-simplest-authoring-path): HTML and CSS for layout, raster only where an icon needs it.

1. **Concept options (ComfyUI, required).** Use the [ComfyUI quick start](../art/comfyui.md) (saved Z-Image-Turbo text-only graph, 8 steps, CFG 1) to explore five HUD directions internally (A to E below), then show the owner only the **two strongest as concept options** to choose between. Each option is shown as a gameplay-style mock frame (landscape 16:9 and a portrait crop) beside a screenshot of the current HUD. Inspiration is arcade and PSX-era racers; take cues from them and design original art, no copied logos, fonts or layouts:
   - **A · Crash Team Racing:** chunky rounded plates, saturated cartoon colors, bold outlined numerals, item-slot style boost box.
   - **B · Mario Kart:** playful bubbly numerals, lap-style progress strip, bright primary colors, pop-in stamped callouts.
   - **C · Crazy Taxi:** big countdown timer top-center in loud yellow/orange with the fare/score as a large dollar-style counter, arrow-forward guidance, minimal frames over the road.
   - **D · Moto Racer:** sporty cabinet instrument cluster, bottom-left speedometer dial with rev-style arc, sharp angled plates, cool blue/orange.
   - **E · Blend:** the strongest elements of the above in the game's own palette (`--ink`, `--gold`, `--heat`, `--mint`, `--cream`) and Pizza Pixel lettering.
   Prompt for HUD purpose, layout slots (time, score, speed, delivery progress, boost), view and the details that must read at 480 px wide. Use fixed seeds and generate 2 to 3 variants per direction, then shortlist one image per direction. Save the shortlisted PNGs, API graphs, prompts, seeds and settings in a new `art/hud/concepts/` (naming `hud-<direction>-<seed>.png`) with a README index, next to the `fx-*` and `lettering-*` concepts in [art/city/concepts](../art/city/concepts). Curate the shortlist to two and build a single comparison sheet (`art/hud/concepts/options.png`, two options side by side) to show the owner; keep the rest under `all/`. Concepts are reference only; all numerals and labels are set in the game font by hand. **Approval gate:** the owner picks a direction (or a mix) before any HUD markup or CSS changes.
2. **Icons and fonts.** Add any new icons to [art/effects/build_effects.py](../art/effects/build_effects.py) and rebuild `effects-atlas.png`, then copy to `src/assets/effects.png`. If new glyphs are needed (for example a segment block), extend [build_font.py](../art/effects/build_font.py) and rebuild the woff2 files. Check the result in [motion-preview.html](../art/effects/motion-preview.html).
3. **Markup and CSS.** Edit `#hud` in `index.html` and the HUD block in `style.css`. Keep every existing element id and the `.shade` convention. Size in `--p` units so it scales with the pixel grid.
4. **Wiring.** In `main.ts` add only presentation hooks: a `data-low` attribute on the clock when under 10 s, a `data-full` attribute on boost, and segment fill via a CSS custom property set next to the existing `progress.value` writes. No simulation reads change.
5. **Rights.** Generated art that ships goes through [RIGHTS.md](../RIGHTS.md); record any new asset and font change.

## Work breakdown

| Step | Task | Output | Verification |
| --- | --- | --- | --- |
| 1 | Capture baseline HUD frames (menu-free run, portrait and landscape, delivery phase, low time) | `art/hud/baseline/*.png` | Frames viewable |
| 2 | ComfyUI exploration of five directions (CTR, Mario Kart, Crazy Taxi, Moto Racer, blend), curated to two options plus a comparison sheet | `art/hud/concepts/` with graphs, prompts, seeds, README, `options.png` (2 options) | **Owner picks one of two** |
| 3 | Icons, atlas and font changes if needed | updated atlas, `src/assets/effects.png`, fonts | motion-preview check |
| 4 | Markup, CSS plates, segmented gauges, speedometer | edited `index.html`, `style.css` | `npm run build` |
| 5 | Presentation hooks for low time and boost full | small `main.ts` change | unit-free; covered by e2e |
| 6 | Reduced motion and accessibility | no-blink fallback, `progress` still exposed, contrast of text on plates at least 4.5:1 | manual plus Playwright |
| 7 | Layout matrix | 360x640, 390x844, 820x1180, 1280x720, 1920x1080, short landscape (max-height 420) | screenshots reviewed in motion |
| 8 | E2E and regression | updated selectors in `tests/browser.spec.ts` and `tests/results.spec.ts` if affected; new HUD low-time and boost-full assertions | `npm test`, `npm run build`, `npx playwright test --workers=1` |
| 9 | Record normal-speed gameplay clip (seed, delivery number, inputs noted) including low time, boost full, bay approach, delivery tally | video or GIF in handoff | reviewed in motion |
| 10 | Release | `npm version 0.25.0 --no-git-tag-version`, roadmap P6 evidence row, commit, annotated `v0.25.0` tag, push | owner go-ahead |

## Acceptance

- Time, score, speed, delivery progress and boost are each readable at 480 px and 360 px logical widths without covering the road center, ramps or bay.
- Low-time state is distinct from normal without color alone (blink or shape) and has a no-motion equivalent.
- All existing HUD ids and the `<progress>` accessibility semantics remain; `npm test`, `npm run build` and the e2e suite pass with `--workers=1`.
- No measurable frame regression: compare the session report frame buckets before and after on the same seed (HUD is DOM, so expect none; confirm on a phone).
- Touch controls, safe-area insets, pause and portal behavior are unchanged.

## Risks and decisions

- **Phone frame cost.** Many DOM segments can cost style recalculation. Draw segments with one `repeating-linear-gradient` and a custom property rather than 20 elements. Measure.
- **Pixel font coverage.** Segment or icon glyphs may need a font rebuild; prefer CSS gradients first.
- **Concept drift.** AI concepts are references only, so lettering stays in Pizza Pixel (rights and legibility).
- **Open decision for the owner:** keep the masthead (wordmark, Sound, Restart) as is, or fold it into the cabinet bezel? Plan assumes unchanged.
- Reversibility: change is CSS and markup only; revert the commit to restore the old HUD.

## Next action

Run step 1 (baseline frames) and step 2 (concepts), then stop for approval before building.
