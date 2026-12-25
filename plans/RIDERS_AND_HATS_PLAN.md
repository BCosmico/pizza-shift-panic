# Riders and hats

Status — Built 2026-12-25 on branch `dev-team/garage-looks`, not released. Depends on [Garage looks](GARAGE_LOOKS_PLAN.md) (contracts, atlas order and tabs). Next action: the owner watches the clip.

Twelve named riders and twelve hats with real 3D shapes. Any rider can wear any outfit and any headgear.

Designs: [riders.png](../art/rider-concepts/outfits/riders.png) and [hats.png](../art/rider-concepts/outfits/hats.png), built by `riders2.py` in the same folder.

## Riders

| Rider | Look | Price |
| --- | --- | ---: |
| Marco | Today's courier | Free |
| Pepper | Big curls, headband, heart jacket | Free |
| Roxy | Copper ponytail, star jacket | 1,000 |
| Big Sal | Bald, large moustache, wide build | 1,500 |
| Otis | Flat-top, record jacket | 1,500 |
| Luna | Braids, moon jacket | 2,000 |
| Kenji | Spiky hair, wave jacket | 2,500 |
| Bianca | Blonde bob, cherry jacket | 2,500 |
| Coco | Pink buns, bolt jacket | 3,500 |
| Dex | Green mohawk, studded jacket | 3,500 |
| Viggo | Long blond hair and beard, shield jacket | 5,000 |
| Nonna Rosa | Grey bun, glasses, dotted cardigan | 8,000 |

**Owner's direction:** everyone has Marco's eyes. The women add two lashes per eye, nothing more.

## Rules

