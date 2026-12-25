# Rights inventory (C4)

Review date: 2026-12-15. Scope: repository evidence only. No external license pages, sound pages, model cards or CrazyGames terms were fetched, so anything that depends on them is marked UNCLEAR. "Repo claim" means the repo states the term but the source was not checked. This document is not legal advice.

Status key: **Verified** = checked against a file in the repo or in `node_modules`. **Repo claim** = stated in the repo, source not checked. **UNCLEAR** = not determinable from the repo.

## Project licence

| Item | Evidence | Finding |
| --- | --- | --- |
| Proprietary notice | [LICENSE](LICENSE) | Copyright (c) 2026 BCosmico, all rights reserved. Play is for personal, non-commercial use. Copying, redistribution, sublicensing and sale need prior written permission. |
| Commercial conflict | [LICENSE](LICENSE), [V1_ROADMAP.md](V1_ROADMAP.md) C4, C7 | The notice does not grant a portal the right to host or redistribute the build. A written grant from BCosmico is needed before a CrazyGames submission (see flag 1). |

## Inventory

| # | Asset or library | Origin (as recorded) | Repo paths | Applicable licence or terms | Commercial use | Required attribution and where shipped | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Game source, docs, Blender and build scripts | Original, BCosmico | `src/`, `tests/`, `art/**/*.py`, `art/**/*.mjs`, `*.md` | [LICENSE](LICENSE) | Needs written permission (flag 1) | Notice in `licenses.txt` via [vite.config.ts](vite.config.ts) | Verified |
| 2 | `@babylonjs/core` 9.39.0 (prod) | npm | [package-lock.json](package-lock.json), `node_modules/@babylonjs/core/package.json:35` | Apache-2.0 | Permitted | `NOTICE.md` and `license.md` are in `licenses.txt`, which [vite.config.ts](vite.config.ts) emits | Verified |
| 3 | `@babylonjs/loaders` 9.39.0 (prod) | npm | `node_modules/@babylonjs/loaders/package.json:37`, imported in [src/world.ts](src/world.ts) line 12 | Apache-2.0; `license.md` exists in the package | Permitted | Not in `licenses.txt` (flag 2) | Verified (licence), attribution gap |
| 4 | `babylonjs-gltf2interface` 9.39.0 (prod, transitive) | npm | [package-lock.json](package-lock.json) | Apache-2.0 per lock metadata | Permitted | Not in `licenses.txt`; package NOTICE not checked (flag 2) | Partly verified |
| 5 | Other npm packages, dev only: `@playwright/test`, `playwright`, `playwright-core`, `typescript`, `vite`, `rolldown`, `lightningcss` (MPL-2.0), `zzfx`, and their transitive packages | npm, [package-lock.json](package-lock.json) | `node_modules/*/package.json` | Apache-2.0, MIT, ISC, BSD-3-Clause, MPL-2.0 (lightningcss, dev build tool) | Not shipped | None needed in the game | Verified (licences read from `node_modules`). A scratch `vite build` output contains no `zzfx` or Playwright strings. |
| 6 | Jersey pixel fonts (Soft Type Project) | Soft Type Jersey, [art/effects/fonts/OFL.txt](art/effects/fonts/OFL.txt) | `art/effects/fonts/Jersey{10,15,20,25}-Regular.ttf` | SIL OFL 1.1. OFL.txt declares no Reserved Font Name. | Permitted with the licence attached | Full OFL text is in `licenses.txt`, which [vite.config.ts](vite.config.ts) builds from `art/effects/fonts/OFL.txt` | Verified |
| 7 | Pizza Pixel woff2 fonts (derived) | Generated from item 6 by [build_font.py](art/effects/build_font.py), which adds arrow and diamond glyphs and renames the family | `src/assets/fonts/pizza-pixel-{10,15,20,25}.woff2`, [src/style.css](src/style.css) lines 1–4 | OFL 1.1 as a modified version. The new name avoids "Jersey". | Permitted | Covered by OFL attachment in `licenses.txt` | Verified |
| 8 | Freesound horn and tire recordings | Freesound: DeVern #349922 "Car Horn Honk.wav", markuse #272203 "ZUR_pfx_Truck_Horns_different_MS.wav", RutgerMuller #104026 "Tires Squeaking.aif" | `art/audio/car-349922.mp3`, `art/audio/truck-272203.mp3`, `art/audio/tires-104026.mp3`, [render.mjs](art/audio/render.mjs) lines 31, 86–88; rendered into `src/assets/audio/effects.flac` | Repo claim: CC0 1.0 on each sound page ([art/audio/README.md](art/audio/README.md) Freesound table). Not checked on freesound.org. | Permitted under CC0 if the claim holds | Credits in art/audio/README.md. Not shipped as separate files; they are baked into effects.flac. | Repo claim (flag 4) |
| 9 | ZzFX-synthesized effects | Original synthesis, ZzFX 1.4.0 (MIT) | [sounds.mjs](art/audio/sounds.mjs), `node_modules/zzfx/package.json` (MIT) | MIT for the tool. Output is original. | Permitted | No attribution needed for ZzFX output. ZzFX is dev-only and not bundled. | Verified |
| 10 | Menu and driving music (`src/assets/audio/music.mp3`) | Local ACE-Step 1.5 Turbo generation, seeds 1250 (Market) and 9132 (Redline), with percussion from [score.mjs](art/audio/score.mjs) | `art/audio/market-1250.flac`, `art/audio/redline-9132.flac`, [market.api.json](art/audio/market.api.json), [redline.api.json](art/audio/redline.api.json), [render.mjs](art/audio/render.mjs) | Checkpoint `ace_step_1.5_turbo_aio.safetensors`: art/audio/README.md says the Comfy-Org repo is Apache 2.0. Not checked. Output terms: no statement in the repo. | UNCLEAR (flag 3) | None documented | Repo claim / UNCLEAR |
| 11 | Shipped sound clips (`clips.json`, `effects.flac`) | Mix of items 8 and 9 | `src/assets/audio/clips.json`, `src/assets/audio/effects.flac` | Inherits items 8 and 9 | Depends on item 8 | As item 8 | Repo claim |
| 12 | Concept images and ComfyUI API graphs, all `art/**/*.png` and `*.api.json` | ComfyUI with Z-Image-Turbo (`z_image_turbo_bf16.safetensors`), `qwen_3_4b.safetensors` and `ae.safetensors`, per [art/comfyui.md](art/comfyui.md) | `art/rider-concepts/`, `art/vehicle-concepts/`, `art/pedestrian-concepts/`, `art/city/concepts/`, `art/mega-events/`, `art/street-collapse/` | Model licences not in the repo: UNCLEAR. Output terms: UNCLEAR. | UNCLEAR (flag 3) | None documented | UNCLEAR |
| 13 | Blender-authored GLB models (20 files) | Original, from scripts in `art/*/build_*.py`, using the concept images as references | `src/assets/*.glb` (20), e.g. [scooter.glb](src/assets/scooter.glb), [courier.glb](src/assets/courier.glb) | Original geometry and paint. Blender is a tool. Its licence is not stated in the repo. The export is not claimed to carry Blender terms. | Permitted (original work) | None needed | Verified (origin in scripts). Blender output terms: not in repo, but the scripts are the source. |
| 14 | Procedural textures, city and props | Original, from [art/city/paint.py](art/city/paint.py) and [props.py](art/city/props.py) | `src/assets/{paving,steel,skyline}.png` | Original | Permitted | None needed | Verified |
| 15 | Effects atlas except the flame, smoke, dust and pizza cells (row 19c), gantry signs and arrow | Original, drawn pixel by pixel in [build_effects.py](art/effects/build_effects.py) and, for the tips coin, glint and stars, [build.py](art/ps1-look/build.py), made in this repo with no outside art, reference image or AI generation | `src/assets/effects.png`, `sign-alley.png`, `sign-arrow.png`, `sign-delivery.png`; `sign-logo.png` is the title logo (row 19b) pixelated by the same script | Original | Permitted | None needed | Verified |
| 16 | Oven Rush and road panels | Original, from [art/dash-pads/bake.mjs](art/dash-pads/bake.mjs) and [road-panels.js](art/dash-pads/road-panels.js). [build.py](art/ps1-look/build.py) repaints the arrows and adds the pizza (row 19c) | `src/assets/oven-rush.png`, `src/assets/road-panels.png` | Original | Permitted | None needed | Verified |
| 17 | Rider and pedestrian reference inspiration | Courier README cites "Radikal Bikers" and "Moto Racer" as references ([art/courier/README.md](art/courier/README.md) line 9). Concepts were generated, not copied. | `art/courier/README.md` | Game names and titles are the third party's. No reference image is stored in the repo. | UNCLEAR whether any reference imagery was used (flag 5) | None | UNCLEAR |
| 18 | Videos and GIFs for docs | Captured from the game | `art/**/*.mp4`, `art/**/*.gif` (not imported by `src/`) | Original capture | Permitted | None | Verified (not imported by `src/`) |
| 19 | Game title "Turbo Slice" (was "Pizza Panic Shift" up to v0.35.1) | [index.html](index.html), [LICENSE](LICENSE). The package, repository and save-profile key keep the old name. | n/a | Name searched 2026-12-22, see [art/logo-concepts/README.md](art/logo-concepts/README.md). Not legal clearance. | UNCLEAR (flag 6) | n/a | UNCLEAR |
| 19b | Title logo | ComfyUI with Z-Image-Turbo, text prompt only, then [cutout.py](art/logo-concepts/cutout.py) | `art/logo-concepts/turbo-slice-logo.png`, `src/assets/ui/turbo-slice-logo.webp` | Model licences as flag 3 (Apache-2.0) | Permitted | None needed | Repo claim |
| 19c | PS1 texture pictures: mockup, sources and the textures built from them by [build.py](art/ps1-look/build.py). Walls, windows, shopfronts, signs, road, concrete, barricade, lawn, yard, fence, planks, deck plates, clouds, water, star coin, crates, sand, the whole pizza, the pizza slice (also on the ramps and jacket), flame, smoke and dust. The rest (vehicles, containers, doors, tubes, cloud ramp, ramp arrows and sides, tip coins, stars, people and helmets) is painted in code | ComfyUI with FLUX.2 klein 4B (`flux-2-klein-4b-fp8.safetensors`, `flux2-vae.safetensors`) and Z-Image-Turbo, text prompts only, no reference images or LoRAs | [art/ps1-look/](art/ps1-look/README.md) | FLUX.2 klein 4B, its autoencoder and Qwen 3 4B are Apache-2.0, checked in [RIGHTS-VERIFICATION-MODELS.md](RIGHTS-VERIFICATION-MODELS.md#flux2-klein-4b). Z-Image-Turbo as flag 3. | Permitted | None needed | Verified 2026-12-24 |
| 19d | Menu icons, medals and stamp | ComfyUI with FLUX.2 klein 4B, text prompts only, then [build.py](art/menu-icons/build.py) | `src/assets/ui/menu-*.png` | Model card and weights checked 2026-12-24: Apache-2.0 for klein 4B (the 9B model is non-commercial and was not used) | Permitted | None needed | Checked, see [art/menu-icons/README.md](art/menu-icons/README.md) |
| 20 | Marketing and submission assets (thumbnail P4, trailer, store copy) | Not yet produced | [V1_ROADMAP.md](V1_ROADMAP.md) P4, C7 | n/a | n/a | n/a | Not started |
| 21 | Ad SDK or portal SDK (if added) | `src/ads.ts` is untracked and in progress | `src/ads.ts` | Unknown until the SDK is chosen | UNCLEAR | Add to this table when it lands | Not yet assessed |

Not shipped, excluded: `art/audio/work/` is in `.gitignore` and holds scratch renders, including files whose names suggest other sources (`hot-on-the-corner.mp3`, `horn-*.mp3`). None is tracked. Keep it out of any release.

## Production attribution path (verified)

- [vite.config.ts](vite.config.ts) has a `generateBundle` hook. It reads `LICENSE`, `art/effects/fonts/OFL.txt`, `node_modules/@babylonjs/core/NOTICE.md` and `node_modules/@babylonjs/core/license.md`, then emits `licenses.txt` at the root of the build output.
- A scratch `npx vite build` into a temporary folder (outside `dist/`) produced `licenses.txt` at the output root, 211 lines. It contains the game notice, the OFL 1.1 text and the Babylon.js NOTICE and Apache-2.0 text. The file is byte-identical to the existing `dist/licenses.txt`.
- The file is served at `<base>/licenses.txt`. `base` is `./`, so it works under the GitHub Pages subpath.
- No HTML, TypeScript or CSS file links to `licenses.txt`. Players cannot reach it from the game (flag 2).

## Flags to resolve

1. **Distribution rights (high).** [LICENSE](LICENSE) forbids redistribution without written permission. A CrazyGames submission, and any portal hosting, needs a written grant from BCosmico to the portal. Also decide whether the commercial release changes the LICENSE text.
2. **Attribution gaps (medium).** `@babylonjs/loaders` (Apache-2.0) and `babylonjs-gltf2interface` are shipped but not in `licenses.txt`. Add them to the emit list in [vite.config.ts](vite.config.ts) or ship a combined notice. Check whether the Babylon packages ship a NOTICE file. Add an in-game credits or licences link, since `licenses.txt` is not reachable from the UI.
3. **Generative model and output terms (high).** The ACE-Step checkpoint, Z-Image-Turbo, Qwen 3 4B and `ae.safetensors` licences are not in the repo. The art README gives Apache 2.0 for ACE-Step only as a repo claim. Confirm each model's licence and whether generated music, concepts and GLB textures are commercially usable. Music in `src/assets/audio/music.mp3` is the most exposed item.
4. **Freesound CC0 (medium).** Verify each sound page (IDs 349922, 272203, 104026) shows CC0 1.0 and check for embedded music or voices. Keep the credits in [art/audio/README.md](art/audio/README.md).
5. **Reference inspiration (low).** Confirm that no image from "Radikal Bikers" or "Moto Racer" was copied into any concept or model. The repo states only that they informed the design.
6. **Title (medium).** "Turbo Slice" had a basic store and TMview search. Get legal clearance before selling the game.
7. **CrazyGames terms (medium).** The current requirements, the IP and content warranty, and any asset or ad rules were not checked. Recheck against the CrazyGames developer docs before C7, as [V1_ROADMAP.md](V1_ROADMAP.md) requires.
8. **Future SDKs (low).** `src/ads.ts` is untracked. If it loads a third-party ad or portal script, add it to the inventory and check its terms.

## Verification update (2026-12-15)

Primary sources were fetched on 2026-12-15. Quotes come from fetches, so recheck exact wording in a browser before relying on them for a legal decision. Earlier notes: [models and sounds](RIGHTS-VERIFICATION-MODELS.md), [portal and title](RIGHTS-VERIFICATION-PORTAL.md).

| Flag | Status |
| --- | --- |
| 1 Distribution | Resolved. LICENSE grants portal hosting of the published build, including SDK-integrated builds. CrazyGames Developer Terms 3.1 take a "limited, worldwide, revocable", non-exclusive right to host, and 3.2 says no ownership transfers, so the two are consistent. |
| 2 Attribution | Resolved in the build (loaders and glTF interface notices added). An in-game licences link is optional polish. |
| 3 Models | Resolved with accepted risks. **ACE-Step 1.5**: upstream card and LICENSE are MIT, and the card says "You can strictly use the generated music for commercial purposes". The Comfy-Org repack is tagged Apache-2.0, which conflicts with upstream. Both are permissive. The card calls its training data licensed, royalty-free and synthetic, with no dataset list. **Z-Image-Turbo** and **Qwen 3 4B**: Apache-2.0, no output restriction stated. **`ae.safetensors`**: the local file's SHA-256 `afc8e282…9e38` equals the Comfy-Org repack. That hash is the shared FLUX.1 autoencoder: it is listed in `black-forest-labs/FLUX.1-schnell` (Apache-2.0, "can be used for personal, scientific, and commercial purposes") and in FLUX.1-dev forks. The FLUX.1-dev licence is non-commercial for the dev model, but the same file ships in the Apache-2.0 schnell repo. I could not open the schnell blob page (HTTP 401), so identity rests on search results for the hash. **FLUX.2 klein 4B** (added 2026-12-24): Apache-2.0, and its model card allows commercial use. Its autoencoder is Apache-2.0 too. Never use klein 9B or FLUX.2 dev, which are non-commercial. |
| 4 Freesound | Resolved. All three pages show CC0 1.0. |
| 5 References | Resolved. Owner confirmed all art and sound came from the repo workflows. `art/courier/README.md` records text-only conditioning. |
| 6 Title | Renamed to "Turbo Slice". No game of that name found in Steam, Apple, itch.io (first results page), Google Play or web search. TMview "contains" search found only TURBOSLICER (USPTO 77891197, class 8, ended). Not legal clearance. |
| 7 CrazyGames terms | Read in full (requirements pages and Developer Terms of 2025-08-18). See below. |
| 8 SDKs | Open until the C7 adapter exists. |

### CrazyGames terms that matter

- **Warranties (7.1):** the developer warrants ownership of the IP, "original development", and no known infringement. The terms contain no AI-specific clause. AI-generated assets sit under these general warranties, and copyright in AI output is unsettled in some countries. This is an accepted risk to review.
- **Indemnity (7.4):** the developer indemnifies CrazyGames for IP infringement claims.
- **Licence and exclusivity:** non-exclusive by default. An optional two-month exclusivity pays 50% more (5.5). Own branding and in-game ads under CrazyGames guidelines are allowed (3.3).
- **Removal:** CrazyGames may remove a game at any time without notice (3.5).
- **No promotion (10.2):** do not advertise your own or third-party products through the game. The GitHub feedback link needs a check against this rule in C7.
- **Requirements:** initial download at most 50 MB (build is 6.5 MB, 121 files, limit 1,500). No custom fullscreen buttons. PEGI 12. English localisation. Ads only through the SDK. Rewarded buttons must have an effect.
