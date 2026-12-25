// Repeatable captures of the game's look, for comparing an art change before and after.
//
//   node art/ps1-look/capture.mjs <dist folder> <out folder> [--only name,start*] [--measure]
//   node art/ps1-look/capture.mjs --sheet <before folder> <after folder> <out.jpg> [name,name]
//   node art/ps1-look/capture.mjs --diff <folder A> <folder B>
//
// Each view is a seed, a delivery (section) and a moment: a distance in metres along that section, or an effect the
// simulation reports (a turbo start, a landing, a crash...). A bot steers the scooter in Node and the browser replays
// the same steps through `window.stepSimulation` (the `?manualClock` hook), so a view is the same frame every run.
// Close-ups park the camera with `window.setCamera` at points computed from the course data, not typed by hand.
// The browser's distance and section are checked against Node at every view; a mismatch is reported.
//
// Needs the repo's own Playwright and a built `dist` (npm run build). It starts its own static server, so it never
// touches `vite preview`, which other work uses.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const { chromium } = createRequire(join(ROOT, 'package.json'))('@playwright/test');
const game = await import(pathToFileURL(join(ROOT, 'src/game.ts')).href);
const stage = await import(pathToFileURL(join(ROOT, 'src/stage.ts')).href);

const F = 1000 / 60; // one frame of page clock, the same step the game's fixed 60 Hz loop uses
const CLOCK_START = new Date('2026-01-01T00:00:00Z');
const CLOCK_PAUSE = new Date('2026-01-01T00:01:00Z');
const MAX_TICKS = 9000;
const WARM_FRAMES = 240; // about 4 s of clock frames for the opening camera shot to finish
const LEAD_IN = 40; // metres before a close-up's camera: the rider is this far behind when the shot is taken
const CONDITIONS = ['day', 'dusk', 'night', 'dawn', 'rain', 'snow']; // src/atmosphere.ts, indexed by seed
const GRAPHICS_KEY = 'pizza-shift-panic.graphics';
const HIDE_HUD = '#hud,.touch-controls,.masthead{display:none!important}';
const TIP_CUES = ['truckClear', 'escape', 'floodClear', 'heliClear', 'bridgeClear', 'craneClear', 'trainClear', 'perfect'];
const PORTRAIT = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const LANDSCAPE = { viewport: { width: 1280, height: 720 } };
const CHROMIUM_ARGS = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];

// ---------------------------------------------------------------------------------------------------------------
// Seeds, found with the sweep in test-results (small seeds all land in the "day" weather bucket, so these are
// full 32-bit seeds). `cond` and `district` are checked when the views are planned.
// ---------------------------------------------------------------------------------------------------------------
const SEED = {
  downtownDayA: 13511961, // Downtown, day, Truck
  downtownDayB: 292198231, // Downtown, day, Wrecking Ball, pier and underpass
  downtownPizza: 290420901, // Downtown, day, Truck, underpass, pizza ramp, slice ramp
  downtownNight: 1495272747, // Downtown, night, Truck, island
  downtownRain: 3514941582, // Downtown, rain, Wrecking Ball
  downtownSnow: 3882416534, // Downtown, snow, Helicopter
  portDayA: 578468705, // Port Electric, day, Helicopter, barricade
  portDayB: 110397225, // Port Electric, day, Flood, island, pizza ramp
  marketDayA: 82333370, // Neon Night Market, day, Flood, food cart, cart
  marketNight: 1643023512, // Neon Night Market, night, Bridge
  beachDayA: 224037359, // Beach Boulevard, day, Helicopter, tour bus pullout, beach ball
  beachDayB: 541129717, // Beach Boulevard, day, Flood, sand patch
  collapse: 561742255, // Port Electric, day, Street Collapse, barricade
  train: 3426404072, // Downtown, rain, Rail crossing (Runaway Train)
  clouds: 1471971549, // Downtown, night, Cloud Hop
  cloudsDay: 86025130, // Downtown, day, Cloud Hop
  cloudsBeach: 150778427, // Beach Boulevard, day, Cloud Hop
  floodDay: 553212399, // Downtown, day, Flood
  bridgeBeach: 612593731, // Beach Boulevard, day, Bridge Opening
  trainDay: 705019760, // Downtown, day, Runaway Train
  beachDusk: 1367252382, // Beach Boulevard, dusk, Bridge Opening, sand patch
  beachNight: 1715469720, // Beach Boulevard, night, Wrecking Ball, sand patch
  beachRain: 3194501584, // Beach Boulevard, rain, Street Collapse, sand patch
  beachSnow: 4049413158, // Beach Boulevard, snow, Runaway Train, sand patch
  bridgeMarket: 294754698, // Neon Night Market, day, Bridge Opening, underpass, pier, food cart, slice ramp
};
const BAY_SCORE_START = 928; // src/stage.ts: where the gold bay's score zone starts


// ---------------------------------------------------------------------------------------------------------------
// Camera helpers. Lateral positions are absolute in section coordinates (the road centre plus an offset), so a
// close-up sits on the real building line, ramp edge or hazard in the course data.
// ---------------------------------------------------------------------------------------------------------------
const onRoad = (sign, extra = 0) => (c, d) => c.center(d) + sign * (c.roadWidth(d) + extra);
const onWall = (sign, extra = 0) => (c, d) => c.center(d) + sign * (c.roadWidth(d) + 3.1 + extra); // lot wall line
const centre = () => (c, d) => c.center(d);

// ---------------------------------------------------------------------------------------------------------------
// Views. `mark` is { d } (metres into the section, or a function of the course) or { find, plus } (the first
// simulation effect, then `plus` ticks). A close-up's `shot` is a function of the course that returns
// { d, x, y?, eye, aim, fov? }: the point is (x, elevation(d) + y, d) and eye and aim are offsets from it.
// ---------------------------------------------------------------------------------------------------------------
const chase = (name, seed, section, mark, extra = {}) => ({ name, seed, section, mark, cam: 'chase', ...extra });
const close = (name, seed, section, shot, extra = {}) => ({ name, seed, section, shot, cam: 'close', hud: false, ...extra });

// Helpers for the shot functions. A shot works in the road's own frame: `u` is the lateral offset from the road
// centre (positive is the +x side), `d` is the station along the section and `y` is height above the road. The road
// bends, so its heading at the station is measured and the camera is placed square to it (see `frameAt`).
const wallLine = (c, d, sign, extra = 0) => sign * (c.roadWidth(d) + 3.1 + extra); // a lot's street wall
const roadEdge = (c, d, sign, extra = 0) => sign * (c.roadWidth(d) + extra);
const rampAt = (c, lip) => c.ramps.find((r) => Math.abs(r.lip - lip) < 1);
const hazardOf = (c, kind, nth = 0) => c.hazards.filter((h) => h.kind === kind)[nth];
/** A ground-level side view of a ramp, from one side, at its middle. */
const rampSide = (lip, sign) => (c) => {
  const r = rampAt(c, lip);
  return { d: r.lip - r.length / 2, u: r.offset, eye: [sign * (r.halfWidth + 2.6), 1.7, 0], aim: [0, 1.1, 0] };
};
/** A street-side wall shot: the camera on the road, facing a lot wall at distance d. */
const wallShot = (d, sign, height = 3.6) => (c) => ({
  d, u: wallLine(c, d, sign), y: 0, eye: [-sign * 9, height, 0], aim: [sign * 0.6, height - 0.6, 0],
});
const shopShot = (d, sign) => (c) => ({
  d, u: wallLine(c, d, sign), y: 0, eye: [-sign * 7, 1.5, 0], aim: [sign * 0.6, 1.6, 0],
});

