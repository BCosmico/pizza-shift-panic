// Redline runs at about 182 BPM. Ten copies of this unpitched two-bar
// pattern fit exactly into the same 20 bars as the selected B preview.
import { rate } from './sounds.mjs';

const frames = Math.round(8 * 60 / 182 * rate);
export const redline = frames * 10;

export function rush() {
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  let seed = 9132;
  for (let step = 0; step < 32; step++) {
    const start = Math.round(step * frames / 32);
    const accent = step % 4 === 0;
    const pan = step % 2 ? .24 : -.24;
    let previous = 0;
    for (let i = 0; i < rate * .075; i++) {
      const t = i / rate;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2 ** 31 - 1;
      const hat = (noise - previous) * Math.exp(-65 * t) * (accent ? .45 : step % 2 ? .12 : .24);
      previous = noise;
      const drum = accent ? Math.sin(2 * Math.PI * (142 * t + .45 * (1 - Math.exp(-90 * t)))) * Math.exp(-35 * t) : 0;
      const fade = Math.min(1, t * 1200, (.075 - t) * 200);
      left[start + i] = (drum + hat * (1 - pan)) * fade;
      right[start + i] = (drum + hat * (1 + pan)) * fade;
    }
  }
  return [left, right];
}
