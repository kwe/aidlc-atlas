// Night-drive score, synthesised live with the Web Audio API.
// Same idea as the other editions, different mood: slow, minor and analogue.
// A warm sub bass and a filtered saw pad sit under a bed of rain and a quiet
// engine that follows the lead car. The band arrives with the job:
//   Inception    - pad, sub and sparse bells, no drums
//   Construction - soft kick, brushed hat and a sixteenth-note arpeggio
//   Operations   - brighter, wider chords, a half-time pulse and shimmer
// Sound effects are cued from the timeline: cars, proposals, gantries, towers.

import { T, DURATION } from './choreo.js';
import { PHASES } from './story.js';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const sstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const CHORDS = {
  inception: [
    { bass: 40, pad: [52, 59, 62, 66] },
    { bass: 36, pad: [52, 55, 59, 64] },
    { bass: 33, pad: [55, 57, 60, 64] },
    { bass: 35, pad: [57, 59, 63, 66] },
  ],
  construction: [
    { bass: 40, pad: [55, 59, 64, 67] },
    { bass: 36, pad: [55, 60, 62, 64] },
    { bass: 33, pad: [57, 60, 64, 69] },
    { bass: 38, pad: [57, 62, 66, 69] },
  ],
  operations: [
    { bass: 43, pad: [59, 62, 66, 71] },
    { bass: 38, pad: [62, 64, 66, 69] },
    { bass: 40, pad: [59, 62, 67, 71] },
    { bass: 36, pad: [59, 62, 64, 67] },
  ],
};

const SPARKLE = {
  inception: [71, 76, 77, 79, 83, 88],
  construction: [76, 79, 81, 83, 86],
  operations: [74, 76, 79, 81, 83, 86, 91],
};

const PENTA = [64, 67, 69, 71, 74]; // E minor pentatonic, for the proposal run
const TOWERS = [67, 69, 71, 74, 76]; // major-scale notes for the five towers
const ARP_ORDER = [0, 1, 2, 3, 2, 1, 3, 2];

const STEP = 60 / 92 / 4; // one sixteenth at 92 bpm
const STEPS_PER_CHORD = 32;
const MASTER_LEVEL = 0.85;
const SEEK = 1.5; // a jump in timeline time larger than this is a seek