// Every event in every condition but day, with the districts spread across the grid. Each ride also passes a barricade
// or bridge pier and a van. Night is drawn in Retro and snow in portrait, so both are covered as well.
const SWEEP = {
  bridge: { dusk: 978983017, night: 1904606994, rain: 2915367602, snow: 3609882876, dawn: 2544574063 },
  clouds: { dusk: 1191653889, night: 1635433464, rain: 3302644519, snow: 3867671099, dawn: 2466489956 },
  collapse: { dusk: 1221477027, night: 1662112984, rain: 3015033158, snow: 3992061722, dawn: 2409987298 },
  flood: { dusk: 1116713400, night: 1901463376, rain: 3006791469, snow: 3844135197, dawn: 2853766873 },
  helicopter: { dusk: 1035485675, night: 1810039509, rain: 3450571044, snow: 4007355935, dawn: 2627756241 },
  train: { dusk: 1204993649, night: 1711563118, rain: 3362290795, snow: 3601641187, dawn: 2775682766 },
  truck: { dusk: 1396083072, night: 1514186459, rain: 3541994911, snow: 4063858593, dawn: 2832185424 },
  wreckingBall: { dusk: 1008806155, night: 2014468692, rain: 3359147177, snow: 3965382202, dawn: 2275400533 },
};
const WARNING = { // where the rider has to read each event
  truck: (c) => c.eventSpan.start + 20, collapse: (c) => c.eventSpan.start + 30, helicopter: (c) => c.eventSpan.start + 45,
  flood: (c) => c.flood.scaffold.start - 45, bridge: (c) => c.bridge.hinge - 34, wreckingBall: (c) => c.crane.site.start,
  train: (c) => c.train.ramp.lip - 60, clouds: (c) => c.clouds.ramp.lip - 24,
};
const EARLY = 45; // metres before an object, far enough to show whether it is recognized early
const sweepViews = Object.entries(SWEEP).flatMap(([event, seeds]) => Object.entries(seeds).flatMap(([cond, seed]) => {
  const mode = { cond, retro: cond === 'night', portrait: cond === 'snow', pilot: true };
  const before = (at) => (c) => ({ d: Math.max(5, at(c) - EARLY) });
  return [
    chase(`all-${event}-${cond}-event`, seed, 0, (c) => ({ d: Math.max(5, WARNING[event](c)) }), mode),
    chase(`all-${event}-${cond}-block`, seed, 0, before((c) => (hazardOf(c, 'barricade') ?? hazardOf(c, 'pier')).distance), mode),
    chase(`all-${event}-${cond}-van`, seed, 0, before((c) => hazardOf(c, 'van').distance), mode),
  ];
}));

