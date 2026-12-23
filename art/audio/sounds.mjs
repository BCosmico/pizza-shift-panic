// ZzFX constructs a browser context at import. Offline rendering only needs buildSamples.
globalThis.AudioContext = class {};
const { ZZFX } = await import('zzfx');
export const rate = ZZFX.sampleRate;
const note = key => 440 * 2 ** ((key - 69) / 12);

function synth(hz, release, { shape = 0, slide = 0, noise = 0, attack = .003, hold = 0,
  mod = 0, filter = 0, echo = 0, curve = 1 } = {}) {
  return ZZFX.buildSamples(1, 0, hz, attack, hold, release, shape, curve, slide,
    0, 0, 0, 0, noise, mod, 0, echo, 1, 0, 0, filter);
}

// Each layer is [start in seconds, mono samples, gain].
function mix(...layers) {
  const length = Math.max(...layers.map(([t, data]) => Math.round(t * rate) + data.length));
  const out = new Float32Array(length);
  for (const [t, data, gain = 1] of layers) {
    const start = Math.round(t * rate);
    for (let i = 0; i < data.length; i++) out[start + i] += data[i] * gain;
  }
  return out;
}

function bell(key, length = .32) {
  const f = note(key);
  return mix([0, synth(f, length)], [0, synth(f * 2.01, length * .35), .38],
    [0, synth(f * 3.97, .056), .16]);
}

function jingle(step, ...keys) {
  return mix(...keys.map((key, i) => [i * step, bell(key, i === keys.length - 1 ? .49 : .19)]));
}

const thump = (freq, duration) => synth(freq, duration, { slide: -freq / (duration * 540), curve: .65 });
const crunch = (freq, duration) => synth(freq, duration, { noise: 2.6, filter: -freq * 1.3 });
const sweep = (hz, slide, release) => synth(hz, release, { shape: 1, slide, echo: .054, attack: .012 });
const air = synth(810, .23, { noise: 1.8, attack: .085, filter: 1560 });

function wreck(f, length) {
  return mix([0, thump(f, .28)], [0, crunch(724, length), .53],
    [.04, crunch(152, length + .1), .86], [.09, synth(f * 3, length, { mod: 22 }), .33],
    [.18, crunch(1920, .13), .24], [.26, crunch(940, .08), .25]);
}

export function trafficImpact(honk) {
  return mix([0, wreck(127, .33)], [.08, honk, .3]);
}


// Seeded noise keeps the rendered bank identical between runs.
function noiseSource(length, seed = 7) {
  const out = new Float32Array(Math.round(length * rate));
  for (let i = 0; i < out.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    out[i] = seed / 2 ** 31 - 1;
  }
  return out;
}

function lowpass(data, amount) {
  let y = 0;
  return data.map(x => (y += amount * (x - y)));
}

// Blend the tail into the head so a looped clip has no seam.
function seamless(data, fade = Math.round(.08 * rate)) {
  const n = data.length - fade;
  const out = data.slice(0, n);
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    out[i] = data[i] * t + data[n + i] * (1 - t);
  }
  return out;
}

// Rushing water: wide noise with slow swells and a gurgling mid band.
function water(length, brightness, swell) {
  const hiss = lowpass(noiseSource(length + .08, 3), brightness);
  const rumble = lowpass(noiseSource(length + .08, 11), .018);
  const out = hiss.map((x, i) => {
    const t = i / rate;
    return x * (.6 + .4 * Math.sin(t * Math.PI * 2 * swell)) + rumble[i] * 3.2;
  });
  return seamless(out);
}

// Rotor chop: low noise bursts with a blade-pass thump, repeating at 13 Hz.
function rotor(chops) {
  const period = Math.round(rate / 13);
  const body = lowpass(noiseSource(chops / 13 + .08, 5), .09);
  const out = new Float32Array(period * chops + Math.round(.08 * rate));
  for (let i = 0; i < out.length; i++) {
    const phase = (i % period) / period;
    const env = Math.exp(-phase * 7) * (1 - Math.exp(-phase * 90));
    out[i] = body[i] * 5 * env + Math.sin(2 * Math.PI * 58 * i / rate) * env * .7;
  }
  return seamless(out);
}

