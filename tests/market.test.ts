import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, retryRun, step, TOP_SPEED, WIPEOUT_PENALTY } from '../src/game.ts';
import { createHash } from 'node:crypto';
import type { Cue, Run } from '../src/game.ts';
import {
  clamp, DISTRICT_POOL, DISTRICTS, districtFor, eventTarget, FOODCART_TOP, FREIGHT_SETTLE, freightPose, hazardOffset,
  FOODCART_TOP_SPEED, KERB_NARROWING, makeCourse, megaEvent, PAD_HALF_LENGTH, SQUEEZE_AWNINGS, SQUEEZE_OVERLAP, TRACK_END,
  BAY_SCORE_START, setEventStart,
} from '../src/stage.ts';
import type { Course, DistrictId } from '../src/stage.ts';
import { drive } from './order-driver.ts';
import { LEGACY_EVENTS } from './seeds.ts';

// Hand-picked seeds assume the event sits in the opening; pin it there for this file.
setEventStart(0);

const SEEDS = Array.from({ length: 400 }, (_, seed) => seed);

/** First seed whose given delivery is a Neon Night Market course. */
function marketSeed(section: number, from = 0) {
  for (let seed = from; ; seed++) if (districtFor(section, seed) === 'night-market') return seed;
}

function place(course: Course, section: number, distance: number, offset = 0, speed = TOP_SPEED) {
  const run = createRun('run', course.seed);
  Object.assign(run, {
    section, deliveries: section, course, distance, offset, speed, boost: speed > TOP_SPEED ? 10 : 0, boostSpeed: speed,
    hazardAges: course.hazards.map(() => -1), hazardGaps: course.hazards.map(() => Infinity), truckOutcome: 'clear',
  });
  return run;
}

function ride(run: Run, until: number, aim: (run: Run) => number, height?: number) {
  const cues: Cue[] = [];
  while (run.phase === 'run' && run.distance < until) {
    if (height !== undefined) Object.assign(run, { airHeight: height, airVelocity: 0 });
    step(run, { steer: clamp((aim(run) - run.offset) * 2, -1, 1) }, cue => cues.push(cue));
  }
  return cues;
}

test('districts follow a seeded chain from delivery one with no repeats and an even spread', () => {
  assert.deepEqual(DISTRICT_POOL, ['downtown', 'port-electric', 'night-market', 'beach-boulevard']);
  const counts = new Map<DistrictId, number>();
  let sameAsEvent = 0;
  for (const seed of SEEDS) {
    for (let section = 0; section < 10; section++) {
      const id = districtFor(section, seed);
      assert.equal(id, districtFor(section, seed));
      assert.ok(DISTRICT_POOL.includes(id));
      if (section) assert.notEqual(id, districtFor(section - 1, seed), `seed ${seed}, delivery ${section + 1}`);
      counts.set(id, (counts.get(id) ?? 0) + 1);
      if (section === 0) sameAsEvent += Number(megaEvent(0, seed) === 'truck' && id === 'downtown');
    }
  }
  const total = SEEDS.length * 10;
  for (const id of DISTRICT_POOL) {
    const share = (counts.get(id) ?? 0) / total;
    assert.ok(Math.abs(share - 1 / DISTRICT_POOL.length) < 0.03, `${id} ${share.toFixed(3)}`);
  }
  // Independent salts: a truck opening says little about a Downtown opening.
  assert.ok(sameAsEvent > 10 && sameAsEvent < 70, String(sameAsEvent));
  // Delivery one can open in any district, and still has no freight.
  assert.equal(new Set(SEEDS.map(seed => districtFor(0, seed))).size, DISTRICT_POOL.length);
  assert.equal(makeCourse(0, marketSeed(0)).freight, undefined);
  assert.equal(makeCourse(0, marketSeed(0)).districtId, 'night-market');
});