export const VIEWS = [
  ...sweepViews,
  // ---- Districts by day, two spots each, chase camera.
  chase('downtown-day-a', SEED.downtownDayA, 0, { d: 420 }, { cond: 'day', district: 'Downtown' }),
  chase('downtown-day-b', SEED.downtownDayB, 0, { d: 600 }, { cond: 'day', district: 'Downtown' }),
  chase('port-electric-day-a', SEED.portDayA, 0, { d: 420 }, { cond: 'day', district: 'Port Electric' }),
  chase('port-electric-day-b', SEED.portDayB, 0, { d: 600 }, { cond: 'day', district: 'Port Electric' }),
  chase('night-market-day-a', SEED.marketDayA, 0, { d: 420 }, { cond: 'day', district: 'Neon Night Market' }),
  chase('night-market-day-b', SEED.bridgeMarket, 0, { d: 600 }, { cond: 'day', district: 'Neon Night Market' }),
  chase('beach-boulevard-day-a', SEED.beachDayA, 0, { d: 420 }, { cond: 'day', district: 'Beach Boulevard' }),
  chase('beach-boulevard-day-b', SEED.beachDayB, 0, { d: 600 }, { cond: 'day', district: 'Beach Boulevard' }),
  // ---- Night, rain and snow.
  chase('downtown-night', SEED.downtownNight, 0, { d: 420 }, { cond: 'night', district: 'Downtown' }),
  chase('night-market-night', SEED.marketNight, 0, { d: 420 }, { cond: 'night', district: 'Neon Night Market' }),
  chase('downtown-rain', SEED.downtownRain, 0, { d: 420 }, { cond: 'rain', district: 'Downtown' }),
  chase('downtown-snow', SEED.downtownSnow, 0, { d: 420 }, { cond: 'snow', district: 'Downtown' }),
  // ---- Downtown chase, repeated in Retro and in portrait.
  chase('downtown-day-a-retro', SEED.downtownDayA, 0, { d: 420 }, { cond: 'day', retro: true }),
  chase('downtown-day-a-portrait', SEED.downtownDayA, 0, { d: 420 }, { cond: 'day', portrait: true }),

  // ---- Street: walls, shopfronts, signs and the delivery shop (Downtown seed, section 0). Lot positions come from the
  // scenery, not the course, so these stations were picked from scouting renders.
  close('street-wall-windows', SEED.downtownPizza, 0, wallShot(180, 1)),
  close('street-wall-windows-left', SEED.downtownPizza, 0, wallShot(180, -1)),
  close('street-shopfront', SEED.downtownPizza, 0, (c) => ({ d: 340, u: wallLine(c, 340, 1), eye: [-8, 1.7, 0], aim: [0.6, 1.8, 0] })),
  close('street-end-wall-windows', SEED.downtownPizza, 0, (c) => ({ d: 300, u: wallLine(c, 300, 1), eye: [-6.5, 4.5, -6], aim: [0.5, 3.2, 5] })),
  close('bolt-sign', SEED.downtownPizza, 0, wallShot(480, 1)),
  close('disc-sign', SEED.downtownPizza, 0, wallShot(300, 1)),
  close('delivery-shop', SEED.downtownPizza, 0, (c) => {
    const d = BAY_SCORE_START + 3;
    return { d, u: c.roadWidth(BAY_SCORE_START) + 4, y: 2.6, eye: [-7, 0, -3], aim: [0, 0, 1] };
  }),

  // ---- Ramps: PIZZA RAMP and SLICE RAMP panels from the side, then the other ramps.
  close('pizza-ramp-panel-left', SEED.downtownPizza, 0, (c) => {
    const r = c.ramps.find((ramp) => ramp.tossesPizza);
    return { d: r.lip - r.length / 2, u: r.offset, eye: [-(r.halfWidth + 2.6), 1.7, 0], aim: [0, 1.1, 0] };
  }),
  close('pizza-ramp-panel-right', SEED.downtownPizza, 0, (c) => {
    const r = c.ramps.find((ramp) => ramp.tossesPizza);
    return { d: r.lip - r.length / 2, u: r.offset, eye: [r.halfWidth + 2.6, 1.7, 0], aim: [0, 1.1, 0] };
  }),
  close('slice-ramp', SEED.bridgeMarket, 0, rampSide(116, -1)),
  close('slice-ramp-downtown', SEED.downtownPizza, 0, rampSide(416, 1)),
  close('ramp-flat-65', SEED.downtownPizza, 0, rampSide(65, -1)),
  close('ramp-underpass-316', SEED.downtownPizza, 0, rampSide(316, -1)),
  close('ramp-truck-759', SEED.downtownPizza, 0, rampSide(759.41, -1)),
  chase('ramp-delivery-922-approach', SEED.downtownPizza, 0, (c) => ({ d: rampAt(c, 922).lip - 40 })),
  close('ramp-502', SEED.bridgeMarket, 0, rampSide(502, -1)),
  chase('ramp-721-approach', SEED.bridgeMarket, 0, (c) => ({ d: rampAt(c, 721).lip - 40 })),

  // The two pizza ramps as the rider meets them: they must be easy to tell apart.
  chase('slice-ramp-approach', SEED.downtownPizza, 0, (c) => ({ d: c.sliceTrail.ramp.lip - c.sliceTrail.ramp.length - 9 })),
  chase('pizza-ramp-approach', SEED.downtownPizza, 0, (c) => {
    const r = c.ramps.find((ramp) => ramp.tossesPizza);
    return { d: r.lip - r.length - 9 };
  }),

  // ---- Slice pickup, seen on approach.
  chase('slice-pickup-approach', SEED.bridgeMarket, 0, (c) => ({ d: c.sliceTrail.slices[0].distance - 25 })),

  // ---- Hazards seen on approach (chase) and up close.
  chase('barricade-approach', SEED.portDayA, 0, (c) => ({ d: hazardOf(c, 'barricade').distance - 25 }), { cond: 'day' }),
  chase('pier-underpass', SEED.downtownPizza, 0, (c) => ({ d: hazardOf(c, 'pier').distance - 40 })),
  chase('underpass-columns', SEED.downtownPizza, 0, (c) => ({ d: c.features.find((f) => f.kind === 'underpass').start - 25 })),
  chase('barrels-approach', SEED.downtownPizza, 0, (c) => ({ d: hazardOf(c, 'barrels').distance - 25 })),
  chase('crates-approach', SEED.downtownPizza, 0, (c) => ({ d: hazardOf(c, 'crates').distance - 25 })),
  chase('van-approach', SEED.downtownPizza, 0, (c) => ({ d: hazardOf(c, 'van').distance - 40 })),
  chase('taxi-approach', SEED.downtownPizza, 0, (c) => ({ d: hazardOf(c, 'taxi', 2).distance - 40 })),
  chase('cart-approach', SEED.downtownPizza, 0, (c) => ({ d: hazardOf(c, 'cart').distance - 25 })),
  chase('food-cart-approach', SEED.bridgeMarket, 0, (c) => ({ d: hazardOf(c, 'foodcart').distance - 40 })),
  close('van-close', SEED.downtownPizza, 0, (c) => {
    const h = hazardOf(c, 'van');
    return { d: h.distance, u: h.offset, y: 0.6, eye: [5.5, 1.1, -6], aim: [0, 0.7, 0] };
  }),
  close('taxi-close', SEED.downtownPizza, 0, (c) => {
    const h = hazardOf(c, 'taxi', 2);
    return { d: h.distance, u: h.offset, y: 0.5, eye: [-5.5, 1.1, -6], aim: [0, 0.7, 0] };
  }),
  close('barrels-close', SEED.downtownPizza, 0, (c) => {
    const h = hazardOf(c, 'barrels');
    return { d: h.distance, u: h.offset, y: 0.3, eye: [4.5, 1.2, -4], aim: [0, 0.5, 0] };
  }),
  close('crates-close', SEED.downtownPizza, 0, (c) => {
    const h = hazardOf(c, 'crates');
    return { d: h.distance, u: h.offset, y: 0.3, eye: [-4, 1.5, -4], aim: [0, 0.7, 0] };
  }),
  close('pier-close', SEED.downtownPizza, 0, (c) => {
    const h = hazardOf(c, 'pier');
    return { d: h.distance, u: h.offset, y: 0.5, eye: [3.5, 2.0, -6], aim: [0, 1.5, 0] };
  }),
  close('cart-close', SEED.downtownPizza, 0, (c) => {
    const h = hazardOf(c, 'cart');
    return { d: h.distance, u: h.offset, y: 0.3, eye: [-5, 1.7, -5], aim: [0, 0.8, 0] };
  }),
  close('food-cart-close', SEED.bridgeMarket, 0, (c) => {
    const h = hazardOf(c, 'foodcart');
    return { d: h.distance, u: h.offset, y: 0.4, eye: [4.5, 1.6, -5], aim: [0, 1.0, 0] };
  }),

  // ---- Events on approach (chase): 40 m before each span, Cloud Hop and the runaway train from the start.
  chase('event-truck', SEED.downtownPizza, 0, (c) => ({ d: c.eventSpan.start - 40 })),
  chase('event-street-collapse', SEED.collapse, 0, (c) => ({ d: c.eventSpan.start - 40 })),
  chase('event-flood', SEED.portDayB, 0, (c) => ({ d: c.eventSpan.start - 40 })),
  chase('event-helicopter', SEED.portDayA, 0, (c) => ({ d: c.eventSpan.start - 40 })),
  chase('event-bridge-opening', SEED.bridgeMarket, 0, (c) => ({ d: c.eventSpan.start - 40 })),
  chase('event-wrecking-ball', SEED.downtownDayB, 0, (c) => ({ d: c.eventSpan.start - 40 })),
  chase('event-runaway-train', SEED.train, 0, (c) => ({ d: Math.max(0, c.eventSpan.start - 20) })),
  chase('event-cloud-hop', SEED.clouds, 0, (c) => ({ d: Math.max(0, c.eventSpan.start - 25) })),

  // ---- Inside the events, steered along the event's own lane.
  ...[['ramp', (e) => e.ramp.lip - 24], ['first', (e) => e.clouds[0].touchdown - 9], ['second', (e) => e.clouds[1].touchdown - 7],
    ['on', (e) => e.clouds[1].touchdown + 2]].flatMap(([at, d]) => [
    chase(`clouds-${at}`, SEED.cloudsDay, 0, (c) => ({ d: d(c.clouds) }), { pilot: true }),
    chase(`clouds-beach-${at}`, SEED.cloudsBeach, 0, (c) => ({ d: d(c.clouds) }), { pilot: true })]),
  ...[['wave', (e) => e.start - 45], ['foot', (e) => e.start - 12], ['climb', (e) => e.start + 14], ['top', (e) => e.top + 10], ['down', (e) => e.descent + 4]]
    .map(([at, d]) => chase(`flood-${at}`, SEED.floodDay, 0, (c) => ({ d: d(c.flood.scaffold) }), { pilot: true })),
  ...[['approach', (e) => e.hinge - 34], ['leaf', (e) => e.hinge - 5], ['air', (e) => e.gap.start + 3], ['landing', (e) => e.receivingDeck.start - 3]]
    .map(([at, d]) => chase(`bridge-${at}`, SEED.bridgeBeach, 0, (c) => ({ d: d(c.bridge) }), { pilot: true })),
  ...[['approach', (e) => e.ramp.lip - 60], ['ramp', (e) => e.ramp.lip - 14], ['air', (e) => e.ramp.lip + 6], ['over', (e) => e.crossing - 2]]
    .map(([at, d]) => chase(`train-${at}`, SEED.trainDay, 0, (c) => ({ d: d(c.train) }), { pilot: true })),

  chase('clouds-night', SEED.clouds, 0, (c) => ({ d: c.clouds.clouds[0].touchdown - 9 }), { pilot: true }),
  chase('clouds-night-ramp', SEED.clouds, 0, (c) => ({ d: c.clouds.ramp.lip - 24 }), { pilot: true }),
  chase('bridge-night', SEED.marketNight, 0, (c) => ({ d: c.bridge.receivingDeck.start - 3 }), { pilot: true }),
  chase('train-rain', SEED.train, 0, (c) => ({ d: c.train.ramp.lip - 14 }), { pilot: true }),
  chase('flood-retro', SEED.floodDay, 0, (c) => ({ d: c.flood.scaffold.start + 14 }), { pilot: true, retro: true }),

  // ---- Road gaps: the bridge canal, the street collapse, the rail crossing and the beach's seaward side.
  close('gap-bridge-canal', SEED.bridgeMarket, 0, (c) => {
    const mid = (c.bridge.gap.start + c.bridge.gap.end) / 2;
    return { d: mid, u: 0, y: 0.6, eye: [0, 7, -16], aim: [0, 0, 4] };
  }),
  close('gap-street-collapse', SEED.collapse, 0, (c) => {
    const first = c.collapse.breaks[0];
    return { d: (first.start + first.end) / 2, u: 0, y: 0.6, eye: [0, 6, -14], aim: [0, -1, 4] };
  }),
  close('gap-rail-crossing', SEED.train, 0, (c) => ({ d: c.train.crossing + 2, u: 0, y: 0.6, eye: [-3, 3, -12], aim: [0, 0.6, 4] })),
  close('gap-beach-seaward', SEED.beachDayB, 0, (c) => ({ d: 300, u: 0, y: 1, eye: [6, 4, -8], aim: [60, -2, 0] })),

  // ---- Clear views of the barricade, pier, land, crane site and train depots.
  close('barricade-close', SEED.portDayA, 0, () => ({ d: 280, u: 4, y: 0, eye: [-3.5, 2.6, -9], aim: [0, 1, 0] })),
  close('pier-side', SEED.downtownDayB, 0, () => ({ d: 280, u: -0.8, y: 0, eye: [-3.5, 3, -9], aim: [0, 2, 0] })),
  close('land-crane', SEED.downtownDayB, 0, (c) => ({ d: c.crane.site.start + 50, u: 0, y: 0, eye: [-4, 9, -26], aim: [12 * c.crane.side, 1, 14] })),
  close('land-collapse', SEED.collapse, 0, () => ({ d: 460, u: 0, y: 0, eye: [-4, 16, -36], aim: [8, 0, 8] })),
  close('land-rails', SEED.train, 0, () => ({ d: 174, u: 0, y: 0, eye: [0, 18, -45], aim: [4, 0, 8] })),
  close('land-beach', SEED.beachDayB, 0, () => ({ d: 500, u: 0, y: 0, eye: [0, 22, -34], aim: [0, 0, 8] })),
  close('train-depots', SEED.train, 0, () => ({ d: 174, u: 0, y: 0, eye: [0, 6, -14], aim: [12, 2, 14] })),

  // ---- Vehicles and port: containers, roller doors, the freight gate, the tour bus, the truck and the hanging container.
  close('port-containers', SEED.portDayB, 0, (c) => ({ d: 360, u: 0, y: 0, eye: [-3, 3, -14], aim: [9, 2, 12] })),
  close('port-doors', SEED.portDayB, 0, (c) => ({ d: 480, u: 0, y: 0, eye: [-4, 2.6, 0], aim: [10, 2.4, 3] })),
  chase('port-freight', SEED.downtownPizza, 1, (c) => ({ d: c.freight.distance - 26 })),
  chase('gates-approach', SEED.portDayB, 1, (c) => ({ d: c.freight.distance - 26 })),
  chase('tour-bus-approach', SEED.downtownNight, 1, (c) => ({ d: c.freight.distance - 26 })),
  ...[20, 45, 70].map((after) => chase(`truck-${after}`, SEED.downtownPizza, 0, (c) => ({ d: c.eventSpan.start + after }))),
  ...[30, 90, 115, 125].map((after) => chase(`collapse-${after}`, SEED.collapse, 0, (c) => ({ d: c.eventSpan.start + after }))),
  ...[15, 45, 75].map((after) => chase(`helicopter-${after}`, SEED.portDayA, 0, (c) => ({ d: c.eventSpan.start + after }))),

  // ---- Ground behind the buildings: an elevated side view on section 0, and just past the seam on section 1.
  close('ground-section0', SEED.downtownPizza, 0, (c) => ({ d: 520, u: 0, y: 0.6, eye: [9, 14, -3], aim: [60, 2, 6] })),
  close('ground-seam-section1', SEED.downtownPizza, 1, (c) => ({ d: 14, u: 0, y: 0.6, eye: [9, 14, -3], aim: [60, 2, 6] })),

  // ---- Sand on Beach Boulevard.
  chase('sand-patch-approach', SEED.beachDayB, 0, (c) => ({ d: c.sand[0].start - 40 })),
  close('sand-patch-close', SEED.beachDayB, 0, (c) => {
    const sand = c.sand[0];
    return { d: (sand.start + sand.end) / 2, u: (sand.from + sand.to) / 2, y: 0.2, eye: [-4.5, 2.6, -5], aim: [0, 0, 0] };
  }),

  // ---- Effects, found in the simulation (chase camera, HUD visible).
  ...[['dusk', SEED.beachDusk], ['night', SEED.beachNight], ['rain', SEED.beachRain], ['snow', SEED.beachSnow]].map(([cond, seed]) =>
    chase(`sand-${cond}`, seed, 0, (c) => ({ d: c.sand[0].start - 14 }), { cond, district: 'Beach Boulevard' })),
  chase('fx-crash-star', SEED.downtownPizza, 0, { find: 'crash', plus: 3 }),
  // ---- The smaller touches in portrait.
  chase('portrait-ramps', SEED.downtownPizza, 0, (c) => ({ d: c.ramps.find((r) => r.tossesPizza).lip - 24 }), { portrait: true }),
  chase('portrait-sand', SEED.beachDayB, 0, (c) => ({ d: c.sand[0].start - 14 }), { portrait: true }),
  chase('portrait-crash', SEED.downtownPizza, 0, { find: 'crash', plus: 3 }, { portrait: true }),
  chase('portrait-coins', SEED.downtownPizza, 0, { find: 'deliver', plus: 110 }, { portrait: true }),
  chase('portrait-barrels', SEED.downtownPizza, 0, (c) => ({ d: hazardOf(c, 'barrels').distance - 12 }), { portrait: true }),
  chase('portrait-clouds', SEED.cloudsDay, 0, (c) => ({ d: c.clouds.clouds[0].touchdown - 9 }), { portrait: true, pilot: true }),
  chase('fx-coins', SEED.downtownPizza, 0, { find: 'deliver', plus: 110 }),
  chase('fx-turbo-flame', SEED.downtownPizza, 0, { find: 'boost', plus: 20 }),
  chase('fx-skid-smoke', SEED.downtownPizza, 0, { find: 'go', plus: 6 }),
  chase('fx-crash-dust', SEED.downtownPizza, 0, { find: 'crash', plus: 10 }),
  chase('fx-landing-dust', SEED.downtownPizza, 0, { find: 'land', plus: 2 }),
  chase('fx-tip-burst', SEED.downtownPizza, 0, { find: 'tip', plus: 8 }),
  chase('fx-pizza-box-delivery', SEED.downtownPizza, 0, { find: 'deliver', plus: 10 }),

  // ---- Menus (no ride).
  { name: 'title-landscape', kind: 'title' },
  { name: 'title-portrait', kind: 'title', portrait: true },
  { name: 'garage-jacket-stock', kind: 'garage', group: '#group-rider', slot: '#slot-jacket' },
  { name: 'garage-paint', kind: 'garage', slot: '#slot-paint' },
  { name: 'garage-helmet', kind: 'garage', group: '#group-rider', slot: '#slot-helmet' },
];

