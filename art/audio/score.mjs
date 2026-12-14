// "Hot on the Corner" · 150 BPM · 4/4. The piano plays the title melody
// at half time. The brass picks it up in the street, trading phrases with keys.
import { rate } from './sounds.mjs';

const tau = Math.PI * 2;
const { sin, exp } = Math;
const sixteenth = rate / 10;

// Bass root followed by a close voicing for the offbeat stabs.
const chords = {
  Dm: [38, 53, 57, 60, 64], G: [31, 53, 57, 59, 62],
  Bb: [34, 53, 57, 60, 62], A: [33, 52, 55, 58, 61],
  F: [29, 52, 55, 57, 60], C: [36, 52, 55, 58, 62],
  Gm: [31, 53, 57, 58, 62], Em: [40, 55, 58, 62, 64],
};
const verse = ['Dm', 'G', 'Bb', 'A', 'Dm', 'G', 'Gm', 'A'];
const bridge = ['Gm', 'C', 'F', 'Bb', 'Gm', 'Dm', 'Em', 'A'];

// [sixteenth, MIDI pitch, length in sixteenths]
const hook = [
  [[0, 74, 2], [3, 77, 1], [6, 81, 3], [10, 79, 1], [12, 77, 2]],
  [[2, 76, 1], [4, 74, 3], [9, 71, 1], [11, 72, 1], [12, 74, 2]],
  [[0, 74, 2], [3, 77, 1], [6, 81, 2], [9, 84, 1], [11, 81, 3]],
  [[2, 79, 1], [4, 76, 2], [7, 73, 1], [10, 69, 3]],
  [[0, 74, 2], [3, 77, 1], [6, 81, 2], [9, 84, 2], [12, 86, 2]],
  [[2, 83, 2], [5, 81, 1], [7, 79, 2], [10, 74, 2]],
  [[0, 77, 4], [6, 74, 2], [9, 70, 2], [12, 69, 2]],
  [[0, 67, 1], [2, 69, 4], [9, 76, 2], [12, 73, 2]],
];
const answer = [
  [[2, 70, 2], [5, 74, 2], [8, 77, 5]], [[2, 76, 3], [6, 72, 2], [10, 70, 4]],
  [[0, 69, 4], [6, 72, 2], [10, 76, 1], [12, 77, 2]], [[3, 74, 2], [6, 72, 6]],
  [[0, 70, 2], [4, 74, 2], [7, 79, 5]], [[0, 81, 3], [5, 77, 1], [7, 74, 4]],
  [[2, 70, 3], [6, 67, 2], [10, 64, 4]], [[0, 69, 3], [6, 73, 3], [12, 76, 2]],
];