export function createSoundtrack() {
  let ctx = null;
  let enabled = false;
  let timer = null;
  let suspendTimer = null;
  let n = {}; // audio nodes
  let nextStep = 0;
  let stepIndex = 0;
  let chordIndex = 0;
  let chord = CHORDS.inception[0];
  let liveChords = []; // pad chords still sounding, so a seek can fade them
  let prevT = 0;
  const mix = { inc: 1, con: 0, ops: 0, play: 0 };

  function impulse(seconds, decay) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const k = i / len;
        lp += (Math.random() * 2 - 1 - lp) * (0.6 * (1 - k) + 0.05);
        d[i] = lp * Math.pow(1 - k, decay);
      }
    }
    return buf;
  }

  function noiseBuffer(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();

    // Master: gain, compressor, then a fast limiter so stacked cues cannot clip
    const master = ctx.createGain();
    master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    comp.attack.value = 0.02;
    comp.release.value = 0.4;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.1;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    master.connect(comp);
    comp.connect(limiter);
    limiter.connect(analyser);
    analyser.connect(ctx.destination);

    const noise = noiseBuffer(4);

    // Music bus: ducked as a whole while the timeline is paused
    const musicDuck = ctx.createGain();
    musicDuck.gain.value = 1;
    musicDuck.connect(master);
    const mDry = ctx.createGain();
    mDry.gain.value = 0.8;
    mDry.connect(musicDuck);
    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(4.5, 2.6);
    const wet = ctx.createGain();
    wet.gain.value = 0.7;
    reverb.connect(wet);
    wet.connect(musicDuck);
    const mWet = ctx.createGain();
    mWet.gain.value = 1;
    mWet.connect(reverb);

    // Echo for bells and the arpeggio
    const delay = ctx.createDelay(2);
    delay.delayTime.value = STEP * 3;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.35;
    const delayTone = ctx.createBiquadFilter();
    delayTone.type = 'lowpass';
    delayTone.frequency.value = 2400;
    delay.connect(delayTone);
    delayTone.connect(feedback);
    feedback.connect(delay);
    delayTone.connect(mWet);
    const delayOut = ctx.createGain();
    delayOut.gain.value = 0.4;
    delayTone.connect(delayOut);
    delayOut.connect(mDry);

    // Pad: every chord voice passes through one slowly breathing filter
    const padBus = ctx.createGain();
    padBus.gain.value = 0.9;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 650;
    padFilter.Q.value = 0.8;
    padBus.connect(padFilter);
    padFilter.connect(mDry);
    padFilter.connect(mWet);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 180;
    lfo.connect(lfoDepth);
    lfoDepth.connect(padFilter.frequency);
    lfo.start();

    // Sub bass: a sine with a triangle an octave up so small speakers carry it
    const bassGain = ctx.createGain();
    bassGain.gain.value = 0.22;
    const bassA = ctx.createOscillator();
    bassA.type = 'sine';
    const bassB = ctx.createOscillator();
    bassB.type = 'triangle';
    const bassBGain = ctx.createGain();
    bassBGain.gain.value = 0.3;
    const bassTone = ctx.createBiquadFilter();
    bassTone.type = 'lowpass';
    bassTone.frequency.value = 380;
    bassA.connect(bassGain);
    bassB.connect(bassBGain);
    bassBGain.connect(bassGain);
    bassGain.connect(bassTone);
    bassTone.connect(mDry);
    bassA.frequency.value = mtof(40);
    bassB.frequency.value = mtof(52);
    bassA.start();
    bassB.start();

    // Arpeggio, bells and drums
    const arpBus = ctx.createGain();
    arpBus.gain.value = 0;
    arpBus.connect(mDry);
    arpBus.connect(delay);
    arpBus.connect(mWet);
    const bellBus = ctx.createGain();
    bellBus.gain.value = 1;
    bellBus.connect(delay);
    bellBus.connect(mWet);
    const bellDry = ctx.createGain();
    bellDry.gain.value = 0.5;
    bellBus.connect(bellDry);
    bellDry.connect(mDry);
    const drumBus = ctx.createGain();
    drumBus.gain.value = 0;
    drumBus.connect(mDry);

    // Rain: two bands of filtered noise with a slow swell, never ducked
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.026;
    rainGain.connect(master);
    for (const [type, freq, q, level, offset] of [
      ['bandpass', 5200, 0.4, 1, 0.3],
      ['bandpass', 1700, 0.5, 0.55, 2.1],
    ]) {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = level;
      src.connect(f);
      f.connect(g);
      g.connect(rainGain);
      src.start(0, offset);
    }
    const rainLfo = ctx.createOscillator();
    rainLfo.frequency.value = 0.07;
    const rainDepth = ctx.createGain();
    rainDepth.gain.value = 0.006;
    rainLfo.connect(rainDepth);
    rainDepth.connect(rainGain.gain);
    rainLfo.start();

    // Engine: two slightly detuned saws and a sine an octave down, silent at rest
    const engGain = ctx.createGain();
    engGain.gain.value = 0;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 140;
    engFilter.Q.value = 1.5;
    engFilter.connect(engGain);
    engGain.connect(master);
    const engA = ctx.createOscillator();
    engA.type = 'sawtooth';
    const engB = ctx.createOscillator();
    engB.type = 'sawtooth';
    const engSub = ctx.createOscillator();
    engSub.type = 'sine';
    const engSubGain = ctx.createGain();
    engSubGain.gain.value = 0.8;
    engA.connect(engFilter);
    engB.connect(engFilter);
    engSub.connect(engSubGain);
    engSubGain.connect(engFilter);
    engA.frequency.value = engSub.frequency.value = 30;
    engB.frequency.value = 30.4;
    engA.start();
    engB.start();
    engSub.start();

    // Effects bus: silent while paused, with a send to the reverb
    const fx = ctx.createGain();
    fx.gain.value = 0;
    fx.connect(master);
    const fxSend = ctx.createGain();
    fxSend.gain.value = 0.5;
    fx.connect(fxSend);
    fxSend.connect(reverb);

    n = {
      master, analyser, musicDuck, padBus, padFilter, bassA, bassB, arpBus, bellBus, drumBus,
      rainGain, engA, engB, engSub, engFilter, engGain, fx, noise,
    };
  }

  // --- Voices ---------------------------------------------------------------

  function padVoice(note, t0, dur, level, pan, wide) {
    const g = ctx.createGain();
    // Silent from birth: a seek can cancel the ramp below before it starts
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(level, t0 + 2.2);
    g.gain.setValueAtTime(level, t0 + dur - 0.4);
    g.gain.linearRampToValueAtTime(0, t0 + dur + 3);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p);
    p.connect(n.padBus);
    const dets = wide ? [-14, 0, 13] : [-8, 7];
    for (const det of dets) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(note);
      o.detune.value = det + (Math.random() - 0.5) * 4;
      o.connect(g);
      o.start(t0);
      o.stop(t0 + dur + 3.1);
    }
    return g;
  }

  function bell(note, t0, level, long = 2.4, out = n.bellBus) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(level, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + long);
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.4 - 0.7;
    g.connect(pan);
    pan.connect(out);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = mtof(note);
    o.connect(g);
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = mtof(note) * 2.76;
    const g2 = ctx.createGain();
    g2.gain.value = 0.16;
    o2.connect(g2);
    g2.connect(g);
    o.start(t0);
    o2.start(t0);
    o.stop(t0 + long + 0.1);
    o2.stop(t0 + long + 0.1);
  }

  function pluck(note, t0, level, bright = 2600) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = mtof(note);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 2.5;
    f.frequency.setValueAtTime(bright, t0);
    f.frequency.exponentialRampToValueAtTime(420, t0 + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(level, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
    o.connect(f);
    f.connect(g);
    g.connect(n.arpBus);
    o.start(t0);
    o.stop(t0 + 0.38);
  }

  function kick(t0, level) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, t0);
    o.frequency.exponentialRampToValueAtTime(42, t0 + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(level, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
    o.connect(g);
    g.connect(n.drumBus);
    o.start(t0);
    o.stop(t0 + 0.38);
  }

  // A brushed hat: band-limited noise with a soft attack
  function brush(t0, level) {
    const s = ctx.createBufferSource();
    s.buffer = n.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 6800;
    f.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(level, t0 + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
    s.connect(f);
    f.connect(g);
    g.connect(n.drumBus);
    s.start(t0, Math.random() * 2, 0.12);
  }

  // --- Sound effects --------------------------------------------------------

  function tone(type, freq, t0, attack, decay, level, pan = 0, filterHz = 0) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(level, 0.0002), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    if (filterHz) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filterHz;
      o.connect(f);
      f.connect(g);
    } else o.connect(g);
    g.connect(p);
    p.connect(n.fx);
    o.start(t0);
    o.stop(t0 + attack + decay + 0.05);
    return o;
  }

  // Swept noise: a swell that peaks at `peak` of the way through, then dies
  function air(t0, dur, f0, f1, level, { type = 'bandpass', q = 1, pan = 0, peak = 0.35 } = {}) {
    const s = ctx.createBufferSource();
    s.buffer = n.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t0);
    f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(level, t0 + dur * peak);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    s.connect(f);
    f.connect(g);
    g.connect(p);
    p.connect(n.fx);
    s.start(t0, Math.random(), dur + 0.05);
  }

  function dullTick(t0, pan) {
    const s = ctx.createBufferSource();
    s.buffer = n.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 700;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.1, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.045);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    s.connect(f);
    f.connect(g);
    g.connect(p);
    p.connect(n.fx);
    s.start(t0, Math.random() * 3, 0.06);
    tone('sine', 170, t0, 0.002, 0.05, 0.05, pan);
  }

  const fx = {
    carPass(t0, k) {
      air(t0, 0.7, 170, 460, 0.05, { q: 0.8, pan: k % 2 ? 0.6 : -0.6 });
    },
    blip(t0, i) {
      const note = PENTA[i % 5] + 12 * Math.floor(i / 5);
      const pan = ((i * 5) % 7) / 7 * 1.2 - 0.6;
      tone('sine', mtof(note), t0, 0.004, 0.13, 0.045, pan);
      tone('sine', mtof(note) * 2, t0, 0.003, 0.06, 0.012, pan);
    },
    cut(t0, i) {
      dullTick(t0, (i % 2 ? 0.4 : -0.4));
    },
    chime(t0) {
      [71, 74, 76, 79, 83].forEach((note, i) => {
        tone('sine', mtof(note), t0 + i * 0.09, 0.004, 0.9, 0.07);
        tone('sine', mtof(note) * 2.76, t0 + i * 0.09, 0.002, 0.25, 0.012);
      });
    },
    confirm(t0, shift) {
      tone('triangle', mtof(79 + shift), t0, 0.004, 0.25, 0.08);
      tone('triangle', mtof(86 + shift), t0 + 0.11, 0.004, 0.6, 0.08);
      tone('sine', mtof(91 + shift), t0 + 0.11, 0.004, 0.5, 0.02);
    },
    launch(t0, k) {
      const o = tone('sine', 90, t0, 0.006, 0.5, 0.42 * k);
      o.frequency.exponentialRampToValueAtTime(36, t0 + 0.28);
      air(t0, 1.8, 400, 5200, 0.1 * k, { peak: 0.12, q: 0.6 });
    },
    gantry(t0, k) {
      air(t0, 0.5, 350, 2000, 0.08, { q: 1.2, pan: k % 2 ? 0.5 : -0.5, peak: 0.45 });
      tone('triangle', mtof(69 + 5 * k), t0 + 0.12, 0.006, 0.5, 0.06);
    },
    swell(t0) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(400, t0);
      f.frequency.linearRampToValueAtTime(1500, t0 + 2);
      f.frequency.linearRampToValueAtTime(500, t0 + 4);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.05, t0 + 1.8);
      g.gain.linearRampToValueAtTime(0, t0 + 4);
      f.connect(g);
      g.connect(n.fx);
      for (const note of [52, 59, 64, 67, 71]) {
        for (const det of [-9, 8]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = mtof(note);
          o.detune.value = det;
          o.connect(f);
          o.start(t0);
          o.stop(t0 + 4.1);
        }
      }
    },
    tower(t0, i) {
      tone('sine', mtof(TOWERS[i]), t0, 0.01, 1.3, 0.07, i * 0.3 - 0.6);
      tone('triangle', mtof(TOWERS[i] + 12), t0, 0.01, 0.8, 0.018, i * 0.3 - 0.6);
    },
    signalHome(t0) {
      const dur = 6.3;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = 3;
      f.frequency.setValueAtTime(250, t0);
      f.frequency.exponentialRampToValueAtTime(3200, t0 + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.045, t0 + dur * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      f.connect(g);
      g.connect(n.fx);
      for (const det of [-10, 9]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.detune.value = det;
        o.frequency.setValueAtTime(110, t0);
        o.frequency.exponentialRampToValueAtTime(440, t0 + dur);
        o.connect(f);
        o.start(t0);
        o.stop(t0 + dur + 0.1);
      }
    },
    nextJob(t0) {
      bell(79, t0, 0.1, 6, n.fx);
    },
  };

  // [timeline second, effect]
  const CUES = [];
  for (let i = 0; i <= 8; i++) CUES.push([T.arrive + i * 0.75, (a) => fx.carPass(a, i)]);
  for (let i = 0; i < 12; i++) CUES.push([T.proposals[0] + (i * 3.5) / 11, (a) => fx.blip(a, i)]);
  for (let i = 0; i < 8; i++) CUES.push([T.prune[0] + 0.3 + (i * 3.5) / 7, (a) => fx.cut(a, i)]);
  CUES.push([T.depart - 0.2, (a) => fx.chime(a)]);
  CUES.push([T.gate1, (a) => fx.confirm(a, 0)]);
  CUES.push([T.launch1, (a) => fx.launch(a, 1)]);
  T.gantry.forEach((at, k) => CUES.push([at, (a) => fx.gantry(a, k)]));
  CUES.push([67.5, (a) => fx.swell(a)]); // as the crew closes up behind the Units at the interchange
  CUES.push([T.gate2, (a) => fx.confirm(a, 2)]);
  CUES.push([T.launch2, (a) => fx.launch(a, 0.6)]);
  for (let i = 0; i < 5; i++) CUES.push([T.deploy + i * 0.5, (a) => fx.tower(a, i)]);
  CUES.push([T.pulse[0], (a) => fx.signalHome(a)]);
  CUES.push([T.relight, (a) => fx.nextJob(a)]);

  // --- Sequencer ------------------------------------------------------------

  const phaseName = () => (mix.con >= mix.inc && mix.con >= mix.ops ? 'construction' : mix.ops > mix.inc ? 'operations' : 'inception');

  function newChord(t0) {
    const phase = phaseName();
    const set = CHORDS[phase];
    chord = set[chordIndex % set.length];
    chordIndex++;
    const dur = STEPS_PER_CHORD * STEP;
    const wide = phase === 'operations';
    liveChords = liveChords.filter((c) => c.end > t0);
    chord.pad.forEach((note, i) => {
      const g = padVoice(note, t0, dur, 0.036, (i - 1.5) * (wide ? 0.4 : 0.15), wide);
      liveChords.push({ g, end: t0 + dur + 3.1 });
    });
    n.bassA.frequency.setTargetAtTime(mtof(chord.bass), t0, 0.35);
    n.bassB.frequency.setTargetAtTime(mtof(chord.bass + 12), t0, 0.35);
  }

  function scheduleStep(i, t0) {
    const s = i % STEPS_PER_CHORD;
    if (s === 0) newChord(t0);
    const { inc, con, ops, play } = mix;

    if (play) {
      // Construction: sixteenth-note arpeggio, soft kick and brushed hat
      if (con > 0.03) {
        const note = chord.pad[ARP_ORDER[i % 8]] + (i % 16 >= 8 ? 24 : 12);
        pluck(note, t0, (s % 4 === 0 ? 0.08 : 0.045) * (0.8 + Math.random() * 0.4));
        const b = s % 16;
        if (b === 0 || b === 8) kick(t0, 0.5);
        else if (b === 11) kick(t0, 0.2);
        if (s % 2 === 0) brush(t0, s % 4 === 2 ? 0.07 : 0.035);
      }
      // Operations: half-time, a kick on the one and a hat on the three
      if (ops > 0.03) {
        const b = s % 16;
        if (b === 0) kick(t0, 0.45);
        if (b === 8) brush(t0, 0.09);
        else if (b % 4 === 2) brush(t0, 0.03);
        if (s % 4 === 2) pluck(chord.pad[(s >> 2) % 4] + 24, t0, 0.04, 3600);
      }
    }

    // Bell tones: sparse in Inception, shimmering in Operations
    const chance = 0.04 * inc + 0.02 * con + 0.09 * ops;
    if (Math.random() < chance) {
      const scale = SPARKLE[phaseName()];
      bell(scale[Math.floor(Math.random() * scale.length)], t0 + Math.random() * STEP, 0.03 + Math.random() * 0.04);
    }
  }

  function pump() {
    if (!enabled || !ctx) return;
    const now = ctx.currentTime;
    if (now < holdUntil) return;
    if (nextStep < now) nextStep = now + 0.05; // recover after a stalled timer
    while (nextStep < now + 0.3) {
      try {
        scheduleStep(stepIndex, nextStep);
      } catch (err) {
        console.warn('Soundtrack step skipped', err);
      }
      stepIndex++;
      nextStep += STEP;
    }
  }

  // After a seek: fade the old chords and start a fresh one in the new phase.
  // The restart waits until the seeking stops, or a held arrow key would start
  // a chord and a kick on every repeat.
  let holdUntil = 0;
  function resync(now) {
    for (const c of liveChords) {
      if (c.g.gain.cancelAndHoldAtTime) c.g.gain.cancelAndHoldAtTime(now);
      else c.g.gain.cancelScheduledValues(now);
      c.g.gain.setTargetAtTime(0, now, 0.1);
    }
    liveChords = [];
    stepIndex = Math.ceil(stepIndex / STEPS_PER_CHORD) * STEPS_PER_CHORD;
    holdUntil = now + 0.3;
    nextStep = holdUntil + 0.05;
  }

  // --- Public ---------------------------------------------------------------

  function setEnabled(on) {
    if (on && !ctx) {
      try {
        init();
      } catch (err) {
        console.warn('Audio unavailable', err);
        return false;
      }
    }
    if (!ctx) return false;
    enabled = on;
    clearTimeout(suspendTimer);
    const now = ctx.currentTime;
    n.master.gain.cancelScheduledValues(now);
    if (on) {
      ctx.resume();
      n.master.gain.setTargetAtTime(MASTER_LEVEL, now, 0.9);
      // Restart on a chord boundary so the pad comes in straight away.
      stepIndex = Math.ceil(stepIndex / STEPS_PER_CHORD) * STEPS_PER_CHORD;
      nextStep = now + 0.08;
      if (!timer) timer = setInterval(pump, 50);
      pump();
    } else {
      clearInterval(timer);
      timer = null;
      n.master.gain.setTargetAtTime(0, now, 0.18);
      suspendTimer = setTimeout(() => !enabled && ctx.suspend(), 1500);
    }
    return enabled;
  }

  /** Call every frame with the timeline time, play state and { speed }. */
  function update(t, playing, info) {
    // Two-second crossfades centred on the phase boundaries, driven by t so scrubbing lands in the mix
    const intoCon = sstep(PHASES[1].start - 1, PHASES[1].start + 1, t);
    const intoOps = sstep(PHASES[2].start - 1, PHASES[2].start + 1, t);
    const back = sstep(DURATION - 2, DURATION, t); // the loop closes: return to the opening harmony
    mix.con = intoCon * (1 - intoOps);
    mix.ops = intoOps * (1 - back);
    mix.inc = Math.max(1 - intoCon, back);
    mix.play = playing ? 1 : 0;

    const dt = t - prevT;
    const wrapped = prevT - t > DURATION - 8; // the timeline looped, not a seek
    const seeked = !wrapped && Math.abs(dt) > SEEK;
    prevT = t;
    if (!enabled || !ctx) return;

    const now = ctx.currentTime;
    if (seeked) resync(now);
    const k = seeked ? 0.15 : 1; // follow the new mix quickly after a seek

    n.musicDuck.gain.setTargetAtTime(playing ? 1 : 0.2, now, 0.4 * k);
    n.fx.gain.setTargetAtTime(playing ? 0.9 : 0, now, 0.12);
    n.drumBus.gain.setTargetAtTime((mix.con + 0.55 * mix.ops) * mix.play * 0.55, now, 0.5 * k);
    n.arpBus.gain.setTargetAtTime((mix.con * 0.8 + mix.ops * 0.45) * mix.play, now, 0.5 * k);
    n.padFilter.frequency.setTargetAtTime(650 + 450 * mix.con + 1400 * mix.ops, now, 1.5 * k);

    // Engine: silent at rest, a low growl that climbs with the lead car's speed
    const sp = playing && info ? Math.min(Math.max(info.speed || 0, 0), 75) : 0;
    const f = 30 + sp * 2.2;
    n.engA.frequency.setTargetAtTime(f, now, 0.2);
    n.engB.frequency.setTargetAtTime(f * 1.013, now, 0.2);
    n.engSub.frequency.setTargetAtTime(f / 2, now, 0.2);
    n.engFilter.frequency.setTargetAtTime(140 + sp * 10, now, 0.2);
    n.engGain.gain.setTargetAtTime(sstep(0, 4, sp) * (0.012 + 0.03 * Math.min(sp / 70, 1)), now, 0.25);

    // One-shot cues fire only when the timeline moves through them at normal speed
    if (playing && dt > 0 && dt < SEEK) {
      const last = t - dt;
      for (const [at, fire] of CUES) if (last < at && t >= at) fire(now + 0.02);
    }
  }

  /** Output level after the compressor, for checking the mix. */
  function probe() {
    if (!ctx) return null;
    const d = new Float32Array(n.analyser.fftSize);
    n.analyser.getFloatTimeDomainData(d);
    let peak = 0;
    let sum = 0;
    for (const v of d) {
      peak = Math.max(peak, Math.abs(v));
      sum += v * v;
    }
    return { state: ctx.state, rms: +Math.sqrt(sum / d.length).toFixed(4), peak: +peak.toFixed(4) };
  }

  document.addEventListener('visibilitychange', () => {
    if (!ctx || !enabled) return;
    n.master.gain.setTargetAtTime(document.hidden ? 0 : MASTER_LEVEL, ctx.currentTime, 0.3);
  });

  return {
    setEnabled,
    update,
    probe,
    level: probe,
    get enabled() {
      return enabled;
    },
  };
}
