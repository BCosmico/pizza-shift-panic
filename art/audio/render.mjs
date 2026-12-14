import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { rate, sounds } from './sounds.mjs';
import { score } from './score.mjs';

const assets = fileURLToPath(new URL('../../src/assets/audio/', import.meta.url));
const work = fileURLToPath(new URL('./work/', import.meta.url));
for (const path of [assets, work]) mkdirSync(path, { recursive: true });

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
        const x = track[(i + n) % n] / peak;
        data[(i + pad) * channels + ch] = .86 * Math.tanh(1.45 * x);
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

const effects = render('effects.flac', 1,
  Object.fromEntries(Object.entries(sounds).map(([name, data]) => [name, [data]])),
  ['-ar', '22050', '-sample_fmt', 's16', '-c:a', 'flac']);
const music = render('corner.mp3', 2, { menu: score('menu'), drive: score('drive'), rush: score('rush') },
  ['-c:a', 'libmp3lame', '-b:a', '128k']);
writeFileSync(assets + 'clips.json', JSON.stringify({ effects, music }, null, 2) + '\n');
