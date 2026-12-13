import type { Cue, Run } from './game.ts';

const notes: Record<Cue, readonly number[]> = {
  go: [392, 523, 784], hit: [118, 63, 238, 520, 315], traffic: [91, 52, 310, 610, 415], warning: [340, 295],
  crosswalk: [520, 660],
  pad: [300, 450, 600], near: [622, 880], boost: [185, 294, 440],
  launch: [220, 330, 490], land: [110, 329, 523, 784], smash: [175, 95, 55],
  rooftop: [220, 440, 659, 880, 1175],
  chain: [294, 440, 659, 988], catch: [523, 784, 1047],
  deliver: [392, 523, 659, 784, 1047], timeout: [392, 330, 220],
  recovery: [210, 165, 210],
  collapseWarning: [95, 78, 64, 48], tremor: [], fracture: [], fall: [155, 95, 55, 34],
  escape: [392, 523, 784], perfect: [392, 523, 784, 1047],
  truckWarning: [110, 110, 85], truckSmash: [], truckHit: [74, 44, 230, 93],
  truckClear: [349, 523, 698],
};

export function createAudio() {
  let context: AudioContext | undefined;
  let master: GainNode | undefined;
  let motor: OscillatorNode | undefined;
  let motorGain: GainNode | undefined;
  let impactNoise: AudioBuffer | undefined;
  let muted = false;
  const speech = window.speechSynthesis;

  function unlock() {
    try {
      if (!context) {
        context = new AudioContext();
        master = context.createGain();
        master.gain.value = muted ? 0 : 0.4;
        master.connect(context.destination);
        motor = context.createOscillator();
        motor.type = 'triangle';
        motorGain = context.createGain();
        motorGain.gain.value = 0;
        motor.connect(motorGain).connect(master);
        motor.start();
      }
      if (context.state !== 'running') void context.resume().catch(() => {});
      speech?.getVoices();
    } catch {
      // The game can run in browser profiles where audio is unavailable.
    }
  }

  function play(cue: Cue) {
    if (!context || !master || muted || context.state !== 'running') return;
    if (cue === 'deliver') {
      const voice = speech?.getVoices().find((candidate) => candidate.localService && /^en\b/i.test(candidate.lang));
      if (voice) {
        const line = new SpeechSynthesisUtterance('Pizza!');
        line.voice = voice;
        line.rate = 1.15;
        line.pitch = 1.18;
        line.volume = 0.65;
        speech.speak(line);
      }
    }
    const audio = context;
    const output = master;
    if (cue === 'truckSmash' || cue === 'fracture' || cue === 'tremor') {
      if (!impactNoise) {
        impactNoise = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.46), audio.sampleRate);
        const samples = impactNoise.getChannelData(0);
        let seed = 41;
        for (let i = 0; i < samples.length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          samples[i] = seed / 2 ** 31 - 1;
        }
      }
      const source = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      const envelope = audio.createGain();
      const time = audio.currentTime;
      source.buffer = impactNoise;
      if (cue === 'fracture') source.playbackRate.value = 0.55;
      filter.type = 'lowpass';
      if (cue === 'tremor') {
        // A rolling bass swell under the sharper sound of pavement breaking.
        source.playbackRate.value = .42;
        filter.frequency.setValueAtTime(95, time);
        filter.frequency.exponentialRampToValueAtTime(340, time + .65);
        envelope.gain.setValueAtTime(.01, time);
        envelope.gain.linearRampToValueAtTime(.8, time + .28);
        envelope.gain.linearRampToValueAtTime(.45, time + .4);
        envelope.gain.linearRampToValueAtTime(1, time + .67);
        envelope.gain.exponentialRampToValueAtTime(.001, time + 1);
      } else {
        filter.frequency.setValueAtTime(2850, time);
        filter.frequency.exponentialRampToValueAtTime(160, time + 0.27);
        envelope.gain.setValueAtTime(0.52, time);
        envelope.gain.exponentialRampToValueAtTime(0.001, time + 0.43);
      }
      source.connect(filter).connect(envelope).connect(output);
      source.start(time);
      return;
    }
    const noteLength = cue === 'deliver' ? 0.115 : 0.075;
    notes[cue].forEach((frequency, index) => {
      const tone = audio.createOscillator();
      const envelope = audio.createGain();
      tone.type = cue === 'hit' || cue === 'traffic' || cue === 'warning' || cue === 'truckWarning'
        || cue === 'truckHit' ? 'square' : 'triangle';
      tone.frequency.value = frequency;
      const start = audio.currentTime + index * noteLength;
      envelope.gain.setValueAtTime(0.001, start);
      envelope.gain.exponentialRampToValueAtTime(0.13, start + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.001, start + noteLength + 0.06);
      tone.connect(envelope).connect(output);
      tone.start(start);
      tone.stop(start + noteLength + 0.08);
    });
  }

  function update(run: Run, paused: boolean) {
    if (!context || !motor || !motorGain) return;
    motor.frequency.setTargetAtTime(45 + run.speed * 3.2, context.currentTime, 0.05);
    motorGain.gain.setTargetAtTime(run.phase === 'run' && !paused ? 0.07 + run.speed * 0.0025 : 0,
      context.currentTime, 0.03);
  }

  function toggle() {
    muted = !muted;
    if (muted) speech?.cancel();
    if (context && master) master.gain.setTargetAtTime(muted ? 0 : 0.4, context.currentTime, 0.025);
    return muted;
  }

  return { unlock, play, update, toggle };
}