/** Runs fn with Math.random pinned to the seed, as the browser does through addInitScript. */
function withSeedRandom(seed, fn) {
  const saved = Math.random;
  Math.random = () => seed / 2 ** 32;
  try {
    return fn();
  } finally {
    Math.random = saved;
  }
}

/** Cues that a view's { find } mark can name, mapped to the sim cue(s) they match. */
const FIND = {
  boost: (cue) => cue === 'boost',
  go: (cue) => cue === 'go',
  crash: (cue) => cue === 'hit',
  land: (cue) => cue === 'land',
  tip: (cue) => TIP_CUES.includes(cue),
  deliver: (cue) => cue === 'deliver',
};

/**
 * Plans a ride in Node with the same steering as working/cap2.mjs and the browser's fixed step.
 * Returns the steer for each step, the state after each step, and the step count at which each mark is reached
 * (undefined when it is not reached within MAX_TICKS). A { d } mark is reached when the rider first gets there in
 * the section; a { find, plus } mark is reached `plus` steps after the first matching cue. `pilot` follows the event's
 * own lane, so the ride clears it.
 */
function planRide(seed, section, marks, pilot) {
  return withSeedRandom(seed, () => {
    const run = game.createRun('countdown', seed);
    const steers = [];
    const states = [];
    const ticks = marks.map(() => undefined);
    const firstCue = {};
    for (let n = 0; n < MAX_TICKS; n++) {
      const ramp = run.course.truck?.ramp;
      const rampTarget = ramp && run.distance > ramp.lip - 50 && run.distance < ramp.lip ? ramp.offset : undefined;
      const jump = run.course.jumps.delivery;
      const target = run.distance > 900
        ? (jump && run.distance < jump.landing ? jump.offset : run.course.deliveryOffset)
        : (pilot ? stage.eventTarget : stage.collapseTarget)(run.course, run.distance)?.offset ?? rampTarget ?? 0;
      const steer = run.phase === 'run' && run.deliveries <= run.section
        ? stage.clamp((target - run.offset) * 1.4, -1, 1)
        : 0;
      steers.push(steer);
      const cues = [];
      game.step(run, { steer }, (cue) => cues.push(cue));
      states.push({ phase: run.phase, section: run.section, distance: run.distance });
      const tick = n + 1;
      for (const cue of cues) {
        for (const [name, match] of Object.entries(FIND)) if (!(name in firstCue) && match(cue)) firstCue[name] = tick;
      }
      marks.forEach((mark, i) => {
        if (ticks[i] !== undefined || !mark) return;
        if (mark.find) {
          const at = firstCue[mark.find];
          if (at !== undefined && tick >= at + mark.plus) ticks[i] = tick;
        } else if (run.section === section && run.distance >= mark.d) {
          ticks[i] = tick;
        }
      });
      if (ticks.every((t, i) => t !== undefined || !marks[i])) break;
      if (run.phase === 'timeout' || run.phase === 'menu') break;
    }
    return { steers, states, ticks };
  });
}