1. "Own clothes" means the rider's own jacket. An equipped jacket print replaces that rider's picture and keeps the jacket's color.
2. Every hairstyle has a **flat version** for use under headgear, showing only what falls below the hat: ponytail, braids, side curls.
3. A new Headgear choice, **None**, shows the full hairstyle. Marco gets short brown hair for it. Each rider's own look from the sheet is the default until the player picks headgear.
4. Masked outfits hide beards, moustaches and glasses.
5. Riders are never a random drop, so nobody needs luck to play as who they like.
6. Hats: prices and sources are in the [item list](GARAGE_LOOKS_PLAN.md#complete-item-list-for-all-four-plans). Santa Hat comes with Santa's Courier, including for players who already earned it. A top hat comes with Sharp Dresser.

## Architecture

- Build all hair and hats in Blender from `art/courier/build_wardrobe.py` into one `src/assets/wardrobe.glb`, with nodes named `hair.ID`, `hair.ID.flat`, `face.ID` and `hat.ID`. They share the courier's texture and its spare strip (atlas rows 64 to 71), painted per rider and hat. Hair and hat need separate cells: eight cells, four each.
- Split today's helmet out of "Jacket and helmet" into its own node. **That name is looked up in `world.ts`, `pizzeria.ts` and `wipeout.ts`**, so change them together.
- Budget: at most 250 triangles per hairstyle and 250 per hat, so a dressed courier stays under 950. Today's is 450. The mockups of Pepper (1,264), Luna (752), Party Hat (624), Chef Hat (600), Pizza King (516) and Rubber Duck (482) must be simplified.
- Body shape is a pure function on vertices, `shapeBody(positions, 'regular' | 'slim' | 'wide')`, taken from `glb()` in the mockup. Arms must still meet the shoulders.
- `src/wardrobe.ts` owns `dress(look)`: it enables the right nodes and returns them, so the crash, title screen and garage use one source.
- The crash courier is **cloned once at startup** and the title courier splits the mesh at the neck by height. Both must follow a change of rider. Long hair hangs below that split and must move with the head.
- Movement: ponytail, braids, Santa pom-pom and antennae swing with lean and landing. The propeller spins faster in turbo. All of it is drawn from state, still under reduced motion, and never touches the simulation.

### Contracts frozen before building (2026-12-25)

- **Courier nodes:** `Jacket and helmet` becomes `Body` (jacket, neck, head) and `Helmet` (shell and peak). Both keep today's origin at (0, 1.35, 0). Limb names stay.
- **`src/assets/wardrobe.glb` nodes**, in the same space as `Body`: `hair.ID` (full, without the hanging part), `hair.ID.flat` (a close shell that fits inside every helmet and hat, plus whatever hangs still), `hair.ID.swing` (the part that swings, shown with both), `face.ID` (beard or moustache), `hat.ID`, `hat.ID.swing`, and `back.dino`. A swing node's origin is its hinge. Only nodes that are needed exist.
- **Hat ids:** `chef antennae viking santa party prop cowboy slice wizard king cone duck tophat dino shark`, and `cap` (Bianca's own). `dino` and `shark` are extra shapes worn over the painted helmet. All shapes are built now. The garage lists only the ones on sale or earned.
- **Colors:** atlas rows 64 to 71 hold sixteen 8 x 8 cells: 0 to 7 for hair and face, 8 to 15 for the hat. The build script writes the colors to `src/wardrobe-colors.ts`, so shapes and colors have one source.
- **Headgear items:** `plain` is the rider's own look: Marco's teal helmet, Roxy's and Luna's painted helmets, Bianca's cap, and bare hair for the rest. `none` shows the full hairstyle. `bolt` is the original teal helmet for anyone. All three are free.
- **Jacket items:** the starter shows the rider's own picture. `src/riders.ts` keeps jacket and picture apart, so a print replaces the picture and keeps the jacket's color.
- **`with`** on a catalog item: it can be bought, and it also comes with that outfit. The Chef Hat uses it.

## Execution slices

| Slice | Tier | Files | Goal | Done check | Depends | Status |
| --- | --- | --- | --- | --- | --- | --- |
| H1 Split the helmet, freeze node names | mid (Sonnet) | art/courier/build_courier.py, src/assets/courier.glb, src/world.ts, src/pizzeria.ts, src/wipeout.ts | No visible change | Same screenshots riding, crashing, on the title screen and in the garage | Garage looks L8 | done |
| H2 Hair and faces | mid | art/courier/build_wardrobe.py (hair part), src/assets/wardrobe.glb | Twelve riders, full and flat | Triangle budget; rendered from behind, front and side | H1 | done |
| H3 Hats | mid | the same script and GLB, after H2 | Twelve hats and the top hat | Budget; no hair pokes through on any rider. Slice Hat redrawn, because it looks wrong from the front | H2 | done |
| H4 Rider painting | small (Haiku) | src/riders.ts, tests/riders.test.ts (new) | Skin, face and own clothes from the mockup data | Eyes match Marco's pixel for pixel outside the lashes | H1 | done |
| H5 Dressing | mid | src/wardrobe.ts (new), src/courier-atlas.ts, src/world.ts, src/pizzeria.ts, src/wipeout.ts, tests | Any combination shown everywhere | Contact sheet of 12 riders × all headgear; 30 switches leave no extra meshes | H2, H3, H4 | done |
| H6 Movement | small | src/wardrobe-motion.ts, tests/wardrobe-motion.test.ts (new) | Swing, wobble and spin as pure functions of state | Settles to rest; zero under reduced motion. H5's owner wires it in | H1 | done |
| H7 Catalog and garage | small | src/unlocks.ts, src/menu.ts, index.html, tests/garage.spec.ts | Rider tab, None, prices | Buy, equip, reload; both layouts | H5 | done |
| H8 Review and release checks | planner | docs, plans/README.md | Ready for the owner | Acceptance below | all | done |

H4 and H6 can run beside H2.

## Acceptance

- [x] Each rider is recognizable from the chase camera without seeing the face.
- [x] No gap or poke-through for any rider, outfit and headgear, checked on contact sheets rather than one by one.
- [x] Tall hats never hide the road ahead or HUD elements in portrait.
- [x] Loading waits for the wardrobe: no rider appears bald or late.
- [x] Full test suites pass, and golden replays do not change.
- [ ] The owner sees a clip of several riders turning, jumping and crashing.

## Evidence, 2026-12-25

- `npm test`: 733 passed, 0 failed. `npm run test:e2e`: 137 passed and 5 failed because the Rider tabs now start with Courier. Those specs were updated, and the next full run passed (144). Types and build are clean. `src/game.ts` and `tests/golden/` did not change.
- Clip at normal speed: [riders-in-game.mp4](../art/rider-concepts/riders-in-game.mp4). Roxy (seed 1, cloud hops), Viggo in the Viking Helmet (seed 7, crash), Pepper with Bee Antennae (seed 12), Luna with bare hair (seed 12, delivery) and Nonna Rosa in Lucky Seven (seed 7).
- Contact sheets of the 12 riders with all headgear, from behind and in front, were reviewed in the running game. Marco's default look has no changed pixels up close.
- 30 look switches after a warm-up left mesh, material, texture and geometry counts unchanged (`tests/looks.spec.ts`).
- Prices, from `node scripts/tips-balance.mjs`: 39 items cost 110,900 tips. The casual bot owns 16 by shift 25 and 32 by shift 100, the novice bot 7 and 16.
- The Chef Hat was checked against the HUD in portrait on seed 1.

## Decided while building

- The Santa Hat brings a white beard and hides the rider's own. A masked outfit shows no beard.
- Viggo's long hair and Roxy's ponytail cover part of a jacket picture or print.
- A hat or hairstyle shown for the first time in the garage can appear one frame late. At load nothing is late.
- `window.tryOn(items)` under `?manualClock` or `?debug` shows any combination, including hats that are not on sale.
- Not yet on sale: the hats held back for Mystery Boxes.
