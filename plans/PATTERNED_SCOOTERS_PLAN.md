# Patterned scooters

Status — Built 2026-12-25 on branch `dev-team/garage-looks`, not released. Needs L1 of [Garage looks](GARAGE_LOOKS_PLAN.md) only. Can run beside Riders and hats if one person owns `src/world.ts`. Next action: the owner watches the clip.

Twelve patterns join the ten plain paints in the Paint tab. Design: [scooters.png](../art/rider-concepts/outfits/scooters.png), painted by `scoots.py` in the same folder. Prices and sources are in the [item list](GARAGE_LOOKS_PLAN.md#complete-item-list-for-all-four-plans).

## Architecture

- Today every painted panel points at one of four flat color chips in a 64 × 64 texture, so a picture cannot be drawn on it.
- Give the painted panels new texture coordinates in `art/scooter/build_scooter.py`: three flat projections (side, top, front) in one 256 × 256 texture. A second copy holds the shaded panels and vents. The other parts and both wheels keep the old chips in one corner.
- The second copy also carries Riviera's trim color. **All ten plain paints must look the same as today.**
- `src/scooter-patterns.ts` (new, pure) exports `scooterTexture(stock, paint): Uint8Array`. It is computed once per paint and adds no download.
- Both sides share one projection, so patterns must work mirrored. That rules out lettering.

## Execution slices

| Slice | Tier | Files | Goal | Done check | Depends | Status |
| --- | --- | --- | --- | --- | --- | --- |
| P1 New texture layout | mid (Sonnet) | art/scooter/build_scooter.py, art/scooter/scooter.blend, src/assets/scooter.glb, src/world.ts | Same look from the new layout | Before and after screenshots of all ten paints match | L1 | done |
| P2 Patterns | small (Haiku) | src/scooter-patterns.ts, tests/scooter-patterns.test.ts (new) | Port the twelve patterns | Same pixels every run; other parts untouched; one texture under 30 ms | P1 | done |
| P3 Catalog and preview | small | src/unlocks.ts, src/menu.ts, tests/garage.spec.ts | Buyable patterns in the Paint tab | Buy, equip, reload | P2 | done |
| P4 Review and tuning | planner | docs, plans/README.md | Ready for the owner | Acceptance below | all | done |

## Acceptance

- [x] Hot Flames shows flames from behind. In the mockup they sit almost only at the front.
- [x] Every pattern is readable from the chase camera, with no visible jump between side and top beyond a seam at the panel edge.
- [ ] Browsing quickly through all 22 paints stays smooth on a phone.
- [x] Full test suites pass, and golden replays do not change.

## Evidence, 2026-12-25

- **Changed design:** the scooter model was not rebuilt. `patternUVs` works out the new texture coordinates from the model when it loads, and only patterned paints use them. In 40 before and after pictures, the ten plain paints had no changed pixels.
- `npm test`: 736 passed, 0 failed. `npm run test:e2e`: 144 passed, 5 skipped as before (Firefox). `src/game.ts` and `tests/golden/` did not change.
- One texture takes about 16 ms on this PC, and more switches after a warm-up add no meshes, textures or materials. Browsing on a phone is for the owner to try.
- Clip at normal speed: [scooters-in-game.mp4](../art/rider-concepts/scooters-in-game.mp4). Checkerboard with Pepper (seed 1), Tiger with Kenji (seed 7), Watermelon with Bianca (seed 12, delivery).
- Contact sheets of all twelve were reviewed from the chase camera by day and night, from the side and in the garage. From straight behind, the pizza box leaves only the tail and lower flanks in view, so Circuit and Galaxy look dark there.
- Bubblegum Camo, Moo-ped, Leopard, Hot Flames, Circuit and Galaxy are painted but wait for Mystery Boxes.
