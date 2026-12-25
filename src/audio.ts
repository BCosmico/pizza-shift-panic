import type { Cue, Run } from './game.ts';
import { BEAT_CATCH, deliverySecondsLeft, superTurbo } from './game.ts';
import { createBeatTrigger, createTickLimiter } from './audio-beat.ts';
import { cornerSlip, createNearMissMerge } from './speed-feel.ts';
import { createTurboTrace } from './turbo-feel.ts';
import clips from './assets/audio/clips.json';
import effectsUrl from './assets/audio/effects.flac?url';
import musicUrl from './assets/audio/music.mp3?url';

type Sound = Exclude<Cue, 'freightWarning' | 'freightHit' | 'freightClear'> | 'count';
type Track = 'menu' | 'drive';
export type BoxSound = 'grab' | 'shake' | 'pop';
// The customer cheers just after the catch lands.
const CHEER_AFTER = .14;
const priority = new Set<Sound>(['warning', 'crosswalk', 'cartBell', 'truckWarning', 'collapseWarning', 'floodWarning',
  'floodSurge', 'heliWarning', 'bridgeWarning', 'craneWarning', 'trainWarning', 'cloudWarning', 'deliver', 'timeout']);
// Bridge Opening borrows existing clips until it gets its own sounds. Wrecking Ball has its own warning, swing and
// hit clips; its clear jingle still reuses the helicopter's success tune. Runaway Train has its own bell, horn,
// gate break and clear flourish.
const clipFor: Partial<Record<Sound, keyof typeof clips.effects>> = {
  bridgeWarning: 'floodWarning', bridgeLift: 'tremor', bridgeClear: 'floodClear',
  craneClear: 'heliClear',
};
const levels: Partial<Record<Sound, number>> = {
  warning: .17, cartBell: .2, awning: .3, truckWarning: .38, near: .22, tremor: .22,
  floodWarning: .4, floodSurge: .42, heliWarning: .4, heliSwing: .3, heliCrash: .4,
  // The crane beeps are a full-scale square pulse, so they sit well below the helicopter warning's level.
  // The swing and hit match the RMS of the helicopter swing and the truck crash.
  craneWarning: .14, craneSwing: .3, craneHit: .4,
  // Runaway Train gains match the RMS of the clips they replaced: the truck blast at .38, the car honk at .3, and
  // the truck wreck and jingle at .32. Each synthesized clip has its own crest factor, so its gain is set by RMS.
  trainWarning: .52, trainHorn: .22, trainHit: .365, trainClear: .36,
  // The bus layer sits between the car honk (.17) and the truck blast (.38), under the shared warning.
  busPullout: .26, ballBoing: .22, sand: .45,
  cloudWarning: .24, cloudLaunch: .34, cloudHop: .3, cloudMiss: .26, cloudClear: .32,
  sliceRamp: .32, slice: .3, sliceSet: .34,
};
// Minimum seconds between plays of one cue. Sand is also fired once per drift by the simulation, so this only
// guards against a quick re-entry stacking grains.
const minGap: Partial<Record<Sound, number>> = { sand: .25, ballBoing: .12 };
// Turbo additions closer together than this share one whoosh.
const WHOOSH_MERGE = .1;
// Beach ambience: a quiet surf bed with a sparse gull call every 9 to 17 seconds.
const SURF_LEVEL = .11;
const GULL_LEVEL = .07;