test('a market course keeps the shared layout and only adds its own obstacles', () => {
  for (const seed of SEEDS.slice(0, 120)) {
    for (const section of [1, 4]) {
      const town = makeCourse(section, seed, 'downtown');
      const market = makeCourse(section, seed, 'night-market');
      assert.deepEqual(market.sections, town.sections);
      assert.deepEqual(market.ramps, town.ramps);
      assert.deepEqual(market.pads, town.pads);
      assert.equal(market.event, town.event);
      assert.equal(market.deliveryOffset, town.deliveryOffset);
      for (let d = 0; d <= TRACK_END; d += 7) {
        assert.equal(market.center(d), town.center(d));
        assert.equal(market.elevation(d), town.elevation(d));
        const narrowing = town.roadWidth(d) - market.roadWidth(d);
        const inKerb = market.kerbs.some(kerb => d >= kerb.start - 1 && d <= kerb.end + 1);
        assert.ok(inKerb ? narrowing >= 0 && narrowing <= KERB_NARROWING + 1e-9 : Math.abs(narrowing) < 1e-9, `${seed}/${section} at ${d}`);
      }
      // Shared hazards are unchanged apart from pedestrian crossings a food cart replaces, and parked
      // obstacles pulled in from the stall fronts so they stay on the narrowed road.
      const shared = market.hazards.filter(h => h.kind !== 'foodcart');
      const key = (h: { kind: string; distance: number }) => h.kind + h.distance;
      const dropped = town.hazards.filter(h => !shared.some(s => key(s) === key(h)));
      // The squeeze ends at 434 m, so its traffic gap runs 14 m further than the 420 m gates.
      const window = market.freight!.distance + 32;
      assert.ok(dropped.every(h => h.kind === 'pedestrian' || (h.distance > town.freight!.distance + 32 && h.distance <= window)), `${seed}/${section}`);
      for (const hazard of shared) {
        const before = town.hazards.find(h => key(h) === key(hazard))!;
        assert.ok(before, `${seed}/${section}`);
        if (JSON.stringify(before) === JSON.stringify(hazard)) continue;
        assert.ok(!hazard.crossing && Math.abs(hazard.offset) <= market.roadWidth(hazard.distance) - 1.5 + 1e-9, `${seed}/${section}`);
        assert.ok(market.kerbs.some(kerb => hazard.distance > kerb.start - 1 && hazard.distance < kerb.end + 1));
      }
      assert.equal(town.kerbs.length, 0);
      assert.ok(town.hazards.every(h => h.kind !== 'foodcart'));
    }
  }
});

test('carts and kerbs keep clear of ramps, pads, the bay, crossings, the freight window and the mega event', () => {
  let carts = 0, courses = 0, kerbs = 0, enough = 0;
  for (const seed of SEEDS) {
    for (const section of [1, 2, 3, 6]) {
      const course = makeCourse(section, seed, 'night-market');
      courses++;
      const freight = course.freight!;
      const cartList = course.hazards.filter(h => h.kind === 'foodcart');
      carts += cartList.length;
      kerbs += course.kerbs.length;
      if (cartList.length >= 2) enough++;
      const spans = [
        ...course.ramps.map(r => [r.lip - r.length - 10, (r.landing ?? r.lip) + 6]),
        ...course.pads.map(p => [p.distance - PAD_HALF_LENGTH - 4, p.distance + PAD_HALF_LENGTH + 4]),
        ...course.features.map(f => [f.start - 10, f.end + 8]),
        [freight.warning - 8, freight.distance + 32],
        [BAY_SCORE_START - 70, TRACK_END],
      ];
      const trace = `seed ${seed}, delivery ${section + 1}`;
      for (const cart of cartList) {
        assert.ok(spans.every(([a, b]) => cart.distance < a || cart.distance > b), trace + ' cart ' + cart.distance);
        assert.ok(course.elevation(cart.distance) - course.elevation(cart.distance + 30) >= 0.3 - 1e-9, trace + ' downhill');
        assert.ok(course.hazards.every(h => h.kind !== 'pedestrian' || Math.abs(h.distance - cart.distance) >= 40), trace);
        assert.ok(cart.distance >= 230, trace);
      }
      for (const kerb of course.kerbs) {
        assert.ok(spans.every(([a, b]) => kerb.end < a || kerb.start > b), trace + ' kerb ' + JSON.stringify(kerb));
        // Even on the narrow street a parked taxi (1.5 m half width, kept 1.5 m from the edge) leaves a lane
        // of more than 7 m beside it.
        for (let d = kerb.start; d <= kerb.end; d++) assert.ok(course.roadWidth(d) >= 5.25 - 1e-9, trace);
      }
    }
  }
  assert.ok(enough / courses > 0.8, `courses with two or three carts: ${enough}/${courses}`);
  assert.ok(carts / courses >= 2 && carts / courses <= 3, String(carts / courses));
  assert.ok(kerbs / courses > 0.8, String(kerbs / courses));
});

