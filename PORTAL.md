# Portal-compatible build notes (C5)

Scope: the game running inside an embedding page (iframe portal such as CrazyGames) and the standalone GitHub Pages build. Fullscreen is left to the portal. This file records what was checked, what changed, and what still needs a real portal QA pass.

## Audit and changes

| Area | Finding | Change |
| --- | --- | --- |
| Sizing | Layout uses viewport units (`vw`, `dvh`), portrait and short-height media queries, and a `ResizeObserver` on the canvas in `src/world.ts`. No `window.innerWidth` or fixed page size. | None needed. Covered by the portal spec at 800x450 and 360x640. |
| Asset URLs | `vite.config.ts` sets `base: './'`. Audio uses `?url` imports and `fetch` of those URLs. No absolute paths in `src`. | None needed. |
| Focus | Keyboard handlers listen on `window`, so they work once the iframe has focus. Clicking the game focuses it. | None needed. Verified by the spec. |
| Pause | Previously paused only on `visibilitychange`. An iframe losing focus (`window` blur) did not pause. | `src/main.ts`: pause on `document.hidden` or window blur, resume on visibility or focus. The first frame after resuming does not advance (as before). |
| Audio autoplay | `AudioContext` is created on the first Start, Restart or Sound press. A gamepad Start press is not user activation, so the context could stay suspended with nothing to resume it. | `src/audio.ts`: the next pointer, key or touch gesture resumes a suspended context, unless the game is paused. Not covered by an automated test. |
| Storage | `progression.ts` and graphics selection wrap `localStorage` access in try/catch. A throwing getter falls back to in-memory state. Writes are no-ops. | None needed. Verified by the spec with a `localStorage` getter that throws in every frame. |
| Loading | The start button reads LOADING and fills up until `createWorld` resolves. A failed load shows a message and Try again, which reloads the page. | None needed. |
| Restart | Restart button, `R` key and gamepad Start all call `start()`. | None needed. Verified via the restart button. |
| Fullscreen | `launch()` calls `requestFullscreen` silently and ignores rejection. No fullscreen UI exists. | Left as is. See the deferred list. |

## Automated verification

`tests/portal.spec.ts` (Chromium) loads the built game in a cross-origin iframe on a host page, at 800x450 and 360x640, with `localStorage` blocked in all frames. It checks:

- The game renders, the cabinet fits inside the iframe, and there are no page or console errors.
- Clicking Start begins a run, and the frame has focus after clicking.
- Moving focus to the host pauses the run ("PAUSED", progress frozen for 1 s). Clicking the game resumes it.
- Hiding the document pauses and showing it again resumes.
- The Restart button returns to a fresh countdown.

Limits of these checks:

- Headless focus emulation did not always move focus out of the iframe. When focus stayed in the frame, the spec dispatches a synthetic `blur` and `focus` on the frame window and logs that. Real focus transfer was confirmed in a separate debug run without the storage-blocking script.
- `document.hidden` is overridden and `visibilitychange` dispatched, since headless browsers cannot switch tabs on demand.
- Audio output is not verified. Context resume on gesture is untested.

## Remaining for the real CrazyGames QA environment

- Run inside the real portal host, at its tile and fullscreen sizes, in Chrome, Firefox, Safari and mobile browsers.
- Confirm audio starts after the portal's first click and resumes after a tab switch or ad break (needs C6 hooks).
- Confirm no storage errors in the portal's third-party-cookie setting, and that progress is kept in memory only.
- Confirm touch controls and the gamepad work inside the iframe, including the portal's own overlays.
- Confirm the game does not fight the portal's fullscreen control.

## Deferred to C7 (CrazyGames SDK)

- SDK initialisation and the loading-complete signal.
- Gameplay start and stop events, used to drive portal pause and resume (the SDK's `gameplayStart` and `gameplayStop` hooks).
- Portal-controlled fullscreen. The current silent `requestFullscreen` call in `launch()` may need to go when the SDK is added.
- Mute and volume signals from the portal, if the SDK provides them.
- Any portal-side storage (the SDK's data API) to replace or back the local profile.
- Ad hooks belong to C6 and must not touch the simulation.

## CrazyGames requirements checked (2026-12-15)

Read from docs.crazygames.com requirements pages. Rules that touch the game:

- Initial download at most 50 MB, total 250 MB, 1,500 files. The build is 6.5 MB across 121 files. Use relative paths: met.
- No custom fullscreen buttons. The game now requests fullscreen only when standalone, not when embedded.
- Mute audio when an ad starts and unmute on finish. Pause during a video ad. Do not reward on `adError`. Rewarded buttons must have an effect, so the tip boost hides at zero tips.
- iOS audio: resume the AudioContext in a touchend or click handler. The game does on pointer, key and touch gestures.
- Do not rely on touch detection such as `ontouchstart` to show mobile controls. The game uses only `(pointer: coarse)` to cap resolution. Phone controls should be checked in the C7 QA tool.
- Games must work on Chrome and Edge. Safari is best effort.
- Not found in the docs: a rule on pausing when focus is lost, localStorage specifics, and AI-content rules.
