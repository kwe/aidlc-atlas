// A bouncy workshop tune, synthesised live with the Web Audio API.
// Same idea as the landscape edition's score, different mood: a pentatonic
// marimba line over an off-beat bounce, with more of the band joining in as
// the job moves from Inception to Construction to Operations. Sound effects
// are cued from the timeline: stamps, dings, ratchets and a horn.

import { stationStart } from './script.js';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const sstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash = (n) => {
  const x = Math.sin(n * 91.7 + 13.1) * 43758.5453;
  return x - Math.floor(x);
};

const STEP = 60 / 112 / 4; // a sixteenth at 112 bpm
const MASTER = 0.85;
// One bar each: C, A minor, F, G
const CHORDS = [
  { bass: 48, fifth: 55, tones: [60, 64, 67] },
  { bass: 45, fifth: 52, tones: [60, 64, 69] },
  { bass: 41, fifth: 48, tones: [60, 65, 69] },
  { bass: 43, fifth: 50, tones: [59, 62, 67] },
];
const PENTA = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81];
const RHYTHMS = [
  [0, 3, 6, 8, 10, 12],
  [0, 2, 4, 7, 8, 11, 14],
  [0, 4, 6, 8, 12, 14],
  [2, 4, 6, 8, 10, 12, 13, 14],
];