/** The course of one section, for the camera points. */
function courseOf(seed, section) {
  return withSeedRandom(seed, () => stage.makeCourse(section, seed));
}

/** The road's frame at a station: centre height and the lateral and forward unit vectors in x and z. */
function frameAt(c, d) {
  const slope = c.center(d + 0.5) - c.center(d - 0.5); // x per metre of road
  const n = Math.hypot(slope, 1);
  return { cx: c.center(d), ground: c.elevation(d), lat: [1 / n, -slope / n], fwd: [slope / n, 1 / n] };
}
/** World (section) position of a point at lateral u, height y and forward f from station d. */
function pointAt(frame, d, u, y, f) {
  return [frame.cx + frame.lat[0] * u + frame.fwd[0] * f, frame.ground + y, d + frame.lat[1] * u + frame.fwd[1] * f];
}

/** Turns a view's course functions into numbers: the close-up's camera, and each mark's distance. */
function prepare(views) {
  return views.map((view) => {
    if (view.kind) return view;
    const c = courseOf(view.seed, view.section);
    if (view.cam === 'close') {
      const s = view.shot(c);
      const frame = frameAt(c, s.d);
      const eye = pointAt(frame, s.d, s.u + s.eye[0], (s.y ?? 0) + s.eye[1], s.eye[2]);
      const aim = pointAt(frame, s.d, s.u + s.aim[0], (s.y ?? 0) + s.aim[1], s.aim[2]);
      const camera = { absolute: true, eye, aim, fov: s.fov ?? 0.8 }; // section coordinates; the browser adds the origin
      return { ...view, camera, mark: { d: Math.max(0, s.d - LEAD_IN) } };
    }
    // A chase mark is { d }, { find, plus } or a function of the course that returns one of those.
    const mark = typeof view.mark === 'function' ? view.mark(c) : view.mark;
    if (mark?.d !== undefined) return { ...view, mark: { d: Math.max(0, typeof mark.d === 'function' ? mark.d(c) : mark.d) } };
    return { ...view, mark };
  });
}

/** Describes what a view's seed actually gives, so a wrong seed shows up in the manifest and the run stops. */
function describe(view, course) {
  const condition = CONDITIONS[Math.floor((view.seed >>> 0) * CONDITIONS.length / 2 ** 32)];
  return { district: course.district, condition, event: course.event, conditionOk: (view.cond ?? condition) === condition && (view.district ?? course.district) === course.district };
}

/** Counts WebGL2 draw calls, for --measure. Runs before the page's own scripts. */
function countDraws() {
  window.__drawCount = 0;
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const original = WebGL2RenderingContext.prototype[name];
    WebGL2RenderingContext.prototype[name] = function (...args) {
      window.__drawCount++;
      return original.apply(this, args);
    };
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Static server for the built game (node:http, any dist path).
// ---------------------------------------------------------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
};

function serve(dir) {
  const root = resolve(dir);
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = join(root, path.endsWith('/') ? `${path}index.html` : path);
    if (!file.startsWith(root + sep) && file !== root) { res.statusCode = 403; res.end(); return; }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) { res.statusCode = 404; res.end(); return; }
    res.setHeader('content-type', MIME[extname(file)] ?? 'application/octet-stream');
    createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