// A brass handbell: inharmonic partials and a fast clang, so it reads apart from the crosswalk chime.
function handbell(key, length = .22) {
  const f = note(key);
  return mix([0, synth(f, length, { shape: 2, curve: .7 }), .55], [0, synth(f * 2.76, length * .6), .4],
    [0, synth(f * 5.4, length * .25), .22], [0, crunch(3600, .018), .2]);
}

// Canvas snapping open, then the stall frame knocking against its stop.
function awningFold() {
  const flap = lowpass(noiseSource(.34, 19), .2).map((x, i) => {
    const t = i / rate;
    return x * 2.2 * Math.exp(-t * 7) * (.55 + .45 * Math.sin(t * Math.PI * 2 * 23));
  });
  return mix([0, flap, .85], [.2, thump(210, .07), .7], [.2, crunch(1450, .05), .45],
    [.29, thump(180, .06), .5], [.29, crunch(1250, .04), .3]);
}


// Beach ball bump: a rubbery "boing". The pitch drops fast while a decaying vibrato wobbles it,
// with a soft squeak of the second harmonic. The mixer shifts the playback rate by closing speed.
function boing(length = .46) {
  const out = new Float32Array(Math.round(length * rate));
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const hz = 270 + 560 * Math.exp(-t * 7.5) + 110 * Math.exp(-t * 5) * Math.sin(2 * Math.PI * 17 * t);
    phase += 2 * Math.PI * hz / rate;
    const env = Math.exp(-t * 7) * (1 - Math.exp(-t * 700));
    out[i] = (Math.sin(phase) + .38 * Math.sin(2 * phase + .7) + .12 * Math.sin(3 * phase)) * env;
  }
  return out;
}

// Sand sprayed under the tyres: grainy band-passed noise with a sparse crackle of single grains.
function sandHiss(length = .36) {
  const n = Math.round(length * rate);
  const raw = noiseSource(length, 23);
  const bright = lowpass(raw, .55);
  const dark = lowpass(raw, .06);
  const grains = noiseSource(length, 29);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const env = Math.min(1, t / .02) * Math.exp(-t * 7.5);
    const grain = grains[i] > .985 ? grains[i] * 1.3 : 0;
    out[i] = ((bright[i] - dark[i]) * 1.6 + grain) * env;
  }
  return out;
}

// One gull call: a falling, harmonically rich "kee-ah" with a little wobble. It sits in the 1 to 3 kHz band,
// above the warning horns, and is mixed in only as a soft ambience.
function gull(length = .62) {
  const n = Math.round(length * rate);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const hz = 1150 + 950 * Math.exp(-t * 5) + 90 * Math.sin(2 * Math.PI * 31 * t) * Math.min(1, t * 6);
    phase += 2 * Math.PI * hz / rate;
    const env = Math.min(1, t / .03) * Math.exp(-t * 3.4) * (t > length - .06 ? (length - t) / .06 : 1);
    out[i] = (Math.sin(phase) + .55 * Math.sin(2 * phase) + .3 * Math.sin(3 * phase + 1)) * env;
  }
  return mix([0, out], [.31, out.map(x => x * .7)]);
}

const rotorLoop = rotor(13);
const rushLoop = water(1.2, .22, 2.5);
// Slow surf for the beach: soft hiss with a long swell, three swells in six seconds.
const surfLoop = water(6, .06, .5);

// Wrecking Ball: a reversing-crane style beep-beep, two square notes with a gap. The square wave is softened
// by a low-pass so it stays a clear pulse rather than a harsh buzz.
function craneBeep(hz, length) {
  const n = Math.round(length * rate);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    phase += 2 * Math.PI * hz / rate;
    const env = Math.min(1, t / .006) * Math.min(1, (length - t) / .006);
    out[i] = Math.sign(Math.sin(phase)) * env;
  }
  return lowpass(out, .45);
}
function craneWarning() {
  return mix([0, craneBeep(1240, .2)], [.27, craneBeep(1046, .22), 1.1]);
}

