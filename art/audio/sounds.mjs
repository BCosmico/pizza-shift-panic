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

function horn(hz, hold) {
  return mix(...[1, 1.26, 1.5].map((ratio, i) => [i * .012,
    synth(hz * ratio, .092, { shape: 2, hold, attack: .02, slide: -.08, filter: -2 * hz })]));
}

function wreck(f, length) {
  return mix([0, thump(f, .28)], [0, crunch(724, length), .53],
    [.04, crunch(152, length + .1), .86], [.09, synth(f * 3, length, { mod: 22 }), .33],
    [.18, crunch(1920, .13), .24], [.26, crunch(940, .08), .25]);
}

// The marks use the same D minor palette as the driving score.
export const sounds = {
  count: mix([0, bell(74, .11)], [0, thump(195, .085), .7]),
  go: mix([0, jingle(.065, 74, 81, 86)], [0, sweep(147, 2, .28), .42]),
  hit: mix([0, wreck(141, .23)], [.055, sweep(490, -2.35, .37), .48]),
  traffic: mix([0, wreck(127, .33)], [.08, horn(285, .095), .52]),
  warning: mix([0, horn(370, .07)], [.17, horn(330, .09)]),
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
  truckWarning: mix([0, horn(175, .22)], [.33, horn(165, .5)]),
  truckSmash: wreck(106, .38),
  truckHit: mix([0, wreck(95, .53)], [.16, wreck(169, .29), .57], [.32, sweep(380, -1.7, .36), .64]),
  truckClear: mix([0, air, .52], [.04, jingle(.09, 65, 69, 72, 77)]),
};