async function load(context: AudioContext, url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Audio unavailable: ${response.status}`);
  return context.decodeAudioData(await response.arrayBuffer());
}

function mixer(context: AudioContext, muted: boolean) {
  function bus(parent: AudioNode, level = 0) {
    const node = context.createGain();
    node.gain.value = level;
    node.connect(parent);
    return node;
  }
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -5;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = .002;
  limiter.release.value = .12;
  limiter.connect(context.destination);
  const master = bus(limiter, muted ? 0 : .9);
  const score = bus(master, .26);
  const engine = bus(master);
  const tires = bus(master);
  let effects: AudioBuffer | undefined;
  let music: AudioBuffer | undefined;
  // A slow or unsupported file must not block driving or silence the other bus.
  void load(context, effectsUrl).then(buffer => { effects = buffer; }).catch(() => {});
  void load(context, musicUrl).then(buffer => { music = buffer; }).catch(() => {});

  // A pulsing exhaust with a softer second firing and some intake rasp.
  const motor = context.createOscillator();
  const partials = new Float32Array([0, .45, 1, .24, .38, .11, .13, 0, .08, .04, .05]);
  motor.setPeriodicWave(context.createPeriodicWave(new Float32Array(partials.length), partials));
  motor.connect(engine);
  motor.start();
  const noise = context.createBufferSource();
  noise.buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = noise.buffer.getChannelData(0);
  // Keep sound design independent of the random seed drawn on restart.
  let seed = 41;
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    samples[i] = seed / 2 ** 31 - 1;
  }
  const scrub = context.createBiquadFilter();
  scrub.type = 'bandpass';
  scrub.Q.value = 1.8;
  noise.loop = true;
  noise.connect(scrub).connect(tires);
  noise.start();
  // Looping layers for the helicopter rotor and the flood water. Both stay silent until needed.
  const rotorBus = bus(master);
  const waterBus = bus(master);
  const surfBus = bus(master);
  let surfSource: AudioBufferSourceNode | undefined;
  let nextGull = 0;
  let gullSeed = 53;
  let rotorSource: AudioBufferSourceNode | undefined;
  let waterSource: AudioBufferSourceNode | undefined;
  let skid: { source: AudioBufferSourceNode; gain: GainNode } | undefined;

  function corner(slip: number, speed: number, now: number) {
    // Separate thresholds prevent chatter near the limit of grip.
    if (!skid && effects && slip > .32) {
      const gain = bus(master);
      const source = loop(effects, clips.effects.tire, gain, now, clips.tireAttack);
      skid = { source, gain };
    }
    if (!skid) return;
    if (slip < .12) {
      skid.gain.gain.setTargetAtTime(0, now, .016);
      skid.source.stop(now + .09);
      skid = undefined;
      return;
    }
    skid.source.playbackRate.setTargetAtTime(.82 + Math.min(speed, 48) * .004, now, .06);
    skid.gain.gain.setTargetAtTime(.135 * slip, now, .028);
  }

  const active = new Set<AudioScheduledSourceNode>();
  const last = new Map<Sound, number>();
  let duckUntil = 0;
  let count = 0;
  let currentRun: Run | undefined;
  let track: Track | undefined;
  let backing: AudioBufferSourceNode | undefined;
  let rush: AudioBufferSourceNode | undefined;
  const pulse = bus(score);
  const beat = createBeatTrigger({ catch: BEAT_CATCH, cheer: BEAT_CATCH + CHEER_AFTER });
  const ticks = createTickLimiter();

  // Synthesized one-shots (no sample needed). They join `active` so a retry cuts them off.
  function shortNoise(seconds: number) {
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * seconds), context.sampleRate);
    const data = buffer.getChannelData(0);
    let n = 7;
    for (let i = 0; i < data.length; i++) {
      n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
      data[i] = n / 2 ** 31 - 1;
    }
    return buffer;
  }
  const burstNoise = shortNoise(.8);
  function voice(source: AudioScheduledSourceNode, stopAt: number) {
    source.start(context.currentTime);
    source.stop(stopAt);
    active.add(source);
    source.onended = () => active.delete(source);
  }
  function envelopeOn(level: number, now: number, attack: number, decay: number) {
    const envelope = bus(master);
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(level, now + attack);
    envelope.gain.exponentialRampToValueAtTime(.001, now + attack + decay);
    return envelope;
  }

  // Close call: a short band-passed air rush panned to the side the hazard passed. It plays under the existing
  // 'near' cue, drops to half level while a warning is ducking the mix, and merges repeats within 100 ms.
  const nearMerge = createNearMissMerge();
  let rushPan: StereoPannerNode | undefined;
  function airRush(side: number) {
    if (muted) return;
    const now = context.currentTime;
    const { start, pan } = nearMerge(now, side);
    if (!start) {
      rushPan?.pan.setTargetAtTime(pan * .8, now, .012);
      return;
    }
    const source = context.createBufferSource();
    source.buffer = burstNoise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(650, now);
    filter.frequency.exponentialRampToValueAtTime(2800, now + .08);
    filter.frequency.exponentialRampToValueAtTime(800, now + .26);
    const envelope = envelopeOn(now < duckUntil ? .07 : .14, now, .018, .24);
    if (context.createStereoPanner) {
      rushPan = context.createStereoPanner();
      rushPan.pan.setValueAtTime(pan * .8, now);
      source.connect(filter).connect(rushPan).connect(envelope);
    } else {
      source.connect(filter).connect(envelope);
    }
    voice(source, now + .28);
  }

  // Turbo: a centred engine-like swell, a rising tone over low filtered noise. It swells slower, sits lower and lasts
  // longer than the close call air rush, and plays under it. Each chain step is two semitones higher.
  const turboTrace = createTurboTrace();
  let whooshAt = -Infinity;
  /** The last frame was in a delivery beat. */
  let delivering = false;
  function turboWhoosh(step: number) {
    if (muted) return;
    const now = context.currentTime;
    if (now - whooshAt < WHOOSH_MERGE) return;
    whooshAt = now;
    const pitch = 2 ** (step / 6);
    const duck = now < duckUntil ? .5 : 1;
    const tone = context.createOscillator();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(130 * pitch, now);
    tone.frequency.exponentialRampToValueAtTime(330 * pitch, now + .3);
    tone.connect(envelopeOn(.07 * duck, now, .08, .36));
    voice(tone, now + .46);
    const air = context.createBufferSource();
    air.buffer = burstNoise;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 3;
    filter.frequency.setValueAtTime(260 * pitch, now);
    filter.frequency.exponentialRampToValueAtTime(1300 * pitch, now + .3);
    air.connect(filter).connect(envelopeOn(.08 * duck, now, .1, .34));
    voice(air, now + .46);
  }

  // Super Turbo lights: a longer, deeper whoosh under a rising fifth. It replaces the ordinary whoosh of that addition.
  function superWhoosh() {
    const now = context.currentTime;
    whooshAt = now;
    const duck = now < duckUntil ? .5 : 1;
    for (const [from, to, level] of [[110, 440, .09], [165, 660, .06], [55, 82, .12]]) {
      const tone = context.createOscillator();
      tone.type = 'triangle';
      tone.frequency.setValueAtTime(from, now);
      tone.frequency.exponentialRampToValueAtTime(to, now + .5);
      tone.connect(envelopeOn(level * duck, now, .06, .8));
      voice(tone, now + .9);
    }
    const air = context.createBufferSource();
    air.buffer = burstNoise;
    air.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 3;
    filter.frequency.setValueAtTime(300, now);
    filter.frequency.exponentialRampToValueAtTime(3200, now + .5);
    air.connect(filter).connect(envelopeOn(.13 * duck, now, .1, .75));
    voice(air, now + .9);
  }

  // A wipeout ended a running turbo: the engine note falls at once and climbs back.
  function engineDrop(now: number) {
    motor.detune.cancelScheduledValues(now);
    motor.detune.setValueAtTime(-600, now);
    motor.detune.setTargetAtTime(0, now + .15, .25);
  }

  // Soft thump with a short airy whoosh as the box lands in the customer's hands.
  function catchBox() {
    if (muted) return;
    const now = context.currentTime;
    const thump = context.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(150, now);
    thump.frequency.exponentialRampToValueAtTime(58, now + .14);
    thump.connect(envelopeOn(.5, now, .004, .17));
    voice(thump, now + .3);
    const air = context.createBufferSource();
    air.buffer = burstNoise;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(500, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + .14);
    air.connect(filter).connect(envelopeOn(.22, now, .06, .2));
    voice(air, now + .35);
  }

  // A short crowd-like cheer: two formant-filtered noise swells and a rising "yay" glide.
  function cheer() {
    if (muted) return;
    const now = context.currentTime;
    for (const [frequency, level] of [[850, .3], [1700, .18]] as const) {
      const crowd = context.createBufferSource();
      crowd.buffer = burstNoise;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = 2.2;
      crowd.connect(filter).connect(envelopeOn(level, now, .05, .5));
      voice(crowd, now + .65);
    }
    const yay = context.createOscillator();
    yay.type = 'triangle';
    yay.frequency.setValueAtTime(380, now);
    yay.frequency.exponentialRampToValueAtTime(620, now + .22);
    yay.connect(envelopeOn(.13, now, .03, .34));
    voice(yay, now + .45);
  }

  // One light tick per coin landing on the plate, rate-limited and climbing a short pitch ladder.
  function coinTick() {
    if (muted) return;
    const now = context.currentTime;
    const step = ticks.take(now);
    if (step === undefined) return;
    const tick = context.createOscillator();
    tick.type = 'square';
    tick.frequency.value = 1500 * 2 ** (step / 12 * 2);
    tick.connect(envelopeOn(.045, now, .002, .035));
    voice(tick, now + .06);
  }

  // A short upward glide, pitched higher at each new multiplier.
  function combo(tier: number) {
    const now = context.currentTime;
    if (muted || now < duckUntil) return;
    const accent = context.createOscillator();
    accent.type = 'triangle';
    const pitch = 440 * 2 ** ((tier - 1.5) / 3.5);
    accent.frequency.setValueAtTime(pitch, now);
    accent.frequency.exponentialRampToValueAtTime(pitch * 1.5, now + .085);
    accent.connect(envelopeOn(.12, now, .006, .16));
    voice(accent, now + .18);
  }

  // Mystery Box sounds, synthesized: a bright climbing chime at the grab, rattles while it shakes and a pop when it
  // opens. `delay` puts an event's drop after the event's own jingle.
  function box(kind: BoxSound, delay = 0) {
    if (muted) return;
    const start = context.currentTime + delay;
    function note(frequency: number, at: number, length: number, level: number, type: OscillatorType = 'triangle') {
      const tone = context.createOscillator();
      tone.type = type;
      tone.frequency.value = frequency;
      tone.connect(envelopeOn(level, at, .006, length));
      voice(tone, at + length + .05);
    }
    if (kind === 'shake') {
      for (let i = 0; i < 9; i++) note(190 + i * 38, start + i * .128, .06, .1 + i * .012, 'square');
      return;
    }
    if (kind === 'pop') note(120, start, .22, .45, 'sine');
    duckUntil = Math.max(duckUntil, start + .7);
    const chime = kind === 'grab' ? [1047, 1319, 1568, 2093, 2637] : [784, 1047, 1319, 1568, 2093];
    chime.forEach((frequency, i) => {
      note(frequency, start + i * .065, i === chime.length - 1 ? .5 : .16, .2);
      note(frequency * 2, start + i * .065, .09, .045, 'square');
    });
  }

  // pan runs from -1 (left) to 1 (right). Browsers without a stereo panner play the cue centred.
  function play(cue: Sound, pan = 0) {
    // The boost cue only marks turbo ignition, which update() voices with the whoosh.
    if (muted || cue === 'boost') return;
    if (cue === 'superTurbo') return superWhoosh();
    if (cue === 'mysteryGrab') return box('grab');
    const now = context.currentTime;
    if (now - (last.get(cue) ?? -1) < (minGap[cue] ?? .07)) return;
    last.set(cue, now);
    const [offset, duration] = clips.effects[clipFor[cue] ?? cue as keyof typeof clips.effects];
    if (priority.has(cue) || cue === 'busPullout') duckUntil = Math.max(duckUntil, now + duration);
    let source: AudioScheduledSourceNode;
    if (effects) {
      const sample = context.createBufferSource();
      sample.buffer = effects;
      // The bump records its closing speed (0 to 56 m/s) before the cue fires: harder hits boing higher.
      const bump = cue === 'ballBoing' ? currentRun?.ballBump : undefined;
      if (bump) sample.playbackRate.value = .88 + .5 * ramp(bump.speed / 56);
      // The slice note climbs a pentatonic step with each one collected.
      if (cue === 'slice') sample.playbackRate.value = 2 ** ([0, 2, 4, 7, 9][Math.min(5, currentRun?.slicesCollected.size || 1) - 1] / 12);
      // Each cloud rings two semitones higher than the one before.
      if (cue === 'cloudHop') sample.playbackRate.value = 2 ** ((currentRun?.cloudFlight?.cloud ?? 0) / 6);
      const gain = levels[cue] ?? (priority.has(cue) ? .44 : .32);
      let output: AudioNode = master;
      if (pan && context.createStereoPanner) {
        const panner = context.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        panner.connect(master);
        output = panner;
      }
      sample.connect(bus(output, gain));
      sample.start(now, offset, duration);
      source = sample;
    } else {
      // Keep time-critical signals audible on a slow connection or a failed decode.
      if (!priority.has(cue) && cue !== 'go') return;
      const tone = context.createOscillator();
      const envelope = bus(master);
      tone.type = 'triangle';
      tone.frequency.value = cue === 'go' || cue === 'deliver' ? 880 : 370;
      envelope.gain.linearRampToValueAtTime(.26, now + .01);
      envelope.gain.exponentialRampToValueAtTime(.001, now + .32);
      tone.connect(envelope);
      tone.start(now);
      tone.stop(now + .32);
      source = tone;
    }
    active.add(source);
    source.onended = () => active.delete(source);
  }

  function loop(buffer: AudioBuffer, [offset, duration]: number[], output: GainNode, at: number, attack = 0) {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loopStart = offset + attack;
    source.loopEnd = offset + duration;
    source.loop = true;
    source.connect(output);
    source.start(at, offset);
    return source;
  }

  const ramp = (value: number) => Math.max(0, Math.min(1, value));

  // A gull now and then, never while a warning is sounding. A fixed seed keeps the pacing repeatable.
  function gullCall(now: number) {
    const draw = () => (gullSeed = (Math.imul(gullSeed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    if (!nextGull) nextGull = now + 5 + 4 * draw();
    if (now < nextGull || now < duckUntil + .5 || !effects) return;
    nextGull = now + 9 + 8 * draw();
    const [offset, duration] = clips.effects.gull;
    const call = context.createBufferSource();
    call.buffer = effects;
    call.playbackRate.value = .92 + .22 * draw();
    call.connect(bus(master, GULL_LEVEL * (.7 + .3 * draw())));
    call.start(now, offset, duration);
    active.add(call);
    call.onended = () => active.delete(call);
  }

  // The rotor swells as the container nears and fades as the helicopter leaves, 15 to 60 m after the last swing.
  // The water roars from the surge until the scaffold ends.
  function ambience(run: Run, driving: boolean, now: number) {
    const heli = run.course.helicopter;
    const flood = run.course.flood;
    let rotor = 0;
    let flow = 0;
    if (driving && heli && effects && run.distance >= heli.warning) {
      const first = heli.swings[0]?.distance ?? heli.warning + 1;
      const last = heli.swings[heli.swings.length - 1]?.distance ?? first;
      rotor = (.1 + .26 * ramp((run.distance - heli.warning) / Math.max(1, first - heli.warning)))
        * ramp((last + 60 - run.distance) / 45);
    }
    if (driving && flood && effects && run.distance >= flood.surge) {
      flow = .3 * ramp(Math.min((run.distance - flood.surge) / Math.max(1, flood.water.start - flood.surge),
        (flood.water.end + 20 - run.distance) / 20));
    }
    if (rotor > 0 && !rotorSource) rotorSource = loop(effects!, clips.effects.rotorLoop, rotorBus, now);
    if (flow > 0 && !waterSource) waterSource = loop(effects!, clips.effects.rushLoop, waterBus, now);
    // Beach Boulevard bed. During the delivery beat the next course's district decides, so the surf crosses
    // over at the connector. The gain smoothing makes both the fade in and out about two seconds long.
    const delivery = run.phase === 'delivery';
    const next = delivery && run.incoming ? run.incoming.course : run.course;
    const surf = effects && (driving || delivery || run.phase === 'countdown') && next.districtId === 'beach-boulevard'
      ? SURF_LEVEL * (now < duckUntil ? .35 : 1) : 0;
    if (surf > 0 && !surfSource) surfSource = loop(effects!, clips.effects.surfLoop, surfBus, now);
    surfBus.gain.setTargetAtTime(surf, now, .7);
    if (!surf && surfSource && surfBus.gain.value < .003) { surfSource.stop(now); surfSource = undefined; }
    if (!surf) nextGull = 0;
    else if (driving && !muted) gullCall(now);
    rotorBus.gain.setTargetAtTime(rotor, now, .12);
    waterBus.gain.setTargetAtTime(flow, now, .15);
    if (!rotor && rotorSource && rotorBus.gain.value < .004) { rotorSource.stop(now); rotorSource = undefined; }
    if (!flow && waterSource && waterBus.gain.value < .004) { waterSource.stop(now); waterSource = undefined; }
  }

  /** `rev` is the throttle of the opening shots, 0 to 1. The scooter stands still during the countdown. */
  function update(run: Run, rev: number) {
    const now = context.currentTime;
    if (currentRun !== run) {
      currentRun = run;
      for (const source of active) source.stop();
      last.clear();
      ticks.reset();
      count = duckUntil = 0;
      whooshAt = -Infinity;
      delivering = false;
      motor.detune.cancelScheduledValues(now);
      motor.detune.setValueAtTime(0, now);
    }
    const driving = run.phase === 'run';
    const delivery = run.phase === 'delivery';
    // The catch and the cheer fire once each as the delivery beat passes them. Pausing stops update()
    // altogether, and a missed delivery never enters the delivery phase.
    for (const event of beat.update(run, run.phase, run.deliveryTime)) (event === 'catch' ? catchBox : cheer)();
    const seconds = run.phase === 'countdown' ? Math.ceil(run.countdown) : 0;
    if (effects && seconds !== count) {
      count = seconds;
      if (count) play('count');
    }

    // Both loops share a downbeat. Keep them running through the tally and connector.
    const next = driving || delivery ? 'drive' : run.phase === 'countdown' ? undefined : 'menu';
    if (music && track !== next) {
      backing?.stop(now + .02);
      rush?.stop(now + .02);
      backing = rush = undefined;
      track = next;
      if (track) {
        const at = now + .02;
        backing = loop(music, clips.music[track], score, at);
        if (track === 'drive') rush = loop(music, clips.music.rush, pulse, at);
      }
    }
    const urgent = driving && run.section === run.deliveries && deliverySecondsLeft(run) <= 5;
    pulse.gain.setTargetAtTime(urgent ? .46 : 0, now, .045);
    const level = seconds ? 0 : now < duckUntil ? .12 : delivery ? .2 : driving ? .34 : .26;
    score.gain.setTargetAtTime(level, now, seconds ? .004 : now < duckUntil ? .012 : .1);

    ambience(run, driving, now);
    // A new run or a mixer created mid-run reads as quiet on its first frame.
    const turbo = turboTrace(run);
    if (turbo.gain) turboWhoosh(turbo.step);
    if (turbo.lost) engineDrop(now);
    // Out of the bay with turbo left: it sounds as it did when it lit.
    if (delivering && driving && run.boost > 0 && !muted) superTurbo(run) ? superWhoosh() : turboWhoosh(0);
    delivering = delivery;
    const air = run.airHeight > 0;
    const steering = Math.min(1, Math.abs(run.lateral) / 11.5);
    const moving = driving && run.falling === undefined;
    const pitch = 32 + rev * 46 + run.speed * 1.48 + (air ? 10 : 0) + (delivery ? 0 : superTurbo(run) ? 10 : run.boost > 0 ? 5 : 0);
    motor.frequency.setTargetAtTime(pitch - 2 * steering + .7 * Math.sin(now * 8), now, .065);
    engine.gain.setTargetAtTime(moving ? .044 + run.speed * .00068 : rev * .06, now, .045);
    scrub.frequency.setTargetAtTime(750 + 21 * run.speed + 460 * steering, now, .045);
    const slide = moving && !air ? steering * run.speed * .0016 + .06 * run.impact : 0;
    tires.gain.setTargetAtTime(delivery ? .35 * run.speed / 44 : slide, now, .04);
    const slip = cornerSlip(run);
    corner(moving && !air ? slip : 0, run.speed, now);
  }

  function setMuted(value: boolean) {
    muted = value;
    master.gain.setTargetAtTime(muted ? 0 : .9, context.currentTime, .012);
  }

  function celebrate() {
    if (muted) return;
    const now = context.currentTime;
    const tone = context.createOscillator();
    const envelope = bus(master);
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(660, now);
    tone.frequency.setValueAtTime(990, now + .09);
    envelope.gain.linearRampToValueAtTime(.14, now + .01);
    envelope.gain.exponentialRampToValueAtTime(.001, now + .32);
    tone.connect(envelope);
    tone.start(now);
    tone.stop(now + .32);
    active.add(tone);
    tone.onended = () => active.delete(tone);
  }
  return { update, play, box, setMuted, celebrate, coinTick, combo, airRush };
}

export function createAudio() {
  let context: AudioContext | undefined;
  let mix: ReturnType<typeof mixer> | undefined;
  let muted = false;
  let hidden = false;
  function unlock() {
    try {
      if (!context) {
        context = new AudioContext();
        mix = mixer(context, muted);
      }
      if (!hidden && context.state !== 'running') void context.resume().catch(() => {});
    } catch {
      // The game can run in browser profiles where audio is unavailable.
    }
  }

  // A gamepad Start press does not count as user activation, so a context created there can stay suspended.
  // The next keyboard or pointer gesture resumes it, unless the game is paused.
  function resumeOnGesture() {
    if (context && !hidden && context.state !== 'running') void context.resume().catch(() => {});
  }
  for (const type of ['pointerdown', 'keydown', 'touchend'] as const) {
    window.addEventListener(type, resumeOnGesture, { capture: true, passive: true });
  }

  function update(run: Run, paused: boolean, rev = 0) {
    if (hidden !== paused) {
      hidden = paused;
      if (context) void (paused ? context.suspend() : context.resume()).catch(() => {});
    }
    if (!paused) mix?.update(run, rev);
  }

  function toggle() {
    muted = !muted;
    mix?.setMuted(muted);
    return muted;
  }

  return { unlock, box: (kind: BoxSound, delay = 0) => { if (!hidden) mix?.box(kind, delay); },
    combo: (tier: number) => { if (!hidden) mix?.combo(tier); },
    celebrate: () => mix?.celebrate(), nearMiss: (side: number) => { if (!hidden) mix?.airRush(side); }, coinTick: () => { if (!hidden) mix?.coinTick(); }, play: (cue: Cue, pan = 0) => mix?.play(cue === 'freightWarning' ? 'warning'
    : cue === 'freightHit' ? 'hit' : cue === 'freightClear' ? 'truckClear' : cue, pan), update, toggle };
}
