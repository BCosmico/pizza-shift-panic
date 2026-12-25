# Garage looks: outfits, pizza boxes and turbo flames

Status — Built 2026-12-25 on branch `dev-team/garage-looks`, not released. First of four garage plans: this one, [Riders and hats](RIDERS_AND_HATS_PLAN.md), [Patterned scooters](PATTERNED_SCOOTERS_PLAN.md) and [Mystery Boxes](MYSTERY_BOX_PLAN.md). Next action: the owner watches the clip and decides on a release.

Players can dress the courier in a full outfit, choose from more pizza boxes and recolor the turbo flame. All of it is cosmetic and never affects play.

**Owner's direction, 2026-12-25:** keep every design shown, have at least ten options per category, and keep headgear separate from the outfit.

## Designs

The mockups in [art/rider-concepts/outfits](../art/rider-concepts/outfits/) were photographed in the built game with swapped textures: `outfits.png`, `boxes.png` and `flames.png`. `skins.py` paints the outfits, `scoots.py` the boxes, flames and scooters, `riders2.py` the riders and hats. They are references to port, not shipping code: they need a scratch folder holding `atlas.png` and take their paths as arguments.

## Complete item list for all four plans

Prices are in tips. "Drop" items ship with Mystery Boxes and stay out of the garage until then, so nothing is sold first and dropped later.

| Category | Starter | Bought | Earned | Drop |
| --- | --- | --- | --- | --- |
| Outfit | Own clothes | Head Chef 1,500 · Lucky Seven 2,500 · Buzz Delivery 3,500 · Night Ninja 5,000 · Robo-Rider 7,500 · Moon Crust 12,000 | Bone Rattler (14 stamps) · Santa's Courier (December) | Aloha (rare) · Big Bite, Sharp Dresser, Dino Dash (epic) |
| Pizza box | Original | existing two · Watermelon 800 · Gift Wrap 1,000 · Big Cheese 2,000 · Lucky Dice 2,500 | | Checkerboard, Ladybug (common) · Treasure Chest (rare) · Boombox (epic) · Gold Bar (legendary) |
| Turbo flame | Original | Slime 1,200 · Hot Pink 1,200 · Grape 2,000 · Gold 6,000 | | Cherry Bomb, Watermelon, Mint (common) · Sunset, Ghost (rare) · Shadow (epic) · Rainbow (legendary) |
| Headgear | Original helmet | existing two · Chef Hat 800 · Bee Antennae 1,200 · Viking 3,000 | existing two · matching helmets · Santa Hat (December) | Party Hat, Propeller Cap (common) · Cowboy Hat, Slice Hat (rare) · Wizard (epic) · Pizza King (legendary) · Traffic Cone, Rubber Duck (event drops) |
| Scooter | Marinara | existing eight · Racing Stripes 2,000 · Checkerboard 2,500 · Candy Cane 3,000 · Watermelon 3,000 · Pepperoni 4,000 · Tiger 5,000 | Riviera | Bubblegum Camo (common) · Moo-ped, Leopard (rare) · Hot Flames, Circuit (epic) · Galaxy (legendary) |
| Rider | Marco, Pepper | the other ten, see Riders and hats | | never |

## Rules

1. An outfit covers jacket, sleeves, trousers, shoes and cuffs. **It never changes the headgear.**
2. The painted helmets from the mockups become separate headgear, such as the skull helmet. Owning an outfit grants its matching helmet. Head Chef and Santa's Courier get their 3D hats in the next plan instead.
3. The garage offers **Wear full set** when the outfit's match is owned and not worn. It changes headgear only when pressed.
4. Masked outfits (Bone Rattler, Moon Crust, Night Ninja, Robo-Rider) also cover the face and hands. Other outfits leave the rider's skin alone.
5. Jacket prints show only on Own clothes. With another outfit worn, the Jacket tab says "Shows on your own clothes" and still lets the player equip.
6. Santa's Courier is granted for good by finishing one shift in December (UTC, device clock). A changed clock only wins a cosmetic, as with daily stamps.
7. The flame replaces only the normal turbo flame and the launch kick. **Super Turbo stays blue for everyone** and Pizza on Fire keeps its orange, because both carry meaning. Rainbow's ramp skips blue.

## Architecture and contracts

L1 freezes these before other slices start.

```ts
// src/unlocks.ts
export type Unlock = { rank: number } | { stamps: number } | { outfit: string } | { found: true };
// `found` items are owned only when their key, `${slot}:${id}`, is in Profile.found.
export type Earned = { rank: number; stamps: number; found: string[]; outfits: string[] };
// catalog gains: outfit (first item 'own') and flame (first item 'orange'). Gear gains both slots.

// src/progression.ts
interface Profile { /* existing */ found: string[] }        // saved; unknown or malformed keys are dropped
grant(slot: Slot, id: string): boolean                      // adds to `found` once, saves, false if already owned

// src/outfits.ts (new, pure, no Babylon or DOM)
export function paintOutfit(copy: Uint8Array, id: string): void

// src/courier-atlas.ts: order is rider (later plan), outfit, jacket print if 'own', headgear
export function composeAtlas(stock, look: { outfit; helmet; jacket }): Uint8Array   // returns `stock` for all starters

// src/flames.ts (new, pure)
export function flameCells(stock: Uint8Array, id: string): Uint8Array
```