// ---------------------------------------------------------------------------------------------------------------
// Browser helpers.
// ---------------------------------------------------------------------------------------------------------------
/** A page on the manual clock (stills) or in real time (--measure, which needs the browser's own frames). */
async function openGame(browser, { seed, retro, portrait, base, clock = true, count = false }) {
  const context = await browser.newContext(portrait ? PORTRAIT : LANDSCAPE);
  await context.addInitScript((mode) => {
    if (mode) localStorage.setItem('pizza-shift-panic.graphics', mode);
  }, retro ? 'retro' : '');
  await context.addInitScript((s) => {
    Math.random = () => s / 2 ** 32;
    Object.defineProperty(document, 'fullscreenEnabled', { value: false });
  }, seed);
  if (count) await context.addInitScript(countDraws);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (clock) await page.clock.install({ time: CLOCK_START });
  await page.goto(`${base}/?manualClock`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.locator('#play:enabled').waitFor({ timeout: 120000 });
  await page.waitForTimeout(1500); // the rider model loads in real time; pausing sooner draws the scene without it (gotcha #83)
  if (clock) await page.clock.pauseAt(CLOCK_PAUSE);
  return { context, page, errors };
}

/** Lets the frame settle: real waits let shaders finish (gotcha #48), then a fixed number of clock frames. */
async function frames(page, count = 4) {
  await page.waitForTimeout(1200);
  for (let i = 0; i < count; i++) {
    await page.clock.runFor(F);
    await page.waitForTimeout(150);
  }
}

async function setHud(page, visible) {
  await page.evaluate((css) => {
    let style = document.getElementById('capture-hud');
    if (style) style.remove();
    if (css) {
      style = document.createElement('style');
      style.id = 'capture-hud';
      style.textContent = css;
      document.head.append(style);
    }
  }, visible ? '' : HIDE_HUD);
}

async function readStats(page) {
  return page.evaluate(() => {
    const s = window.sceneStats?.();
    return s ? { drawCalls: s.drawCalls, enabledMeshes: s.enabledMeshes, meshes: s.meshes } : null;
  });
}

async function shoot(page, file) {
  await page.screenshot({ path: file, type: 'jpeg', quality: 85 });
}

// ---------------------------------------------------------------------------------------------------------------
// One ride per (seed, section, mode). Every view in the ride is captured at its tick, in order.
// ---------------------------------------------------------------------------------------------------------------
async function captureRide(browser, group, out, base, manifest) {
  const { seed, section, retro, portrait, pilot } = group.key;
  const marks = group.views.map((v) => v.mark);
  const plan = planRide(seed, section, marks, pilot);
  const reached = [];
  group.views.forEach((view, i) => {
    if (plan.ticks[i] === undefined) {
      console.log(`FAILED ${view.name}: mark ${JSON.stringify(view.mark)} not reached in ${MAX_TICKS} ticks`);
      manifest.push({ name: view.name, error: `mark ${JSON.stringify(view.mark)} not reached` });
    } else reached.push({ view, tick: plan.ticks[i] });
  });
  const views = reached.sort((a, b) => a.tick - b.tick);
  if (views.length === 0) return;
  const { context, page, errors } = await openGame(browser, { seed, retro, portrait, base });
  try {
    await page.locator('#play').click();
    await page.keyboard.press('ArrowLeft');
    // The opening camera shot runs on frames, not steps. Let it finish (about 4 s), so no view keeps its roll or
    // blend. Only the camera moves here; the simulation waits for the steps below.
    for (let i = 0; i < WARM_FRAMES; i++) await page.clock.runFor(F);
    let applied = 0;
    for (const { view, tick } of views) {
      while (applied < tick) {
        const k = tick - applied <= 75 ? 1 : Math.min(20, tick - 75 - applied);
        const batch = plan.steers.slice(applied, applied + k);
        await page.evaluate((steers) => {
          let last;
          for (const s of steers) last = window.stepSimulation(1, s);
          return last;
        }, batch);
        await page.clock.runFor(F);
        applied += k;
      }
      const state = plan.states[tick - 1];
      const check = await page.evaluate(() => window.stepSimulation(0, 0));
      const syncOk = check.section === state.section && Math.abs(check.distance - state.distance) < 1e-6;
      const course = courseOf(seed, section);
      const info = describe(view, course);
      const started = Date.now();
      if (view.cam === 'close') {
        // One chase frame first: the intro's roll stays on the camera until a chase frame resets it, and a tilted horizon
        // would look like a camera fault in the close-up.
        await setHud(page, false);
        await page.evaluate(() => window.setCamera());
        await page.clock.runFor(F);
        await page.evaluate((v) => window.setCamera(v), view.camera);
      } else {
        await setHud(page, true);
        await page.evaluate(() => window.setCamera());
      }
      await frames(page);
      const stats = await readStats(page);
      const file = join(out, `${view.name}.jpg`);
      await shoot(page, file);
      if (view.cam === 'close') await page.evaluate(() => window.setCamera());
      manifest.push({
        name: view.name, seed, section, tick, distance: +state.distance.toFixed(2), phase: state.phase,
        cam: view.cam, retro: !!retro, portrait: !!portrait, cue: view.mark.find ?? null, syncOk,
        conditionOk: info.conditionOk, district: info.district, condition: info.condition, event: info.event,
        drawCalls: stats?.drawCalls ?? null, enabledMeshes: stats?.enabledMeshes ?? null,
        seconds: +((Date.now() - started) / 1000).toFixed(1),
      });
      console.log(`${view.name.padEnd(26)} seed ${seed} s${section} tick ${tick} ${info.district} ${info.condition} sync ${syncOk ? 'ok' : 'MISMATCH'}`);
    }
    if (errors.length) console.log(`  page errors in ${seed}/${section}: ${errors.slice(0, 3).join(' | ')}`);
  } finally {
    await context.close();
  }
}

/** Menu views (title, garage): no ride, the clock pauses on the menu. */
async function captureMenu(browser, view, out, base, manifest) {
  const { context, page, errors } = await openGame(browser, { seed: 1, retro: view.retro, portrait: view.portrait, base });
  try {
    if (view.kind === 'garage') {
      await page.locator('#garage').click({ timeout: 20000 });
      await page.locator(view.group ?? '#group-rider').click({ timeout: 20000 });
      await page.locator(view.slot ?? '#slot-jacket').click({ timeout: 20000 });
    }
    await frames(page);
    await shoot(page, join(out, `${view.name}.jpg`));
    manifest.push({ name: view.name, kind: view.kind, portrait: !!view.portrait, retro: !!view.retro, syncOk: null, conditionOk: true });
    console.log(`${view.name.padEnd(26)} menu ${view.kind}`);
  } finally {
    if (errors.length) console.log(`  page errors in ${view.name}: ${errors.slice(0, 3).join(' | ')}`);
    await context.close();
  }
}

async function pool(items, size, task) {
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length) await task(items[next++]);
  }));
}

function groupViews(views) {
  const groups = new Map();
  for (const view of views) {
    if (view.kind) continue;
    const key = `${view.seed}/${view.section}/${view.retro ? 'retro' : 'sharp'}/${view.portrait ? 'portrait' : 'land'}/${view.pilot ?? false}`;
    if (!groups.has(key)) groups.set(key, { key: { seed: view.seed, section: view.section, retro: view.retro, portrait: view.portrait, pilot: view.pilot }, views: [] });
    groups.get(key).views.push(view);
  }
  return [...groups.values()];
}

