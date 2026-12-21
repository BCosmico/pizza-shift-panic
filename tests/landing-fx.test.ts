import assert from 'node:assert/strict';
import test from 'node:test';
import { carried, createLandingFx, HARD_IMPACT, landingCount, landingStyle, MAX_PARTICLES } from '../src/landing-fx.ts';

const frames = { dust: 14, splash: 25, spark: 6, sand: 42 };

function recorder() {
  const added: { frame: number; y: number; alpha: number }[] = [];
  return { added, add: (frame: number, _x: number, y: number, _z: number, _size: number, alpha = 1) => { added.push({ frame, y, alpha }); } };
}

test('the response follows known surface data and defaults to dust', () => {
  assert.equal(landingStyle({ surface: 'road', impact: 8 }), 'dust');
  assert.equal(landingStyle({ surface: 'road', impact: 8 }, 0.2), 'dust', 'a drizzle is not a puddle');
  assert.equal(landingStyle({ surface: 'road', impact: 8 }, 0.9), 'spray', 'heavy rain wets the road');
  assert.equal(landingStyle({ surface: 'wet', impact: 2 }, 0), 'spray');
  assert.equal(landingStyle({ surface: 'metal', impact: HARD_IMPACT + 1 }), 'sparks');
  assert.equal(landingStyle({ surface: 'metal', impact: 1 }), 'dust');
  assert.equal(landingStyle({ surface: 'roof', impact: HARD_IMPACT + 1 }), 'sparks');
  assert.equal(landingStyle({ surface: 'roof', impact: 1 }, 1), 'dust');
  assert.equal(landingStyle({ surface: 'mystery' as never, impact: 9 }, 1), 'dust');
  assert.equal(landingStyle({ surface: 'sand', impact: 8 }), 'sand');
  assert.equal(landingStyle({ surface: 'sand', impact: 8 }, 1), 'sand', 'a drift sprays sand even in rain');
});

test('a landing spawns at most six sprites from a fixed pool, using the right atlas frames', () => {
  for (const impact of [0.1, 5, 40]) assert.ok(landingCount(impact) >= 3 && landingCount(impact) <= MAX_PARTICLES);
  const sprites = recorder();
  const fx = createLandingFx(sprites, frames);
  assert.equal(fx.spawn('dust', 40, 0, 1, 0, 1, 0), MAX_PARTICLES);
  fx.draw(0.1);
  assert.ok(sprites.added.length <= MAX_PARTICLES);
  assert.ok(sprites.added.every(s => s.frame >= frames.dust && s.frame < frames.dust + 3));
  // Spam: the pool never grows beyond its capacity.
  for (let i = 0; i < 20; i++) fx.spawn('sparks', 40, 0, 1, 0, 1, 0);
  assert.ok(fx.active <= fx.capacity);
  sprites.added.length = 0;
  fx.draw(0.01);
  assert.ok(sprites.added.length <= fx.capacity);
  fx.clear();
  assert.equal(fx.active, 0);
});

test('every style frees its particles by itself and uses its own frames', () => {
  for (const [style, base, span] of [['dust', frames.dust, 3], ['spray', frames.splash, 3], ['sparks', frames.spark, 2], ['sand', frames.sand, 3]] as const) {
    const sprites = recorder();
    const fx = createLandingFx(sprites, frames);
    for (const deck of [0.5, 5.25]) {
      sprites.added.length = 0;
      fx.clear();
      fx.spawn(style, 8, 0, deck, 0, 1, 0);
      fx.draw(1 / 60);
      assert.ok(sprites.added.length > 0, style);
      // The first frame sits on the deck it was given (within half a metre above it), never below it.
      assert.ok(sprites.added.every(s => s.y >= deck - 1e-9 && s.y < deck + 0.5), `${style} starts at deck ${deck}`);
    }
    for (let i = 0; i < 40; i++) fx.draw(1 / 60);
    assert.ok(sprites.added.every(s => s.frame >= base && s.frame < base + span), style);
    assert.ok(sprites.added.every(s => s.y >= 5.25 - 1e-9), `${style} never drops below the deck`);
    for (let i = 0; i < 60; i++) fx.draw(1 / 60);
    assert.equal(fx.active, 0, `${style} is gone after its life`);
  }
});

test('the same burst plays out the same over elapsed time at 30 and 120 Hz', () => {
  const lifetime = (hz: number) => {
    const sprites = recorder();
    const fx = createLandingFx(sprites, frames);
    fx.spawn('dust', 8, 0, 0, 0, 1, 0);
    let t = 0;
    while (fx.active > 0 && t < 2) { fx.draw(1 / hz); t += 1 / hz; }
    return t;
  };
  assert.ok(Math.abs(lifetime(30) - lifetime(120)) < 0.07);
});

test('landing particles ride forward with the scooter and fall behind it, never moving backwards', () => {
  const speed = 47;
  let last = 0;
  for (let age = 0; age <= 0.6; age += 0.02) {
    const along = carried(age, speed);
    assert.ok(along >= last - 1e-9, `forward travel never reverses at ${age.toFixed(2)}`);
    assert.ok(along <= speed * age + 1e-9, 'never ahead of the scooter');
    last = along;
  }
  const behind = (age: number) => speed * age - carried(age, speed);
  assert.ok(behind(0.1) < 0.5, 'still at the rear wheel after 100 ms');
  assert.ok(behind(0.3) > 0.8 && behind(0.3) < 3, 'trailing the rear wheel, still on screen, at 300 ms');
  assert.equal(carried(0.3, 0), 0, 'a standing touchdown is not carried');
});

test('a spawned burst is carried at the scooter speed it was given, not its own sideways fan speed', () => {
  const fx = createLandingFx({ add() {} }, frames);
  const speed = 40;
  fx.spawn('dust', 9, 0, 0, 100, 1, 0, 0, 1, speed);
  let elapsed = 0;
  for (let i = 0; i < 18; i++) { fx.draw(1 / 60); elapsed += 1 / 60; }
  const trail = fx.trail!;
  // The fan spreads across x and staggers start times, so compare the mean z against the scooter (100 + speed * elapsed).
  const behind = 100 + speed * elapsed - trail.z;
  assert.ok(behind > 0 && behind < 2.5, `trails the scooter by ${behind.toFixed(2)} m after 300 ms`);
});
