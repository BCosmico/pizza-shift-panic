/**
 * Finds the rides that art/turbo/record.mjs films. A bot steers the real simulation from the countdown, so every scene
 * is unstaged play that a seed and a steering list reproduce exactly.
 */
import { comboTier, createRun, step, superTurbo } from '../../src/game.ts';
import { clamp, eventTarget } from '../../src/stage.ts';
import { copyRun, random } from '../../scripts/ticket-bots.mjs';

const LANES = [-6, -4, -2, 0, 2, 4, 6];
const toward = (run, lane) => clamp((lane - run.offset) * 1.4, -1, 1);

/** One ride, as steering per tick and a state per tick. `care` is what a wipeout costs the bot: 0 rides straight into one. */
export function ride(seed, { care = 6, seconds = 60 } = {}) {
  const run = createRun('countdown', seed);
  const rand = random(seed + 1);
  const steers = [], log = [];
  let lane = 0;
  for (let tick = 0; tick < seconds * 60 && run.phase !== 'timeout'; tick++) {
    if (run.phase === 'run' && tick % 14 === 0) {
      let best = -Infinity;
      const goal = eventTarget(run.course, run.distance)?.offset;
      const bay = run.distance > 780 ? run.course.deliveryOffset : undefined;
      for (const option of [...LANES, goal, bay]) {
        if (option === undefined) continue;
        const copy = copyRun(run);
        for (let i = 0; i < 80 && copy.phase === 'run'; i++) step(copy, { steer: toward(copy, option) }, () => {});
        let worth = (copy.closeCalls - run.closeCalls) * 1.5 + (copy.score - run.score) / 500 - (copy.hits - run.hits) * care
          + (option === goal ? 3 : 0) + rand() * 0.2 - Math.abs(option) * 0.02;
        if (copy.deliveries > run.deliveries) worth += 12;
        if (copy.distance > 780) worth -= Math.abs(copy.offset - copy.course.deliveryOffset) * 0.8;
        if (worth > best) { best = worth; lane = option; }
      }
    }
    const steer = run.phase === 'run' ? Math.round(toward(run, run.deliveries > run.section ? 0 : lane) * 1000) / 1000 : 0;
    const before = run.boost;
    const passing = run.skim?.id;
    const cues = [];
    step(run, { steer }, cue => cues.push(cue));
    steers.push(steer);
    log.push({ skimmed: cues.includes('near') && passing !== run.skim?.id ? passing : undefined, before, boost: run.boost, seq: run.turboGain?.seq ?? 0, source: run.turboGain?.source, side: run.turboGain?.side ?? 0,
      lost: run.turboLost, phase: run.phase, air: run.airHeight > 0, tier: comboTier(run.comboCount), cues, delivery: run.section + 1,
      distance: Math.round(run.distance), impact: run.impact, speed: run.speed, super: superTurbo(run) });
  }
  return { seed, steers, log };
}

/** A close call with one kind of event obstacle, clean from approach to recovery. */
const skims = kind => ({ find(log) {
  const at = log.findIndex(t => t.skimmed?.startsWith(kind));
  if (at < 100 || log.slice(at - 100, at + 90).some(t => t.impact || t.phase !== 'run')) return;
  return [at - 100, at + 90];
} });

const quiet = cue => cue !== 'crosswalk' && cue !== 'cartBell' && !/warning/i.test(cue);
/** Each scene looks for its tick in a ride and returns the ticks to film. */
export const SCENES = {
  first: { find(log) {
    const at = log.findIndex(t => t.seq === 1);
    if (at < 0 || log[at].source !== 'near' || !log[at].side || log[at].air) return;
    if (log.slice(at - 100, at + 60).some(t => !t.cues.every(quiet))) return;
    if (log.slice(at, at + 100).some(t => t.impact || t.air)) return;
    return [at - 100, at + 130];
  } },
  chain: { find(log) {
    for (let start = 1; start < log.length; start++) {
      if (log[start].before > 0 || log[start].boost <= 0 || log[start].source !== 'near') continue;
      const sources = [];
      let end = start;
      for (; end < log.length && log[end].boost > 0 && end - start < 420; end++) {
        if (log[end].seq !== log[end - 1].seq) sources.push(log[end].source);
      }
      if (sources.length >= 4 && new Set(sources).size >= 3 && end - start > 260) return [start - 60, Math.min(end + 20, start + 440)];
    }
  } },
  // An ordinary turbo that fills the ring, then the Super Turbo from its start until it runs out.
  super: { find(log) {
    for (let at = 120; at < log.length - 60; at++) {
      if (!log[at].super || log[at - 1].super || log.slice(at - 30, at).some(t => t.boost <= 0)) continue;
      let end = at;
      while (end < log.length && log[end].super) end++;
      if (end - at < 180 || end - at > 540 || log.slice(at - 100, end + 40).some(t => t.impact)) continue;
      return [at - 100, end + 40];
    }
  } },
  runout: { find(log) {
    for (let at = 120; at < log.length - 60; at++) {
      if (!(log[at].before > 0 && log[at].boost === 0) || log.slice(at - 120, at + 50).some(t => t.impact || t.phase !== 'run' || t.air || t.boost > 1.98)) continue;
      return [at - 100, at + 50];
    }
  } },
  wipeout: { care: 0, find(log) {
    for (let at = 100; at < log.length - 110; at++) {
      if (log[at].lost > log[at - 1].lost && log[at].before > 1 && log[at].before < 4.5 && !log[at].air
        && log.slice(at - 80, at).every(t => t.boost > 0 && !t.impact)) return [at - 80, at + 100];
    }
  } },
  fire: { find(log) {
    for (let at = 60; at < log.length - 200; at++) {
      if (log[at].tier < 5 || log[at].boost < 1 || log.slice(at - 40, at + 160).some(t => t.phase !== 'run' || t.impact || t.tier < 3)) continue;
      if (log.slice(at, at + 160).filter(t => t.boost > 0 && !t.air).length > 110) return [at - 40, at + 170];
    }
  } },
  container: skims('container'), ball: skims('ball'), hole: skims('hole'), freight: skims('freight'),
  // The planter in front of a bay, then its turbo kept through the delivery.
  planter: { find(log) {
    const at = log.findIndex(t => t.cues.includes('near') && t.distance >= 899 && t.distance < 903 && t.boost > t.before + 1);
    if (at < 100 || log.slice(at - 100, at + 290).some(t => t.impact) || !log.slice(at, at + 90).some(t => t.phase === 'delivery')) return;
    return [at - 100, Math.min(log.length, at + 290)];
  } },
};

/** The first ride, from `from`, that contains the scene. */
export function findScene(name, from = 0, tries = 80) {
  const { find, care } = SCENES[name];
  for (let i = from; i < from + tries; i++) {
    const seed = Math.imul(i + 1, 0x9e3779b1) >>> 0;
    const result = ride(seed, { care });
    const span = find(result.log);
    if (span) return { ...result, name, span, index: i };
  }
}

if (process.argv[1]?.endsWith('scenes.mjs')) {
  const found = findScene(process.argv[2], Number(process.argv[3] ?? 0));
  if (!found) console.log(process.argv[2], 'not found');
  else {
    const [a, b] = found.span;
    console.log(process.argv[2], 'seed', found.seed, 'index', found.index, 'ticks', a, b, 'delivery', found.log[a].delivery, 'metres', found.log[a].distance, '-', found.log[b - 1].distance,
      found.log.slice(a, b).flatMap((t, i) => t.cues.map(c => `${((i) / 60).toFixed(2)}:${c}(${t.boost.toFixed(1)})`)).join(' '));
  }
}