export async function capture(dist, out, { only, measure }) {
  mkdirSync(out, { recursive: true });
  const server = await serve(dist);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: CHROMIUM_ARGS });
  const manifest = [];
  const selected = prepare(VIEWS).filter((view) => !only || only.some((name) => (name.endsWith('*') ? view.name.startsWith(name.slice(0, -1)) : name === view.name)));
  try {
    if (measure) {
      // Measurements run alone: nothing else may use the GPU while they run.
      await measureFrames(browser, base, dist, out);
      return manifest;
    }
    const menus = selected.filter((view) => view.kind);
    const rides = groupViews(selected);
    const jobs = [...rides.map((group) => ({ group })), ...menus.map((view) => ({ view }))];
    await pool(jobs, 3, async (job) => {
      try {
        if (job.group) await captureRide(browser, job.group, out, base, manifest);
        else await captureMenu(browser, job.view, out, base, manifest);
      } catch (error) {
        console.log(`FAILED ${job.group ? JSON.stringify(job.group.key) : job.view.name}: ${error.message}`);
        manifest.push({ error: error.message, ...(job.view ? { name: job.view.name } : { ride: job.group.key }) });
      }
    });
    manifest.sort((a, b) => String(a.name ?? '').localeCompare(String(b.name ?? '')));
    writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
  } finally {
    await limit('browser close', 30000, browser.close()).catch((error) => console.log(`browser close: ${error.message}`));
    server.close();
  }
  return manifest;
}

// ---------------------------------------------------------------------------------------------------------------
// Measurements, run one at a time with nothing else on the GPU.
// ---------------------------------------------------------------------------------------------------------------
export const MEASURE_VIEWS = ['downtown-day-a', 'downtown-day-b', 'port-electric-day-a', 'night-market-day-a',
  'beach-boulevard-day-a', 'beach-boulevard-day-b', 'night-market-night', 'downtown-rain', 'downtown-snow'];
// downtown-night is left out: its measurement hung in the page with no error (see baseline/README.md).

function gpuSnapshot() {
  try {
    return execFileSync('nvidia-smi', ['--query-gpu=name,utilization.gpu,memory.used', '--format=csv,noheader'], { encoding: 'utf8' }).trim();
  } catch {
    return 'nvidia-smi unavailable';
  }
}

function folderBytes(dir) {
  let total = 0;
  let images = 0;
  let count = 0;
  const walk = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) walk(path);
      else {
        const size = statSync(path).size;
        total += size;
        count++;
        if (/\.(png|webp|jpg)$/i.test(entry.name)) images += size;
      }
    }
  };
  walk(dir);
  return { total, images, count };
}

/** Rejects if a page call takes longer than ms, so one hung page cannot stop the whole measurement. */
function limit(label, ms, promise) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, no) => { timer = setTimeout(() => no(new Error(`${label} took over ${ms / 1000} s`)), ms); }),
  ]).finally(() => clearTimeout(timer));
}