// The iron ball on its cable: a low hum that rises as the ball closes and falls once it has passed, over
// a dark wind rush. The helicopter's swish is bright and high, so this stays low-mid and slow.
function craneSwing(length = .86) {
  const n = Math.round(length * rate);
  const out = new Float32Array(n);
  const raw = noiseSource(length, 37);
  // Band-limited wind: the 0.2 low-pass minus the 0.02 low-pass keeps roughly 70 to 700 Hz.
  const rush = lowpass(raw, .2);
  const rumble = lowpass(raw, .02);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const hump = Math.sin(Math.PI * t / length);
    const hz = 135 + 150 * hump;
    phase += 2 * Math.PI * hz / rate;
    const env = Math.min(1, t / .06) * hump ** .6;
    out[i] = ((Math.sin(phase) + .35 * Math.sin(2 * phase)) * .55 + (rush[i] - rumble[i]) * 1.6) * env;
  }
  return out;
}

// A heavy ball striking brick: an iron clang with inharmonic partials, a dull thump, then masonry and
// debris tumbling for half a second. The clang is ringing metal, unlike the wreck crunch of the truck.
function craneHit() {
  const f = 190;
  const clang = mix([0, synth(f, .56, { curve: .8 }), .5], [0, synth(f * 2.76, .34), .42],
    [0, synth(f * 5.4, .14), .24], [0, crunch(1900, .025), .45]);
  const debris = lowpass(noiseSource(.6, 43), .035).map((x, i) => {
    const t = i / rate;
    return x * 4 * (1 - Math.exp(-t * 60)) * Math.exp(-t * 5.5);
  });
  return mix([0, clang], [0, thump(92, .34), .8], [.12, debris, .9],
    [.2, crunch(1100, .05), .3], [.37, crunch(760, .06), .26], [.52, crunch(1400, .04), .18]);
}

// Runaway Train: a crossing bell, a two-note locomotive horn, a gate break and a clear flourish, all synthesized.
// The bell is a fast run of struck iron strikes, which keeps it apart from the crosswalk chime.
function crossingBell() {
  const strike = hz => mix([0, synth(hz, .34, { shape: 2, curve: .8 }), .55], [0, synth(hz * 2.4, .2), .42],
    [0, synth(hz * 4.1, .1), .24], [0, crunch(3200, .012), .4]);
  return mix([0, strike(730)], [.3, strike(730)], [.6, strike(730)], [.9, strike(730)]);
}

// One horn note: a detuned pair of sawtooth-like tones (odd and even harmonics up to 2.8 kHz) with a soft attack
// and release. The beating between the pair gives the brassy air-horn roughness.
function hornNote(hz, length) {
  const n = Math.round(length * rate);
  const out = new Float32Array(n);
  const harmonics = [];
  for (let k = 1; k * hz < 2800; k++) harmonics.push(k);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const env = Math.min(1, t / .04) * Math.min(1, (length - t) / .09);
    let sum = 0;
    for (const k of harmonics) {
      sum += (Math.sin(2 * Math.PI * k * hz * .997 * t) + Math.sin(2 * Math.PI * k * hz * 1.003 * t)) / k;
    }
    out[i] = sum * env;
  }
  return out;
}

// Locomotive horn: two long notes a minor third apart (Eb then F#), mixed from the track side.
function locoHorn() {
  return mix([0, hornNote(311.13, .42)], [.47, hornNote(369.99, .6)]);
}

// Gate break: a plank cracking, the steel arm ringing as it snaps, then splinters falling. Heavier and lower than
// the truck's wreck crunch, with the metal ring the wreck lacks.
function gateBreak() {
  const arm = mix([0, synth(230, .5, { shape: 2, curve: .8 }), .5], [0, synth(230 * 2.76, .3), .35],
    [0, synth(230 * 5.4, .12), .2]);
  return mix([0, thump(118, .32), .9], [0, crunch(1700, .07), .8], [0, arm, .55],
    [.05, crunch(900, .12), .6], [.15, crunch(2300, .05), .35], [.24, crunch(640, .1), .4],
    [.36, crunch(1400, .05), .25]);
}

// Clear flourish: a quick rising D minor run of bells over a short air rush.
function clearFlourish() {
  return mix([0, air, .35], [0, jingle(.06, 74, 77, 81, 86)]);
}

