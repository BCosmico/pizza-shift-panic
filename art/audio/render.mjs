import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { rate, sounds, trafficImpact } from './sounds.mjs';
import { redline, rush } from './score.mjs';

const assets = fileURLToPath(new URL('../../src/assets/audio/', import.meta.url));
const work = fileURLToPath(new URL('./work/', import.meta.url));
for (const path of [assets, work]) mkdirSync(path, { recursive: true });

function decode(name, channels, filters) {
  const data = execFileSync('ffmpeg', ['-loglevel', 'error', '-i',
    fileURLToPath(new URL(name, import.meta.url)), '-af', filters,
    '-ar', String(rate), '-ac', String(channels), '-f', 'f32le', 'pipe:1'], { maxBuffer: 16 * 1024 * 1024 });
  return new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4);
}

function theme(name, start, frames, gain) {
  const overlap = Math.round(.05 * rate);
  const samples = decode(name, 2, `atrim=start=${start}:duration=${frames / rate + .1},volume=${gain}`);
  return [0, 1].map(ch => Float32Array.from({ length: frames }, (_, i) => {
    const x = samples[i * 2 + ch];
    if (i >= overlap) return x;
    const blend = .5 - .5 * Math.cos(Math.PI * i / overlap);
    return x * blend + samples[(frames + i) * 2 + ch] * (1 - blend);
  }));
}

// Keep the initial chirp. Crossfade the sustained rubber sound back to
// the portion after the chirp so a held turn never retriggers the attack.
const tire = decode('./tires-104026.mp3', 1, 'atrim=start=0.085:end=0.715,highpass=f=300');
const tireAttack = Math.round(.225 * rate);
const overlap = Math.round(.055 * rate);
for (let i = 0; i < overlap; i++) {
  const angle = Math.PI / 2 * i / overlap;
  const end = tire.length - overlap + i;
  tire[end] = tire[end] * Math.cos(angle) + tire[tireAttack - overlap + i] * Math.sin(angle);
}

function render(name, channels, clips, codec) {
  const index = {};
  const chunks = [];
  let cursor = 0;
  for (const [label, tracks] of Object.entries(clips)) {
    const n = tracks[0].length;
    // Leave room for MP3 frame delay and surround each seam with its actual neighbours.
    const pad = Math.round(rate * (channels === 2 ? .16 : .025));
    const data = new Float32Array((n + 2 * pad) * channels);
    let peak = 0;
    for (const track of tracks) for (const x of track) peak = Math.max(peak, Math.abs(x));
    if (!Number.isFinite(peak) || !peak) throw new Error('Empty or invalid sound ' + label);
    for (let i = -pad; i < n + pad; i++) {
      if (channels === 1 && (i < 0 || i >= n)) continue;
      tracks.forEach((track, ch) => {
        const x = track[(i + n) % n];
        // The two recorded songs are already mastered.
        data[(i + pad) * channels + ch] = label === 'menu' || label === 'drive' ? x : .86 * Math.tanh(1.45 * x / peak);
      });
    }
    index[label] = [(cursor + pad) / rate, n / rate];
    cursor += n + 2 * pad;
    chunks.push(Buffer.from(data.buffer));
  }
  const project = work + name.split('.')[0];
  const result = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'f32le',
    '-ar', String(rate), '-ac', String(channels), '-i', 'pipe:0', '-c:a', 'pcm_s16le',
    project + '.wav', ...codec, assets + name], { input: Buffer.concat(chunks), stdio: ['pipe', 'inherit', 'inherit'] });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('FFmpeg failed for ' + name);
  const labels = Object.entries(index).map(([label, [start, duration]]) =>
    [start.toFixed(7), (start + duration).toFixed(7), label].join('\t'));
  writeFileSync(project + '.txt', labels.join('\n') + '\n');
  return index;
}

function horn(file, start, duration) {
  return decode(file, 1, [
    `atrim=start=${start}:duration=${duration}`, 'asetpts=PTS-STARTPTS',
    'highpass=f=90', 'lowpass=f=4200', 'afade=t=in:d=0.005',
    `afade=t=out:st=${duration - .045}:d=0.045`,
  ].join(','));
}


// Tour bus pull-out: the air-brake release (Freesound 457294, first 1.25 s) with the bus's own two-tone horn
// (Freesound 635681, the 312 Hz + 517 Hz chord at 1.80 to 2.12 s and 2.15 to 2.72 s) as a short and a long toot.
function toot(start, duration) {
  return decode('./bus-horn-635681.mp3', 1, [
    `atrim=start=${start}:duration=${duration}`, 'asetpts=PTS-STARTPTS',
    'highpass=f=150', 'lowpass=f=3800', 'afade=t=in:d=0.012',
    `afade=t=out:st=${duration - .05}:d=0.05`,
  ].join(','));
}
function busPullout() {
  const brake = decode('./air-brake-457294.mp3', 1, [
    'atrim=start=0:duration=1.25', 'asetpts=PTS-STARTPTS', 'highpass=f=500',
    'afade=t=in:d=0.02', 'afade=t=out:st=0.7:d=0.55',
  ].join(','));
  const layers = [[0, brake, .55], [.12, toot(1.8, .32), 1.5], [.5, toot(2.15, .57), 1.5]];
  const out = new Float32Array(Math.max(...layers.map(([t, d]) => Math.round(t * rate) + d.length)));
  for (const [t, data, gain] of layers) data.forEach((x, i) => { out[Math.round(t * rate) + i] += x * gain; });
  return out;
}

const effectsBank = {
  ...sounds, tire,
  traffic: trafficImpact(horn('./car-349922.mp3', .012, .26)),
  warning: horn('./car-349922.mp3', 1.47, .52),
  truckWarning: horn('./truck-272203.mp3', 11.1, 1.22),
  busPullout: busPullout(),
};
const effects = render('effects.flac', 1,
  Object.fromEntries(Object.entries(effectsBank).map(([name, data]) => [name, [data]])),
  ['-ar', '22050', '-sample_fmt', 's16', '-c:a', 'flac']);
const music = render('music.mp3', 2, {
  menu: theme('./market-1250.flac', 0, Math.round(64 * 60 / 152 * rate), .72),
  drive: theme('./redline-9132.flac', 5.245, redline, '-4.3dB'),
  rush: rush(),
}, ['-c:a', 'libmp3lame', '-b:a', '160k']);
writeFileSync(assets + 'clips.json', JSON.stringify({ effects, music, tireAttack: tireAttack / rate }, null, 2) + '\n');