async function measureFrames(browser, base, dist, out) {
  const gpuBefore = gpuSnapshot();
  const results = { renderer: null, gpuBefore, views: [], ride: [], dist: folderBytes(dist) };
  const views = prepare(VIEWS).filter((view) => MEASURE_VIEWS.includes(view.name));
  for (const view of views) {
    const plan = planRide(view.seed, view.section, [view.mark]);
    const { context, page } = await openGame(browser, { seed: view.seed, retro: view.retro, portrait: view.portrait, base, clock: false, count: true });
    try {
      await page.locator('#play').click();
      await page.keyboard.press('ArrowLeft');
      if (!results.renderer) {
        results.renderer = await page.evaluate(() => {
          const gl = document.createElement('canvas').getContext('webgl2');
          const info = gl.getExtension('WEBGL_debug_renderer_info');
          return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
        });
      }
      // Steer to the view without the clock, then measure frames with real time.
      if (plan.ticks[0] === undefined) throw new Error(`${view.name}: mark not reached`);
      await page.evaluate((steers) => { for (const s of steers) window.stepSimulation(1, s); }, plan.steers.slice(0, plan.ticks[0]));
      if (view.cam === 'close') await page.evaluate((v) => window.setCamera(v), view.camera);
      const draws = await limit(`${view.name} frames`, 120000, page.evaluate(async () => {
        const canvas = document.getElementById('road');
        const gl = canvas.getContext('webgl2');
        const pixel = new Uint8Array(4);
        const counter = () => window.__drawCount ?? 0;
        const frame = () => new Promise((ok, no) => {
          const timer = setTimeout(() => no(new Error('no animation frame within 3 s')), 3000);
          requestAnimationFrame(() => { clearTimeout(timer); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); ok(); });
        });
        for (let i = 0; i < 10; i++) await frame();
        const before = counter();
        const sample = [];
        for (let i = 0; i < 30; i++) {
          const t0 = performance.now();
          await frame();
          sample.push(performance.now() - t0);
        }
        const perFrame = (counter() - before) / 30;
        const stats = window.sceneStats?.();
        return { perFrame, babylonDraws: stats?.drawCalls ?? null, sample };
      }));
      const sorted = [...draws.sample].sort((a, b) => a - b);
      results.views.push({ name: view.name, webglDrawCallsPerFrame: +draws.perFrame.toFixed(1), babylonDrawCalls: draws.babylonDraws, frameMedianMs: +sorted[15].toFixed(2), frameP95Ms: +sorted[28].toFixed(2) });
      console.log(`measure ${view.name}: draws ${draws.perFrame.toFixed(1)}, frame median ${sorted[15].toFixed(2)} ms`);
    } catch (error) {
      console.log(`FAILED measure ${view.name}: ${error.message}`);
      results.views.push({ name: view.name, error: error.message });
    } finally {
      await limit('context close', 30000, context.close()).catch(() => {});
    }
  }
  // Real-time ride, frame deltas per perf-district.mjs (portrait, Retro, 4x CPU throttle, to 900 m).
  for (const seed of [SEED.downtownDayA, SEED.marketDayA]) {
    const plan = planRide(seed, 0, [{ d: 900 }]);
    for (let run = 0; run < 3; run++) {
      try {
      const context = await browser.newContext(PORTRAIT);
      await context.addInitScript((mode) => localStorage.setItem('pizza-shift-panic.graphics', mode), 'retro');
      await context.addInitScript((s) => { Math.random = () => s / 2 ** 32; }, seed);
      const page = await context.newPage();
      console.log(`ride ${seed} run ${run + 1}: opening`);
      const cdp = await limit('cdp session', 30000, context.newCDPSession(page));
      await limit('cpu throttle', 30000, cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }));
      await page.goto(`${base}/?manualClock`, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await page.locator('#play').click();
      const deltas = await limit(`ride ${seed} run ${run + 1}`, 240000, page.evaluate(async (steers) => {
        const frame = () => new Promise((ok, no) => {
          const timer = setTimeout(() => no(new Error('no animation frame within 3 s')), 3000);
          requestAnimationFrame((t) => { clearTimeout(timer); ok(t); });
        });
        let last = await frame();
        const out = [];
        for (let i = 0; i < steers.length; i++) {
          const s = window.stepSimulation(1, steers[i]);
          const now = await frame();
          out.push(now - last);
          last = now;
          if (s.distance >= 900 && s.section === 0) break;
        }
        return out;
      }, plan.steers));
      const d = deltas.slice(30);
      const sorted = [...d].sort((a, b) => a - b);
      results.ride.push({ seed, run: run + 1, frames: d.length, over34ms: +(100 * d.filter((x) => x > 34).length / d.length).toFixed(2), p50: +sorted[Math.floor(d.length / 2)].toFixed(1), p95: +sorted[Math.floor(d.length * 0.95)].toFixed(1) });
      await limit('ride context close', 30000, context.close()).catch(() => {});
    } catch (error) {
      console.log(`FAILED ride ${seed} run ${run + 1}: ${error.message}`);
      results.ride.push({ seed, run: run + 1, error: error.message });
    }
    }
  }
  results.gpuAfter = gpuSnapshot();
  writeFileSync(join(out, 'measurements.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results.ride));
}

// ---------------------------------------------------------------------------------------------------------------
// Side-by-side sheet and per-view pixel difference.
// ---------------------------------------------------------------------------------------------------------------
async function sheet(before, after, outFile, names) {
  const list = names ?? readdirSync(before).filter((f) => f.endsWith('.jpg')).map((f) => f.slice(0, -4)).sort();
  const page = `${join(ROOT, 'test-results')}/sheet.html`;
  const cells = list.map((name) => `<figure><figcaption>${name}</figcaption><div><img src="${pathToFileURL(join(before, name + '.jpg')).href}"><img src="${pathToFileURL(join(after, name + '.jpg')).href}"></div></figure>`).join('');
  writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#222;color:#fff;font:14px sans-serif;width:1600px}figure{margin:0 0 12px;padding:8px}figcaption{margin-bottom:4px;font-weight:bold}div{display:flex;gap:8px}img{width:790px;height:auto;display:block}</style><p style="margin:8px">left: before, right: after</p>${cells}`);
  const browser = await chromium.launch({ args: CHROMIUM_ARGS });
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const tab = await context.newPage();
  await tab.goto(pathToFileURL(page).href);
  await tab.waitForTimeout(300);
  await tab.screenshot({ path: outFile, type: 'jpeg', quality: 85, fullPage: true });
  await browser.close();
  console.log(`sheet ${list.length} views -> ${outFile}`);
}


/** A labelled grid of one folder's views, to review many at once. */
async function grid(folder, outFile, names, columns = 3) {
  const list = names ?? readdirSync(folder).filter((f) => f.endsWith('.jpg')).map((f) => f.slice(0, -4)).sort();
  const page = join(ROOT, 'test-results', 'grid.html');
  const cells = list.map((name) => `<figure><figcaption>${name}</figcaption><img src="${pathToFileURL(join(folder, name + '.jpg')).href}"></figure>`).join('');
  writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#222;color:#fff;font:14px sans-serif;width:${columns * 640}px}figure{margin:0;padding:6px}figcaption{margin-bottom:3px;font-weight:bold}img{width:628px;height:auto;display:block}main{display:grid;grid-template-columns:repeat(${columns},1fr)}</style><main>${cells}</main>`);
  const browser = await chromium.launch({ args: CHROMIUM_ARGS });
  const tab = await (await browser.newContext({ viewport: { width: columns * 640, height: 900 } })).newPage();
  await tab.goto(pathToFileURL(page).href);
  await tab.waitForTimeout(400);
  await tab.screenshot({ path: outFile, type: 'jpeg', quality: 85, fullPage: true });
  await browser.close();
  console.log(`grid ${list.length} views -> ${outFile}`);
}

async function diff(a, b) {
  const names = readdirSync(a).filter((f) => f.endsWith('.jpg')).sort();
  const browser = await chromium.launch({ args: [...CHROMIUM_ARGS, '--allow-file-access-from-files'] });
  const page = await browser.newPage();
  const html = join(ROOT, 'test-results', 'diff.html');
  writeFileSync(html, '<!doctype html><canvas id="c"></canvas>');
  await page.goto(pathToFileURL(html).href);
  const rows = [];
  for (const name of names) {
    const fa = join(a, name);
    const fb = join(b, name);
    if (!existsSync(fb)) { rows.push({ name, status: 'missing in B' }); continue; }
    const same = readFileSync(fa).equals(readFileSync(fb));
    if (same) { rows.push({ name, status: 'identical bytes', meanAbs: 0, changedPct: 0 }); continue; }
    const result = await page.evaluate(async ([ua, ub]) => {
      const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
      const [ia, ib] = await Promise.all([load(ua), load(ub)]);
      const w = Math.min(ia.width, ib.width), h = Math.min(ia.height, ib.height);
      const c = document.getElementById('c');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(ia, 0, 0, w, h); const da = ctx.getImageData(0, 0, w, h).data;
      ctx.clearRect(0, 0, w, h); ctx.drawImage(ib, 0, 0, w, h); const db = ctx.getImageData(0, 0, w, h).data;
      let sum = 0, changed = 0;
      for (let i = 0; i < da.length; i += 4) {
        const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
        sum += (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])) / 3;
        if (d > 16) changed++;
      }
      return { meanAbs: sum / (da.length / 4), changedPct: 100 * changed / (da.length / 4), size: [ia.width, ia.height, ib.width, ib.height] };
    }, [pathToFileURL(fa).href, pathToFileURL(fb).href]);
    rows.push({ name, status: 'pixels differ', ...result });
  }
  await browser.close();
  for (const row of rows) {
    const extra = row.meanAbs === undefined ? '' : `  mean ${row.meanAbs.toFixed(3)}  changed>16 ${row.changedPct.toFixed(3)}%`;
    console.log(`${row.name.padEnd(30)} ${row.status}${extra}`);
  }
  return rows;
}

// ---------------------------------------------------------------------------------------------------------------
// Command line.
// ---------------------------------------------------------------------------------------------------------------
const argv = process.argv.slice(2);
if (argv[0] === '--sheet') {
  const [before, after, outFile, names] = argv.slice(1);
  await sheet(before, after, outFile, names ? names.split(',') : undefined);
} else if (argv[0] === '--grid') {
  const [folder, outFile, names] = argv.slice(1);
  await grid(folder, outFile, names ? names.split(',') : undefined);
} else if (argv[0] === '--diff') {
  await diff(argv[1], argv[2]);
} else if (argv.length >= 2) {
  const [dist, out] = argv;
  const flag = (name) => argv.indexOf(name);
  const only = flag('--only') >= 0 ? argv[flag('--only') + 1].split(',') : undefined;
  const measure = flag('--measure') >= 0;
  const started = Date.now();
  const manifest = await capture(resolve(dist), resolve(out), { only, measure });
  const failed = manifest.filter((m) => m.error);
  console.log(`done: ${manifest.length - failed.length} views, ${failed.length} failed, ${((Date.now() - started) / 1000).toFixed(0)} s`);
  process.exitCode = failed.length ? 1 : 0;
} else {
  console.log('usage: capture.mjs <dist> <out> [--only a,b] [--measure] | --sheet <before> <after> <out.jpg> [names] | --diff <a> <b>');
  process.exitCode = 2;
}
