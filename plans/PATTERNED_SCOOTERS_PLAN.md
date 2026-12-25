# Patterned scooters

Status — Planned 2026-12-25. Nothing built. Needs L1 of [Garage looks](GARAGE_LOOKS_PLAN.md) only. Can run beside Riders and hats if one person owns `src/world.ts`. Next action: P1.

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
| P1 New texture layout | mid (Sonnet) | art/scooter/build_scooter.py, art/scooter/scooter.blend, src/assets/scooter.glb, src/world.ts | Same look from the new layout | Before and after screenshots of all ten paints match | L1 | todo |
| P2 Patterns | small (Haiku) | src/scooter-patterns.ts, tests/scooter-patterns.test.ts (new) | Port the twelve patterns | Same pixels every run; other parts untouched; one texture under 30 ms | P1 | todo |
| P3 Catalog and preview | small | src/unlocks.ts, src/menu.ts, tests/garage.spec.ts | Buyable patterns in the Paint tab | Buy, equip, reload | P2 | todo |
| P4 Review and tuning | planner | docs, plans/README.md | Ready for the owner | Acceptance below | all | todo |

## Acceptance

- [ ] Hot Flames shows flames from behind. In the mockup they sit almost only at the front.
- [ ] Every pattern is readable from the chase camera, with no visible jump between side and top beyond a seam at the panel edge.
- [ ] Browsing quickly through all 22 paints stays smooth on a phone.
- [ ] Full test suites pass, and golden replays do not change.
