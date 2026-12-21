# Garage free camera

Status — Released 2026-12-21 as v0.33.0 (merged to main, tagged and pushed; worktree and branch deleted). Pending: gamepad re-drive. Deviations: paint default view keeps today's rear three-quarter framing, and the drag surface is a `#orbit-pad` under the drawer instead of listeners on `#overlay` (`touch-action` on the overlay would have disabled drawer pinch). Extends the P2 polished menu and garage item in [V1_ROADMAP.md](../V1_ROADMAP.md). No dependency on other open plans.

In the garage the player can drag (mouse) or slide (touch) to orbit the camera around the item they are customizing. The Paint tab orbits the whole scooter. The Helmet and Box tabs move the focus to the helmet and the pizza box, so the item being changed fills the frame.

## Current state

- [src/menu.ts](../src/menu.ts) `preview(step)` calls `paint(id, true, helmet, box)` for every tab. `slot` (`paint`, `helmet`, `box`) is known there but not passed to the renderer.
- [src/world.ts](../src/world.ts) sets `preview = garage` in `paint()`. In `draw()`, the `if (preview)` block places a fixed camera at `x + 3.2, y + 1.65, z - 1.9` aiming at the scooter, shifted for landscape so the scooter sits beside the shop drawer. `cameraOverride` (the `?manualClock` / `?debug` `setCamera` hook) runs after it and must keep winning.
- The shop is a drawer inside `#overlay` ([index.html](../index.html), [src/style.css](../src/style.css)). In portrait the drawer covers the bottom of the screen. In landscape it sits at the side. The overlay above the drawer is transparent but receives pointer events, so drag input has to be read there, not on the canvas.
- v0.24.1 fixed rapid garage taps zooming the page and verified two-finger pinch zoom. The drag surface must not bring back double-tap zoom or block pinch zoom on the drawer.

## Player experience

- **Orbit.** A horizontal drag spins the camera around the focus (yaw, unlimited, wraps). A vertical drag tilts it (pitch, clamped from about 5° to 55° above the horizon so the camera never goes under the floor or straight overhead). Starting values: 0.35° per CSS pixel on both axes, a little lower for touch if it feels twitchy.
- **Release.** On release the orbit keeps a short glide (velocity decays to near zero within about 0.4 s). No auto-return to the default view while the garage is open. Reduced motion (`prefers-reduced-motion`) disables the glide.
- **Focus per tab.**
  | Tab | Focus point | Distance | Default view |
  | --- | --- | --- | --- |
  | Paint | Scooter body centre, about y 0.7 m in rider space | about 3.6 m | Today's three-quarter front view |
  | Helmet | Courier helmet, from the `Jacket and helmet` mesh bounds (top of the courier) | about 1.3 m | Three-quarter front, slightly above |
  | Box | `pizzaPack` centre (rig position 0, 0.925 + 0.11, -0.91) | about 1.4 m | Three-quarter rear, above the rack |
  Switching tabs eases focus point, distance and default angles over about 0.35 s (instant with reduced motion). The player's yaw offset resets to the tab's default, because the useful side differs per item.
- **Framing.** Keep the existing landscape and portrait shifts so the focused item stays visible beside or above the drawer. Compute the shift on the target, not the eye, so orbiting stays centred on the item on screen.
- **Taps stay taps.** A press that moves less than about 6 px is not a drag. Buttons in the drawer never start a drag. Steering keys, arrow keys (which change items), the gamepad and Escape keep their current behaviour. Optional: right-stick orbit on gamepad, only if cheap.
- **Leaving.** Back to menu restores the normal menu camera. Re-entering the garage starts from the Paint default view.

## 1. Camera state (world.ts)

1. Extend `paint()` with an optional focus argument, or add a separate `setGarageFocus(slot)` export from `createWorld`, so the renderer knows the tab. Keep `paint` callers in [src/main.ts](../src/main.ts) and `menu.ts` compiling.
2. Add a small orbit state: `yaw`, `pitch`, `distance`, `focus` (Vector3 in rider space), target values for each, and `yawVelocity` / `pitchVelocity`. Expose `orbitGarage(dxPixels, dyPixels)` and `releaseGarage()` from `createWorld`.
3. Replace the fixed `if (preview)` placement with: focus = rider world matrix × eased focus point; eye = focus + spherical offset (yaw, pitch, distance); apply the existing landscape shift to both eye and target; keep `widening = 0` and `thumpApplied = 0`. Keep the FOV values unless framing needs changes. Clamp eye height above the ground under the scooter.
4. Helmet focus: read the courier head position once after load (bounding box of the helmet mesh in rider space). Do not hard-code if the mesh provides it.
5. Put the orbit maths (spherical offset, clamps, glide decay, tab easing) in a pure helper, for example `src/garage-camera.ts`, with no Babylon import beyond plain numbers, so Node tests can cover it.
6. Extend the `riderRig` hook (`?manualClock` / `?debug`) with `garageCamera: { slot, yaw, pitch, distance, eye, target }` so browser tests can read what is drawn. `cameraOverride` still overrides everything.