export function createSoundtrack() {
  let ctx = null;
  let enabled = false;
  let timer = null;
  let suspendTimer = null;
  let n = {};
  let nextStep = 0;
  let stepIndex = 0;
  let prevT = 0;
  const mix = { inc: 1, con: 0, ops: 0, play: 1 };
  let melodyIdx = 4;

  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = ctx.createGain();
    master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.005;
    comp.release.value = 0.2;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    master.connect(comp);
    comp.connect(analyser);
    analyser.connect(ctx.destination);

    // a small room, so it does not sound bone dry
    const len = Math.floor(ctx.sampleRate * 0.9);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    const room = ctx.createConvolver();
    room.buffer = ir;
    const roomGain = ctx.createGain();
    roomGain.gain.value = 0.22;
    room.connect(roomGain);
    roomGain.connect(master);

    const bus = (level, wet = true) => {
      const g = ctx.createGain();
      g.gain.value = level;
      g.connect(master);
      if (wet) g.connect(room);
      return g;
    };

    const nl = Math.floor(ctx.sampleRate * 1.5);
    const noise = ctx.createBuffer(1, nl, ctx.sampleRate);
    const nd = noise.getChannelData(0);
    for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;

    n = {
      master,
      analyser,
      noise,
      bass: bus(0.7, false),
      stab: bus(0.0),
      lead: bus(0.75),
      whistle: bus(0.0),
      perc: bus(0.4),
      drums: bus(0.0, false),
      fx: bus(0.6),
    };
  }

  // --- Instruments ----------------------------------------------------------

  function tone(type, freq, t0, attack, decay, level, out, filterHz) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    // exponential ramps cannot reach zero, so a silent note is just a very quiet one
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(level, 0.0002), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
    if (filterHz) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filterHz;
      o.connect(f);
      f.connect(g);
    } else o.connect(g);
    g.connect(out);
    o.start(t0);
    o.stop(t0 + attack + decay + 0.05);
    return o;
  }

  function marimba(note, t0, level) {
    tone('sine', mtof(note), t0, 0.004, 0.42, level, n.lead);
    tone('sine', mtof(note) * 4, t0, 0.002, 0.07, level * 0.3, n.lead);
  }

  function noiseHit(t0, dur, level, type, freq, out, q = 1) {
    const s = ctx.createBufferSource();
    s.buffer = n.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(level, 0.0002), t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f);
    f.connect(g);
    g.connect(out);
    s.start(t0, Math.random(), dur + 0.02);
    return f;
  }

  function kick(t0, level) {
    const o = tone('sine', 130, t0, 0.004, 0.2, level, n.drums);
    o.frequency.setValueAtTime(130, t0);
    o.frequency.exponentialRampToValueAtTime(48, t0 + 0.11);
  }

  // --- Sound effects --------------------------------------------------------

  const fx = {
    whoosh(t0, up = true) {
      const f = noiseHit(t0, 0.55, 0.35, 'bandpass', up ? 400 : 2600, n.fx, 2);
      f.frequency.exponentialRampToValueAtTime(up ? 2800 : 500, t0 + 0.45);
    },
    pop(t0, k = 0) {
      const o = tone('sine', 520 + k * 46, t0, 0.003, 0.09, 0.22, n.fx);
      o.frequency.exponentialRampToValueAtTime((520 + k * 46) * 1.5, t0 + 0.06);
    },
    stamp(t0) {
      const o = tone('sine', 150, t0, 0.003, 0.16, 0.9, n.fx);
      o.frequency.exponentialRampToValueAtTime(52, t0 + 0.1);
      noiseHit(t0, 0.05, 0.4, 'highpass', 1800, n.fx);
    },
    ding(t0) {
      tone('sine', mtof(84), t0, 0.003, 0.5, 0.3, n.fx);
      tone('sine', mtof(88), t0 + 0.11, 0.003, 0.7, 0.3, n.fx);
    },
    ratchet(t0, pitch = 0) {
      for (let i = 0; i < 5; i++) noiseHit(t0 + i * 0.045, 0.02, 0.1, 'bandpass', 2400 + i * 260 + pitch * 120, n.fx, 6);
    },
    horn(t0) {
      for (const [dt, len] of [[0, 0.16], [0.24, 0.3]]) {
        tone('square', 392, t0 + dt, 0.01, len, 0.16, n.fx, 1500);
        tone('square', 494, t0 + dt, 0.01, len, 0.13, n.fx, 1500);
      }
    },
    fanfare(t0) {
      [72, 76, 79, 84].forEach((note, i) => {
        tone('triangle', mtof(note), t0 + i * 0.09, 0.005, i === 3 ? 0.7 : 0.18, 0.28, n.fx);
      });
    },
    rumble(t0) {
      const f = noiseHit(t0, 1.0, 0.3, 'lowpass', 220, n.fx);
      f.frequency.linearRampToValueAtTime(420, t0 + 0.9);
    },
    vroom(t0) {
      const o = tone('sawtooth', 70, t0, 0.05, 1.3, 0.2, n.fx, 520);
      o.frequency.exponentialRampToValueAtTime(190, t0 + 1.1);
    },
  };

  // [timeline second, effect]
  const CUES = [
    [10.5, (a) => fx.whoosh(a)],
    [14.5, (a) => fx.pop(a, 4)],
    [38.15, (a) => fx.stamp(a)],
    [38.6, (a) => fx.ding(a)],
    [38.85, (a) => fx.ratchet(a)],
    [62.2, (a) => fx.fanfare(a)],
    [62.75, (a) => fx.horn(a)],
    [67.2, (a) => fx.stamp(a)],
    [67.5, (a) => fx.ding(a)],
    [67.6, (a) => fx.rumble(a)],
    [68.6, (a) => fx.vroom(a)],
    [70.2, (a) => fx.horn(a)],
    [84.0, (a) => fx.whoosh(a, false)],
    [95.6, (a) => fx.pop(a, 8)],
  ];
  for (let i = 0; i < 15; i++) CUES.push([16.2 + i * 0.36, (a) => fx.pop(a, i)]);
  for (let k = 0; k < 5; k++) for (let j = 0; j < 4; j++) CUES.push([stationStart(k, j), (a) => fx.ratchet(a, j)]);
  for (const f of [58.9, 59.85, 60.55, 61.65]) CUES.push([f, (a) => fx.pop(a, 2)]);

  // --- Sequencer ------------------------------------------------------------

  function scheduleStep(i, t0) {
    const s = i % 16;
    const bar = Math.floor(i / 16);
    const chord = CHORDS[bar % 4];
    const { inc, con, ops, play } = mix;
    const band = con + ops; // how much of the full band is in

    // bass: root, fifth, root, fifth
    if (s % 4 === 0) tone('triangle', mtof(s % 8 === 0 ? chord.bass : chord.fifth), t0, 0.006, 0.26, 0.5, n.bass, 900);
    if (s === 14 && band > 0.3) tone('triangle', mtof(chord.bass + 2), t0, 0.006, 0.12, 0.3, n.bass, 900);

    // off-beat stabs: the bounce
    if (s % 4 === 2) {
      const lvl = 0.07 + 0.05 * band;
      for (const note of chord.tones) tone('square', mtof(note), t0, 0.004, 0.09, lvl, n.stab, 1700);
    }

    // marimba: a pentatonic line that repeats its rhythm so it reads as a tune
    if (play > 0.5) {
      const phrase = bar % 4;
      const rhythm = RHYTHMS[[0, 1, 0, 2 + (Math.floor(bar / 4) % 2)][phrase]];
      if (rhythm.includes(s) && (inc < 0.5 || s % 2 === 0 || hash(i) > 0.4)) {
        const seed = Math.floor(bar / 8) * 64 + (phrase === 2 ? 0 : phrase) * 16 + s; // bars 1 and 3 share notes
        const move = Math.floor(hash(seed) * 5) - 2;
        melodyIdx = Math.min(PENTA.length - 1, Math.max(0, (s === 0 ? 4 + Math.floor(hash(seed + 7) * 3) - 1 : melodyIdx) + move));
        marimba(PENTA[melodyIdx], t0, s % 4 === 0 ? 0.3 : 0.2);
        if (ops > 0.5 && s % 4 === 0) {
          const o = tone('sine', mtof(PENTA[melodyIdx] + 12), t0, 0.03, 0.34, 0.07, n.whistle);
          o.detune.setValueAtTime(0, t0);
          o.detune.linearRampToValueAtTime(18, t0 + 0.2);
        }
      }
    }

    // percussion
    if (s % 2 === 0) noiseHit(t0, 0.03, s % 4 === 0 ? 0.05 : 0.09, 'highpass', 6500, n.perc);
    else if (band > 0.5) noiseHit(t0, 0.02, 0.04, 'highpass', 7500, n.perc);
    if (inc > 0.05 && (s === 4 || s === 12)) tone('sine', 880, t0, 0.002, 0.05, 0.12 * inc, n.perc);
    if (band > 0.05) {
      if (s === 0 || s === 8 || s === 11) kick(t0, s === 11 ? 0.45 : 0.85);
      if (s === 4 || s === 12) noiseHit(t0, 0.11, 0.42, 'bandpass', 1900, n.drums, 0.8);
    }
    // the hall's own clank
    if (con > 0.5 && (s === 3 || s === 10) && hash(i + 5) > 0.35) {
      tone('square', 1320, t0, 0.002, 0.05, 0.05, n.perc, 4000);
      tone('square', 1975, t0, 0.002, 0.04, 0.04, n.perc, 5000);
    }
  }

  function pump() {
    if (!enabled || !ctx) return;
    const now = ctx.currentTime;
    if (nextStep < now) nextStep = now + 0.05;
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
      n.master.gain.setTargetAtTime(MASTER, now, 0.25);
      stepIndex = Math.ceil(stepIndex / 16) * 16;
      nextStep = now + 0.08;
      if (!timer) timer = setInterval(pump, 40);
      pump();
    } else {
      n.master.gain.setTargetAtTime(0, now, 0.12);
      suspendTimer = setTimeout(() => !enabled && ctx.suspend(), 1200);
    }
    return enabled;
  }

  function update(t, playing) {
    mix.con = sstep(39, 41.5, t) * (1 - sstep(66.5, 68.5, t));
    mix.ops = sstep(66.5, 68.5, t) * (1 - sstep(93, 96, t));
    mix.inc = 1 - mix.con - mix.ops;
    mix.play = playing ? 1 : 0;
    if (!enabled || !ctx) {
      prevT = t;
      return;
    }
    const now = ctx.currentTime;
    const band = mix.con + mix.ops;
    n.drums.gain.setTargetAtTime(band * mix.play * 0.5, now, 0.3);
    n.stab.gain.setTargetAtTime(0.35 + 0.4 * band, now, 0.3);
    n.whistle.gain.setTargetAtTime(mix.ops * 0.6, now, 0.5);
    n.perc.gain.setTargetAtTime(mix.play ? 0.4 : 0.15, now, 0.3);

    const dt = t - prevT;
    if (playing && dt > 0 && dt < 0.5) {
      for (const [at, fire] of CUES) if (prevT < at && t >= at) fire(now + 0.02);
    }
    prevT = t;
  }

  function level() {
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
    n.master.gain.setTargetAtTime(document.hidden ? 0 : MASTER, ctx.currentTime, 0.2);
  });

  return {
    setEnabled,
    update,
    level,
    get enabled() {
      return enabled;
    },
  };
}