// Cloud Hop: airy chimes, a rising whoosh, a soft springy bounce, a falling slide and a sparkling clear, all synthesized.
function whoosh(length = .85) {
  const out = lowpass(noiseSource(length, 31), .12);
  let phase = 0;
  return out.map((x, i) => {
    const t = i / rate / length;
    phase += 2 * Math.PI * (220 + 900 * t * t) / rate;
    const env = Math.sin(Math.PI * Math.min(1, t)) ** .6 * (1 - Math.exp(-i / rate * 90));
    return (x * (1.4 + 2 * t) + Math.sin(phase) * .35) * env;
  });
}

// A pillow-soft "boing": a low note that sags and springs back up, with a puff of air.
function cloudBounce(length = .34) {
  const out = new Float32Array(Math.round(length * rate));
  const puff = lowpass(noiseSource(length, 43), .08);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    phase += 2 * Math.PI * (230 - 90 * Math.sin(Math.PI * Math.min(1, t / .11)) + 900 * Math.max(0, t - .07)) / rate;
    const env = (1 - Math.exp(-t * 500)) * Math.exp(-t * 9);
    out[i] = (Math.sin(phase) + .25 * Math.sin(2 * phase)) * env + puff[i] * 2 * Math.exp(-t * 28);
  }
  return out;
}

// Slice Trail: the launch throws a whoosh with a scatter of rising pings; each slice is a bright pop and chime
// (the mixer raises it a pentatonic step per slice); the full set is a short fanfare after the fifth chime.
function sliceBurst() {
  return mix([0, whoosh(.55), .8], [0, thump(160, .12), .6],
    ...[74, 77, 81, 86, 89].map((key, i) => [.06 + i * .055, bell(key + 12, .16), .5 - i * .03]));
}
function sliceChime() {
  return mix([0, thump(420, .045), .55], [0, bell(86, .2)], [.045, bell(93, .26), .7]);
}
function sliceFanfare() {
  return mix([.14, jingle(.085, 74, 78, 81, 86), 1], [.14, jingle(.085, 62, 66, 69, 74), .7],
    [.48, bell(90, .6), .6], [.48, bell(93, .6), .45], [.4, air, .4]);
}