## 2. Input (menu.ts, index.html, style.css)

1. Listen for `pointerdown` / `pointermove` / `pointerup` / `pointercancel` on `#overlay` only while `#shop` is visible, and ignore events whose target is inside `#shop`. Use `setPointerCapture` so a drag that leaves the overlay keeps working.
2. Track one active pointer. A second touch (pinch) cancels the drag and lets the browser handle zoom.
3. Apply a 6 px dead zone before treating the gesture as a drag. Feed deltas to `orbitGarage`, call `releaseGarage` on release.
4. Set `touch-action: none` only on the overlay while the shop is open (for example `.overlay:has(#shop:not([hidden]))`), never on the drawer. Check that double-tap zoom stays off and pinch on the drawer still behaves as in v0.24.1.
5. Show a grab cursor over the drag area on fine pointers, and a one-line hint in the shop (for example `Drag to look around`) that hides after the first drag of the visit. Keep the hint out of screen-reader noise (`aria-hidden`), since it describes a pointer-only feature.
6. In `browse(category)`, tell the renderer the new slot. In `back()`, clear garage camera state.

## 3. Tests

- **Node** (`tests/garage-camera.test.ts`): pitch clamps at both limits, yaw wraps, glide decays to rest within the target time and is skipped for reduced motion, tab change eases to the right focus and distance, dead zone ignores small moves.
- **Browser** (extend [tests/garage.spec.ts](../tests/garage.spec.ts)): open the garage, drag on the overlay with mouse in Chromium and with touch in mobile emulation, assert `riderRig.garageCamera.yaw` changed and the item name and wallet did not. A tap on Next or Buy must not change yaw. Switch to Helmet and Box and assert the focus moved near the helmet and the pack. Leave the garage and assert the menu camera is restored. Cover portrait 360×640 and landscape 640×320.
- **Screenshots.** For each tab, capture the default view and two orbited views in portrait and landscape. Confirm the focused item stays fully on screen and clear of the drawer.

## 4. Verification

1. `npm test`, `npm run build`, then `npx playwright test --workers=1`.
2. Record the garage at normal speed in Chromium (mouse drag) and mobile emulation (touch slide), going through Paint, Helmet and Box and orbiting each. Watch the recording for jumps when the tab changes, the camera clipping the floor or the rider, and the item drifting under the drawer. Include the clip in the handoff.
3. Check keyboard and gamepad navigation still work unchanged, and that leaving the garage with a controller returns focus to the Garage button.

## Acceptance

- Mouse drag and one-finger slide orbit the camera around the current item in the garage, with clamped pitch and no floor clipping.
- Paint focuses the scooter, Helmet the helmet, Box the pizza box, with a smooth transition between tabs.
- Taps on drawer buttons, arrow keys, gamepad and Escape behave as before. Pinch zoom on the drawer still works and double-tap does not zoom.
- Leaving the garage restores the menu camera. Gameplay camera and `setCamera` test hook are unaffected.
- Node and browser tests above pass. A normal-speed recording of each tab is in the handoff.

## Risks

- The overlay also handles menu taps. Restrict listeners to the open shop and ignore drawer targets.
- Helmet and box are small. If close distances clip the near plane (`camera.minZ = 0.3`), lower it only in the garage and restore it on exit.
- Portrait drawer covers the lower part of the screen, so low pitch on the Box tab can hide the pack behind the drawer. Tune the portrait target shift per tab.

## Execution slices

| # | Slice | Tier | Files | Done when |
| --- | --- | --- | --- | --- |
| 1 | Pure orbit helper and Node tests | cheap | `src/garage-camera.ts`, `tests/garage-camera.test.ts` | `npm test` passes the new cases |
| 2 | Renderer integration, per-tab focus and `riderRig.garageCamera` | balanced | `src/world.ts`, `src/main.ts` | Default views match today's Paint framing; Helmet and Box screenshots show the item centred |
| 3 | Pointer and touch input, hint, `touch-action` | balanced | `src/menu.ts`, `index.html`, `src/style.css` | Manual drag works; drawer taps unchanged |
| 4 | Browser tests, screenshots and recording | balanced | `tests/garage.spec.ts`, recording under `art/` or the scratch folder | Full Playwright run passes; clip reviewed in motion |
| 5 | Roadmap evidence | cheap | `V1_ROADMAP.md` | P2 row updated with test counts and recording link |