- `saved()` in progression strips earned items from `owned`, so found items need their own list. Matching helmets are derived from owned outfits and never saved.
- Fix `nextPaint` for the new slots. It has a hard-coded slot list and must keep skipping items with `unlock`.
- **Boxes:** `world.ts` draws two colored cubes, a slice and straps. New boxes replace those with one textured mesh of the same footprint. `src/pizza-boxes.ts` builds the top, side and end textures plus small extras (bow, handle, lid). The bay throw, crash and rack rattle use the same `pizzaPack` node, so attach under it.
- **Flames:** the effects atlas is full. Add one row for the six player flame cells in `art/effects/build_effects.py` and `ROWS` in `src/effects.ts`, and keep every existing index. Recolor those cells at runtime, so the texture does not grow per flame.
- **Tabs:** three groups. **Rider** holds Outfit, Headgear and Jacket. **Scooter** holds Paint and Box. **Effects** holds Flame. Slot IDs stay as saved: `helmet` is only relabelled Headgear.
- **Flame preview:** the garage shows the flame burning behind the parked scooter, steady under reduced motion.

## Execution slices

Balanced setup. The owner approved Sonnet and Haiku subagents on 2026-12-25. One writer per file. Give every helper this plan, its row and the project's `AGENTS.md`.

| Slice | Tier | Files | Goal | Done check | Depends | Status |
| --- | --- | --- | --- | --- | --- | --- |
| L1 Contracts, catalog, saving | mid (Sonnet) | src/unlocks.ts, src/progression.ts, tests/garage.test.ts, tests/progression.test.ts, tests/unlocks.test.ts | Contracts above work with old saves | v0.48 save loads unchanged; found items cannot be bought; grant twice adds once; December rule at both month edges | - | done |
| L2 Outfit painting | small (Haiku) | src/outfits.ts, tests/outfits.test.ts (new) | Port the bought and earned outfits from `skins.py` | Only allowed atlas areas change; unmasked outfits leave face and skin identical; pixels match the mockup | L1 | done |
| L3 Atlas order and matching helmets | mid | src/courier-atlas.ts, tests/courier-atlas.test.ts | Outfit, print and helmet combine | Every outfit with every helmet and print; all starters return `stock` | L2 | done |
| L4 Boxes | small | src/pizza-boxes.ts, tests/pizza-boxes.test.ts (new) | Port the bought boxes from `scoots.py` as plain data | Right sizes, opaque, footprint within the rack | L1 | done |
| L5 Flames | small | art/effects/build_effects.py, src/assets/effects.png, src/effects.ts, src/flames.ts, tests/flames.test.ts (new) | Flame row and recolor | Old cells byte-identical; alpha unchanged; no Rainbow pixel in the Super Turbo blue range | L1 | done |
| L6 Drawing | mid | src/world.ts, src/turbo-fx.ts, src/garage-camera.ts, tests/garage-camera.test.ts | All three show riding, crashing, delivering, on the title screen and in the garage | Seen in the running game; switching 30 times leaves texture and mesh counts flat | L3, L4, L5 | done |
| L7 Garage tabs and buttons | mid | src/menu.ts, src/results.ts, src/main.ts, index.html, src/style.css, tests/garage.spec.ts | Groups, Wear full set, jacket note | Keyboard, touch and gamepad at 360 × 640, 640 × 320 and desktop | L1, L6 | done |
| L8 Review and release checks | planner | docs, plans/README.md | Ready for the owner | Acceptance below | all | done |

L2, L4 and L5 can run at the same time.

## Acceptance

- [x] An old save keeps its tips, items and equipped look.
- [x] Each outfit is recognizable from the chase camera by day and by night. Night Ninja gets a brighter trim if it is lost at night.
- [x] Super Turbo is still obvious with every flame.
- [x] `npm test`, `npm run build` and `npm run test:e2e` pass. Golden replays do not change.
- [ ] The owner sees a clip of outfits, boxes and flames in play.

## Evidence, 2026-12-25

- `npm test`: 696 passed, 0 failed. `npm run test:e2e`: 140 passed, 5 skipped as before (Firefox). Build and types are clean. `tests/golden/` and `src/game.ts` did not change.
- Clip at normal speed: [in-game.mp4](../art/rider-concepts/outfits/in-game.mp4). Night Ninja with Gift Wrap and Slime (seed 1), Head Chef with Watermelon and Hot Pink including a crash (seed 7), Moon Crust with Big Cheese and Grape including a delivery (seed 12). Record more with `scripts/record-delivery.mjs --look outfit=ninja,flame=lime`.
- 20 switches after every item was shown once left mesh, material and texture counts unchanged (`tests/looks.spec.ts`).
- Prices, from `node scripts/tips-balance.mjs`: a casual bot earns about 720 tips a shift at first and 570 later, a novice 210 and 150. Buying the cheapest item each time, the casual bot has 14 of 26 items by shift 25 and 19 by shift 50. The target holds for about 30 shifts, then only expensive items are left. Prices are unchanged.

**Differences from the plan**

- Night Ninja got red stripes on sleeves and legs, because the navy vanished on night roads. The mockup check allows for them.
- The flame row is added in `art/ps1-look/build.py`, which assembles the atlas, not in `build_effects.py`.
- Only Santa's Courier uses `found` so far. The other "Drop" items are not in the catalog. Their flame colors are already in `src/flames.ts`.
- Outfit and box pictures are stored as data written by `art/ps1-look/outfits.py` and `boxes.py`, so they match the mockups exactly.
- Any shift finished in December also unlocks Santa's Courier in browser tests. Tests that count unlocks start with it owned.

## Risks

- Prices are guesses. Before release, measure tips per shift with the bots in `scripts/ticket-bots.mjs`, and aim for a new item every two or three casual shifts.
- Browsing by arrows gets slow past a dozen items. A thumbnail grid is out of scope: revisit after the owner tries it.

## Rollback

Reverting leaves unread `found`, `outfit` and `flame` fields. The loader already falls back to starters for unknown items.