// Keep the D minor palette for the arcade jingles.
export const sounds = {
  count: mix([0, bell(74, .11)], [0, thump(195, .085), .7]),
  go: mix([0, jingle(.065, 74, 81, 86)], [0, sweep(147, 2, .28), .42]),
  hit: mix([0, wreck(141, .23)], [.055, sweep(490, -2.35, .37), .48]),
  crosswalk: mix([0, bell(88, .16)], [.16, bell(83, .16)], [.32, bell(88, .15)]),
  pad: mix([0, sweep(196, 4.8, .3)], [.075, sweep(294, 5, .31)], [0, air, .4]),
  near: mix([0, air], [.04, sweep(800, -3.1, .19), .35]),
  boost: mix([0, sweep(120, 2.8, .58)], [0, crunch(270, .48), .53],
    [.08, air, .6], [.19, jingle(.08, 69, 74, 81), .6]),
  launch: mix([0, air, .75], [0, sweep(220, 2.36, .44)]),
  land: mix([0, thump(145, .23)], [0, crunch(380, .15), .6], [.06, jingle(.064, 62, 69, 74), .75]),
  smash: mix([0, crunch(432, .2)], [.03, thump(175, .13)], [.08, crunch(1330, .12), .6],
    [.16, thump(249, .078), .57], [.21, thump(315, .064), .36]),
  rooftop: jingle(.085, 69, 72, 74, 81),
  chain: mix([0, sweep(290, 2.4, .38)], [.065, jingle(.069, 74, 77, 81, 84)]),
  catch: jingle(.055, 81, 86, 93),
  deliver: mix([0, bell(86, .65)], [.13, bell(81, .55)],
    [.34, jingle(.1, 74, 77, 81, 84, 81, 86)], [.84, bell(74, .55), .66], [.84, bell(77, .44), .52]),
  timeout: mix([0, jingle(.19, 69, 65, 64, 62)], [.56, sweep(294, -.58, .77), .6]),
  recovery: mix([0, sweep(415, -1.5, .21)], [.18, sweep(262, 1.25, .26)]),
  collapseWarning: mix([0, sweep(590, -2.3, .32)], [.27, sweep(490, -2.3, .32)], [0, crunch(112, .63), .83]),
  tremor: mix(...[0, .13, .32, .41, .59, .66].map((t, i) => [t, crunch(78 + i * 7, .36), .3 + t])),
  fracture: mix([0, crunch(1660, .11)], [.035, crunch(330, .42)], [.09, thump(157, .26)],
    [.14, crunch(1083, .18), .53], [.29, crunch(619, .12), .45]),
  fall: mix([0, sweep(618, -2.56, .46)], [.045, air, .4], [.37, thump(148, .25)]),
  escape: jingle(.076, 62, 65, 69, 74),
  perfect: mix([0, jingle(.075, 74, 77, 81, 86, 89)], [.3, bell(74, .54), .76]),
  truckSmash: wreck(106, .38),
  truckHit: mix([0, wreck(95, .53)], [.16, wreck(169, .29), .57], [.32, sweep(380, -1.7, .36), .64]),
  truckClear: mix([0, air, .52], [.04, jingle(.09, 65, 69, 72, 77)]),
  floodWarning: mix([0, crunch(96, .62), .8], [0, sweep(210, -.9, .6), .4],
    [.1, water(.58, .3, 4), .75], [.34, thump(88, .26), .5]),
  floodSurge: mix([0, water(1.05, .35, 1.7), 1], [0, thump(62, .8), .8], [.35, crunch(130, .6), .4]),
  floodHit: mix([0, wreck(112, .3)], [.02, water(.6, .4, 5), .8], [.1, sweep(520, -2.2, .4), .45]),
  floodClear: mix([0, air, .5], [.04, jingle(.085, 62, 67, 71, 74)], [.4, bell(79, .5), .5]),
  heliWarning: mix([0, rotor(7), .75], [.05, sweep(240, 1.3, .55), .35], [.52, sweep(300, 1.1, .3), .35]),
  heliSwing: mix([0, air, 1], [.02, sweep(150, 3.4, .36), .55], [.18, thump(95, .24), .45]),
  heliHit: mix([0, wreck(88, .5)], [0, synth(210, .5, { mod: 14, noise: .8 }), .5],
    [.06, crunch(2400, .26), .5], [.2, sweep(420, -1.5, .42), .45]),
  heliClear: mix([0, air, .5], [.03, jingle(.085, 65, 69, 74, 77)], [.36, bell(81, .5), .5]),
  heliCrash: mix([0, wreck(70, .7)], [.04, thump(48, .6), .9], [.15, crunch(1500, .4), .5],
    [.3, crunch(500, .5), .6], [.55, crunch(2100, .2), .3]),
  // A runaway food cart: a quick shaken handbell over rattling wheels.
  cartBell: mix(...[0, .075, .15, .225, .3].map((t, i) => [t, handbell(i % 2 ? 77 : 79), 1 - i * .1]),
    [0, crunch(520, .42), .18]),
  awning: awningFold(),
  craneWarning: craneWarning(),
  craneSwing: craneSwing(),
  craneHit: craneHit(),
  // Beach Boulevard: rubbery ball bump, sand spray and the gull call for the ambience bed.
  ballBoing: boing(),
  sand: sandHiss(),
  gull: gull(),
  // Runaway Train: its own crossing bell, locomotive horn, gate break and clear flourish.
  trainWarning: crossingBell(),
  trainHorn: locoHorn(),
  trainHit: gateBreak(),
  trainClear: clearFlourish(),
  cloudWarning: mix([0, jingle(.11, 81, 86, 89, 93)], [0, air, .5]),
  cloudLaunch: whoosh(),
  cloudHop: cloudBounce(),
  cloudMiss: mix([0, sweep(720, -1.7, .62)], [0, air, .6]),
  cloudClear: mix([0, air, .4], [.02, jingle(.075, 74, 81, 86, 89, 93)], [.4, bell(98, .45), .4]),
  sliceRamp: sliceBurst(),
  slice: sliceChime(),
  sliceSet: sliceFanfare(),
  rotorLoop, rushLoop, surfLoop,
};
