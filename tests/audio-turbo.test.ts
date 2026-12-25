// The mixer's turbo scheduling, on a stand-in AudioContext. It records what is scheduled, not how it sounds.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { createRun, type Run } from '../src/game.ts';
import { MAX_CHAIN_STEP } from '../src/turbo-feel.ts';

// The bundler resolves these; Node cannot.
registerHooks({
  load(url, context, next) {
    if (url.endsWith('?url')) return { format: 'module', source: 'export default ""', shortCircuit: true };
    if (url.endsWith('/clips.json')) {
      const source = 'export default { effects: {}, music: {}, tireAttack: 0 }';
      return { format: 'module', source, shortCircuit: true };
    }
    return next(url, context);
  },
});

type Call = [string, number, number];
const param = () => {
  const calls: Call[] = [];
  const record = (name: string) => (value: number, time = 0) => { calls.push([name, value, time]); };
  return {
    value: 0, calls, setValueAtTime: record('set'), setTargetAtTime: record('target'),
    linearRampToValueAtTime: record('linear'), exponentialRampToValueAtTime: record('exponential'),
    cancelScheduledValues: (time: number) => { calls.push(['cancel', 0, time]); },
  };
};
type Node = ReturnType<typeof node>;
const nodes: Node[] = [];
function node(kind: string) {
  const made = {
    kind, type: '', buffer: null as unknown, loop: false, frequency: param(), detune: param(), gain: param(), Q: param(),
    pan: param(), playbackRate: param(), threshold: param(), knee: param(), ratio: param(), attack: param(),
    release: param(), connect: <T>(to: T) => to, start() {}, stop() {}, setPeriodicWave() {},
  };
  nodes.push(made);
  return made;
}
class FakeContext {
  static now = 0;
  state = 'running';
  sampleRate = 100;
  destination = {};
  get currentTime() { return FakeContext.now; }
  createGain() { return node('gain'); }
  createOscillator() { return node('oscillator'); }
  createBufferSource() { return node('source'); }
  createBiquadFilter() { return node('filter'); }
  createDynamicsCompressor() { return node('compressor'); }
  createStereoPanner() { return node('panner'); }
  createPeriodicWave() { return {}; }
  createBuffer(_channels: number, length: number) { return { getChannelData: () => new Float32Array(length) }; }
}
Object.assign(globalThis, {
  AudioContext: FakeContext, window: { addEventListener() {} },
  fetch: () => Promise.reject(new Error('no assets')),
});

const { createAudio } = await import('../src/audio.ts');

function setup() {
  nodes.length = 0;
  FakeContext.now = 1;
  const audio = createAudio();
  audio.unlock();
  const motor = nodes.find(made => made.kind === 'oscillator')!;
  // Whooshes are the only triangle voices here.
  const whooshes = () => nodes.filter(made => made.kind === 'oscillator' && made.type === 'triangle')
    .map(made => made.frequency.calls[0][1]);
  const frame = (run: Run, at: number) => { FakeContext.now = at; audio.update(run, false); };
  return { audio, motor, whooshes, frame };
}
const riding = () => Object.assign(createRun('countdown', 1), { phase: 'run' as const });
function add(run: Run, seconds = 1.5) {
  run.boost += seconds;
  run.turboGain = { seq: (run.turboGain?.seq ?? 0) + 1, time: 0, seconds, source: 'near', side: 1, ignited: false };
}

test('ignition whooshes once and each addition is a step higher, up to the limit', () => {
  const { whooshes, frame } = setup();
  const run = riding();
  frame(run, 1);
  for (let i = 0; i <= MAX_CHAIN_STEP + 2; i++) {
    add(run);
    frame(run, 2 + i);
    frame(run, 2.5 + i);
  }
  const pitches = whooshes();
  assert.equal(pitches.length, MAX_CHAIN_STEP + 3);
  for (let i = 1; i < pitches.length; i++) {
    if (i <= MAX_CHAIN_STEP) assert.ok(pitches[i] > pitches[i - 1], `step ${i} rises`);
    else assert.equal(pitches[i], pitches[i - 1], `step ${i} holds`);
  }
});

test('additions within 100 ms share one whoosh', () => {
  const { whooshes, frame } = setup();
  const run = riding();
  frame(run, 1);
  add(run);
  frame(run, 2);
  add(run);
  frame(run, 2.05);
  assert.equal(whooshes().length, 1);
  add(run);
  frame(run, 2.2);
  assert.equal(whooshes().length, 2);
});

test('muted, a first frame mid-run and a retry stay quiet, and the boost cue plays nothing', () => {
  const { audio, whooshes, frame } = setup();
  const run = riding();
  add(run);
  frame(run, 1);
  const retry = riding();
  add(retry);
  frame(retry, 2);
  const before = nodes.length;
  audio.play('boost');
  assert.equal(nodes.length, before);
  audio.toggle();
  add(retry);
  frame(retry, 3);
  assert.equal(whooshes().length, 0);
});

test('a wipeout that ends the turbo drops the engine note once', () => {
  const { motor, frame } = setup();
  const run = riding();
  const drops = () => motor.detune.calls.filter(([name, value]) => name === 'set' && value < 0).length;
  frame(run, 1);
  add(run);
  frame(run, 2);
  assert.equal(drops(), 0);
  run.boost = 0;
  run.turboLost++;
  frame(run, 3);
  frame(run, 3.02);
  assert.equal(drops(), 1);
  frame(riding(), 4);
  assert.deepEqual(motor.detune.calls.at(-1), ['set', 0, 4]);
});

test('Super Turbo plays its own whoosh in place of the ordinary one, and nothing when muted', () => {
  const { audio, whooshes, frame } = setup();
  const run = riding();
  frame(run, 1);
  add(run, 5);
  FakeContext.now = 2;
  audio.play('superTurbo');
  const voices = whooshes().length;
  assert.equal(voices, 3);
  frame(run, 2);
  assert.equal(whooshes().length, voices, 'the ordinary whoosh stands down');
  audio.toggle();
  audio.play('superTurbo');
  assert.equal(whooshes().length, voices);
});

test('turbo kept through a delivery whooshes once on the way out, and nothing sounds without it or muted', () => {
  for (const [boost, muted, expected] of [[2, false, 1], [0, false, 0], [2, true, 0]] as const) {
    const { audio, whooshes, frame } = setup();
    const run = riding();
    run.boost = boost;
    frame(run, 1);
    run.phase = 'delivery';
    frame(run, 2);
    if (muted) audio.toggle();
    run.phase = 'run';
    frame(run, 3);
    frame(run, 3.5);
    assert.equal(whooshes().length, expected, `boost ${boost}, muted ${muted}`);
  }
});