test('a food cart rings, passes the centre line, hits a rider on its side and clears a full jump', () => {
  const seed = marketSeed(3);
  const course = makeCourse(3, seed);
  const index = course.hazards.findIndex(h => h.kind === 'foodcart');
  const cart = course.hazards[index];
  const toward = Math.sign(cart.crossing!) * 3;
  for (const [name, speed, aim, height, hits] of [
    ['centre line', TOP_SPEED, 0, undefined, 0],
    ['centre line boosted', 48, 0, undefined, 0],
    ['close call', TOP_SPEED, toward * 0.25, undefined, 0],
    ['toward its far curb', TOP_SPEED, toward, undefined, 1],
    ['jump above it', TOP_SPEED, toward, FOODCART_TOP + 0.05, 0],
    ['jump too low', TOP_SPEED, toward, FOODCART_TOP - 0.1, 1],
  ] as const) {
    const run = place(course, 3, cart.distance - 50, aim, speed);
    const cues = ride(run, cart.distance + 8, () => aim, height);
    assert.ok(cues.includes('cartBell'), name);
    assert.ok(run.hazardAges[index] > 0, name);
    assert.equal(run.hits, hits, name);
    if (hits) assert.equal(run.contact, 'foodcart', name);
    // Holding the centre line passes the cart outside the close-call range. Leaning into its path earns one.
    if (!hits && height === undefined) {
      assert.equal(run.hazardGaps[index] < 1.8, name === 'close call', name + ' gap ' + run.hazardGaps[index].toFixed(2));
    }
  }
  // The cart rolls from curb to curb.
  assert.equal(hazardOffset(cart, 0), cart.offset);
  assert.ok(Math.abs(hazardOffset(cart, 99) + cart.offset) < 1e-9);
});

function squeezeRun(section: number, seed = marketSeed(section)) {
  const course = makeCourse(section, seed);
  assert.equal(course.freight?.kind, 'squeeze');
  return { course, event: course.freight! };
}

test('the stall squeeze settles before 405 m and its awnings overlap the centre from opposite curbs', () => {
  for (const seed of SEEDS.slice(0, 200)) {
    for (const section of [1, 5]) {
      const course = makeCourse(section, seed, 'night-market');
      const event = course.freight!;
      assert.equal(event.kind, 'squeeze');
      assert.deepEqual(event.panels.map(p => p.distance), [...SQUEEZE_AWNINGS]);
      assert.equal(event.panels[0].side, -event.panels[1].side!);
      assert.equal(event.distance, SQUEEZE_AWNINGS[1]);
      assert.equal(FREIGHT_SETTLE, 405);
      assert.deepEqual(freightPose(event, FREIGHT_SETTLE), freightPose(event, event.distance));
      assert.ok(freightPose(event, FREIGHT_SETTLE).every(p => p.fold === 1));
      assert.ok(freightPose(event, event.warning).every(p => p.fold === 0));
      for (const [i, panel] of event.panels.entries()) {
        // Reaches from the curb to SQUEEZE_OVERLAP past the centre, the lane guide lies wholly outside it.
        assert.ok(Math.abs(panel.offset - panel.side! * (panel.width / 2 - SQUEEZE_OVERLAP)) < 1e-9);
        // Without the alley each awning reaches the rider's edge. The alley stays a high-risk bypass.
        if (!course.alley) assert.ok(panel.side! * panel.offset + panel.width / 2 >= course.roadWidth(panel.distance) - 0.55);
        const lane = event.lanes[i];
        assert.equal(Math.sign(lane.offset), -panel.side!);
        assert.ok(Math.abs(lane.offset - panel.offset) - 1.65 >= panel.width / 2 + 0.52 - 0.6, `guide ${seed}`);
      }
      assert.equal(event.target, event.lanes[0].offset);
    }
  }
});

test('the squeeze slalom clears once at street and boosted speed, and each awning can be hit', () => {
  for (const section of [1, 6]) {
    const { course, event } = squeezeRun(section);
    const guide = (run: Run) => eventTarget(run.course, run.distance)?.offset ?? 0;
    for (const speed of [TOP_SPEED, 48]) {
      const run = place(course, section, event.warning - 10, 0, speed);
      const cues = ride(run, event.distance + 20, guide);
      assert.deepEqual(cues.filter(c => c.startsWith('freight') || c === 'awning'), ['freightWarning', 'awning', 'freightClear'], `${section} ${speed}`);
      assert.equal(run.hits, 0);
      assert.equal(run.score, 300);
    }
    for (const [awning, aim] of [[0, -event.lanes[0].offset], [1, event.lanes[0].offset]] as const) {
      const run = place(course, section, event.warning - 10);
      const cues = ride(run, event.distance + 20, () => aim);
      assert.deepEqual(cues.filter(c => c.startsWith('freight')), ['freightWarning', 'freightHit'], `awning ${awning}`);
      assert.equal(run.hits, 1);
      assert.equal(run.contact, 'squeeze');
      assert.equal(run.freightOutcome, 'hit');
      assert.equal(run.score, 0);
      assert.ok(Math.abs(run.elapsed - run.totalTime - WIPEOUT_PENALTY) < .001);
      const hitAt = awning ? SQUEEZE_AWNINGS[1] : SQUEEZE_AWNINGS[0];
      assert.ok(Math.abs(run.crash!.distance - hitAt) <= 1.25 + 1, `contact at ${run.crash!.distance} for awning ${awning}`);
      assert.equal(retryRun(run, course.seed, true).freightOutcome, undefined);
    }
  }
});