export function score(part) {
  const menu = part === 'menu';
  const bars = menu ? 8 : part === 'rush' ? 2 : 48;
  const frames = bars * 16 * sixteenth;
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  let seed = 1250;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 31 - 1;
  }

  // Wrap tails and the ping-pong delay back onto the downbeat.
  function play(step, duration, level, pan, wave, echo = false) {
    const start = Math.round(sixteenth * (step + (step % 2 ? .065 : 0)));
    for (let i = 0; i < duration * rate; i++) {
      const t = i / rate;
      const v = wave(t) * level * Math.min(1, t * 850, (duration - t) * 90);
      const j = (start + i) % frames;
      left[j] += v * (1 - pan);
      right[j] += v * (1 + pan);
      if (echo) {
        left[(j + 3 * sixteenth) % frames] += v * .18;
        right[(j + 6 * sixteenth) % frames] += v * .11;
      }
    }
  }

  function instrument(at, voice, key, length, volume, pan = 0) {
    const hz = 440 * 2 ** ((key - 69) / 12);
    play(at, length * .1, volume, pan, t => {
      const x = tau * hz * t;
      if (voice === 'bass') return Math.tanh(1.35 * sin(x + 1.3 * sin(x) * exp(-28 * t))
        + .38 * sin(2 * x) + .22 * sin(3 * x)) * exp(-3.2 * t);
      if (voice === 'keys') return sin(x + 1.45 * sin(x * 3.005) * exp(-15 * t)) * exp(-6 * t);
      if (voice === 'chop') return (.7 * sin(x) + .3 * sin(2 * x) + .3 * sin(3.008 * x))
        * exp(-19 * t);
      const reed = x - 1.7 * (1 - exp(-90 * t)) + .16 * sin(tau * 5 * t);
      return Math.min(t * 65, 1) * exp(-2.2 * t) * (.66 * sin(reed) + .3 * sin(2 * reed)
        + .21 * sin(3 * reed) + .24 * sin(reed * 1.006));
    }, voice === 'brass' || voice === 'keys');
  }

  const kick = step => play(step, .24, .71, 0,
    t => sin(tau * (53 * t + 2.4 * (1 - exp(-52 * t)))) * exp(-14 * t) + noise() * .22 * exp(-220 * t));
  const snare = (step, level) => play(step, .21, level, -.06,
    t => .73 * sin(tau * (175 * t + .33 * (1 - exp(-105 * t)))) * exp(-26 * t)
      + noise() * exp(-17 * t));
  function hat(step, level, open) {
    let prev = 0;
    play(step, open ? .25 : .075, level, step % 4 ? .33 : -.25, t => {
      const sample = noise();
      const v = sample - prev;
      prev = sample;
      return v * exp(-(open ? 15 : 60) * t);
    });
  }

  for (let bar = 0; bar < bars; bar++) {
    const start = bar * 16;
    const b = bar % 8;
    const section = Math.floor(bar / 8);
    const middle = section === 2 || section === 4;
    const sparse = menu || section === 3 && b < 4;
    const fill = !menu && b === 7;
    const harmony = middle ? bridge : verse;
    const [root, ...voicing] = chords[harmony[b]];
    for (let i = 0; i < 16; i++) {
      if (part === 'rush') {
        hat(start + i, i % 2 ? .075 : .19, false);
        if (i % 4 === 0 || i === 14) instrument(start + i, 'chop', i ? 81 : 86, 1, .34);
      } else if (i % 2 === 0 || !sparse && i % 8 === 7) {
        hat(start + i, i % 2 ? .045 : i % 4 ? .13 : .078, !sparse && i === 14);
      }
    }
    if (part === 'rush') continue;
    for (const i of sparse ? [0, 10] : b % 2 ? [0, 3, 8, 10] : [0, 6, 8, 14]) kick(start + i);
    for (const i of sparse ? [8] : [4, 12]) snare(start + i, sparse ? .26 : .44);
    if (!sparse) snare(start + (b % 2 ? 15 : 7), .13);
    if (fill) for (const i of [10, 13, 14, 15]) snare(start + i, .2 + (i - 10) * .038);

    const next = chords[harmony[(b + 1) % 8]][0];
    const bass = [[0, root, 3], [3, root + 12, 1], [6, root + 7, 2], [8, root, 2],
      [10, root + 12, 2], [13, root + 7, 1], [15, next - 1, 1]];
    for (const [i, key, len] of bass) {
      if (sparse && i % 2) continue;
      instrument(start + i, 'bass', key, len, .38);
    }
    for (const i of sparse ? [2, 10] : [2, 6, 10, 14]) {
      voicing.forEach((key, j) => instrument(start + i + .024 * j, sparse ? 'keys' : 'chop',
        key + 12, sparse ? 4 : 1.45, sparse ? .072 : .115, j % 2 ? .39 : -.45));
    }
    const phrase = menu ? hook[Math.floor(b / 2)] : (middle ? answer : hook)[b];
    for (const [i, pitch, len] of phrase) {
      if (menu && Math.floor(i / 8) !== b % 2) continue;
      const time = start + (menu ? i * 2 % 16 : i);
      const keys = sparse || section === 1 && b % 2 || section === 4;
      instrument(time, keys ? 'keys' : 'brass', pitch, menu ? 2 * len : len, keys ? .28 : .23, .06);
      if (section === 5 || section === 1 && !keys)
        instrument(time, 'brass', pitch - 12, len, .13, -.24);
    }
  }
  return [left, right];
}