test('the squeeze resets through the connector into the next delivery', () => {
  // Delivery two is a market course and the driver still makes the bay after the awning hit.
  // Seed 14: seed 5 now crashes a van on delivery one, so no boost carries into delivery two and the awning hit times out.
  const seed = 14;
  assert.equal(districtFor(1, seed), 'night-market');
  assert.notEqual(megaEvent(1, seed), 'collapse');
  const run = createRun('run', seed);
  const first = drive(run, false);
  assert.equal(first.run.phase, 'delivery');
  for (let frame = 0; frame < 900 && run.section === 0; frame++) step(run, { steer: 0 }, () => {});
  assert.equal(run.course.districtId, 'night-market');
  // Crash into the first awning, then deliver and ride through the connector.
  const event = run.course.freight!;
  const cues: Cue[] = [];
  while (run.phase === 'run' && run.distance < event.distance + 5) {
    step(run, { steer: clamp((-event.lanes[0].offset - run.offset) * 2, -1, 1) }, cue => cues.push(cue));
  }
  assert.deepEqual(cues.filter(c => c.startsWith('freight')), ['freightWarning', 'freightHit']);
  drive(run, false);
  assert.equal(run.phase, 'delivery');
  for (let frame = 0; frame < 900 && run.section === 1; frame++) step(run, { steer: 0 }, () => {});
  assert.equal(run.section, 2);
  assert.equal(run.freightOutcome, undefined);
  assert.notEqual(run.course.districtId, 'night-market');
  assert.ok(run.hazardAges.every(age => age === -1));
});

test('the squeeze hint names the open side first', () => {
  for (const seed of SEEDS.slice(0, 60)) {
    const event = makeCourse(2, seed, 'night-market').freight!;
    const first = event.target < 0 ? 'LEFT' : 'RIGHT';
    assert.equal(Math.sign(event.target), -event.panels[0].side!, first);
    assert.equal(Math.sign(event.lanes[1].offset), -Math.sign(event.target));
  }
});

test('the food cart timing uses the game top speed', () => {
  assert.equal(FOODCART_TOP_SPEED, TOP_SPEED);
});

// Layout hashes for Downtown and Port Electric, with the event pinned to start 0 as this file does. They were
// regenerated when mega event placement landed: the previous values matched the pre-placement course, and sections
// and freight still match it. Opening grades and each event's window now shape the shared layout, and the course no
// longer depends on which event was chosen. A change here means a shared course changed for every district.
const GOLDEN: Record<string, string> = {
  "1/1/downtown":"5709a355feeb6fb0",
  "1/1/port-electric":"90315e9f6e4fcee9",
  "1/2/downtown":"ba951170b33d5270",
  "1/2/port-electric":"979725fe04e761dc",
  "1/5/downtown":"1458f1291dd9231c",
  "1/5/port-electric":"f4c8579bfdaf6088",
  "18/1/downtown":"4d93332656a2bd09",
  "18/1/port-electric":"839eea6943553750",
  "18/2/downtown":"4a04f100c7feaa90",
  "18/2/port-electric":"fd6a6bcbfaf998c3",
  "18/5/downtown":"f0e5004716d8b57b",
  "18/5/port-electric":"7e28935bbe1c53c2",
  "1250/1/downtown":"ebe106d2cb9fa711",
  "1250/1/port-electric":"d0b846423cada244",
  "1250/2/downtown":"c19a23d697785aa9",
  "1250/2/port-electric":"685e24fd56fa4635",
  "1250/5/downtown":"30c279b6f958398c",
  "1250/5/port-electric":"f58f7f0e4c716773",
  "448778/1/downtown":"99b963c20acaebfe",
  "448778/1/port-electric":"ccb0154e06c36787",
  "448778/2/downtown":"0122a9809b9e2c3c",
  "448778/2/port-electric":"13feee49dcb63981",
  "448778/5/downtown":"5874386f65401328",
  "448778/5/port-electric":"074384a9890085ef",
};
function layoutHash(course: Course) {
  const data = { hazards: course.hazards, ramps: course.ramps, pads: course.pads, sections: course.sections,
    width: Array.from({ length: 51 }, (_, i) => [course.roadWidth(i * 20), course.center(i * 20), course.elevation(i * 20)]),
    freight: course.freight };
  return createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16);
}
test('Downtown and Port Electric layouts match the pre-registry courses for the same opening events', () => {
  const hashes = Object.fromEntries([1, 18, 1250, 448778].flatMap(seed => [1, 2, 5].flatMap(section =>
    (['downtown', 'port-electric'] as const).map(id => [`${seed}/${section}/${id}`,
      layoutHash(makeCourse(section, seed, id, megaEvent(section, seed, LEGACY_EVENTS)))]))));
  if (process.env.PRINT_GOLDEN) console.log(JSON.stringify(hashes));
  assert.deepEqual(hashes, GOLDEN);
});
