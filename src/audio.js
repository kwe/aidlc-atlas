// Generative ambient score, synthesised live with the Web Audio API.
// No audio files: everything is oscillators, noise and one generated reverb.
//
// The music follows the flight. Each phase has its own harmony and texture:
//   Inception    - open, suspended chords and sparse bell tones
//   Construction - a minor turn, a pulse and a plucked sequence for the Bolts
//   Operations   - resolved major chords, a slow heartbeat, more shimmer

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const sstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const CHORDS = {
  inception: [
    { bass: 38, pad: [57, 62, 64, 69] },
    { bass: 35, pad: [57, 62, 66, 69] },
    { bass: 43, pad: [59, 62, 66, 69] },
    { bass: 45, pad: [57, 61, 64, 69] },
  ],
  construction: [
    { bass: 38, pad: [57, 60, 64, 65] },
    { bass: 34, pad: [58, 62, 65, 69] },
    { bass: 41, pad: [57, 60, 65, 69] },
    { bass: 36, pad: [55, 60, 64, 67] },
  ],
  operations: [
    { bass: 38, pad: [57, 62, 66, 69] },
    { bass: 37, pad: [57, 61, 64, 69] },
    { bass: 35, pad: [59, 62, 66, 71] },
    { bass: 43, pad: [59, 62, 67, 71] },
  ],
};

const SPARKLE = {
  inception: [74, 76, 78, 81, 83, 86, 88, 90],
  construction: [74, 77, 79, 81, 84, 86],
  operations: [74, 76, 78, 81, 83, 86, 88, 93],
};

const STEP = 0.2; // one sixteenth at 75 bpm
const STEPS_PER_CHORD = 32;
const MASTER_LEVEL = 0.85;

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
  let prevT = 0;
  const mix = { inc: 1, con: 0, ops: 0, rhythm: 0 };

  function impulse(seconds, decay) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const k = i / len;
        // The tail darkens as it decays, like a large space.
        lp += (Math.random() * 2 - 1 - lp) * (0.65 * (1 - k) + 0.05);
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

    const master = ctx.createGain();
    master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    comp.attack.value = 0.02;
    comp.release.value = 0.4;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    master.connect(comp);
    comp.connect(analyser);
    analyser.connect(ctx.destination);

    const dry = ctx.createGain();
    dry.gain.value = 0.75;
    dry.connect(master);

    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(5.5, 2.4);
    const wet = ctx.createGain();
    wet.gain.value = 0.85;
    reverb.connect(wet);
    wet.connect(master);

    // Echo for bells and plucks
    const delay = ctx.createDelay(2);
    delay.delayTime.value = STEP * 3;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.4;
    const delayTone = ctx.createBiquadFilter();
    delayTone.type = 'lowpass';
    delayTone.frequency.value = 2600;
    delay.connect(delayTone);
    delayTone.connect(feedback);
    feedback.connect(delay);
    delayTone.connect(reverb);
    const delayOut = ctx.createGain();
    delayOut.gain.value = 0.45;
    delayTone.connect(delayOut);
    delayOut.connect(dry);

    // Pad: all chord voices pass through one slowly breathing filter
    const padBus = ctx.createGain();
    padBus.gain.value = 0.9;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 750;
    padFilter.Q.value = 0.7;
    padBus.connect(padFilter);
    padFilter.connect(dry);
    padFilter.connect(reverb);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 220;
    lfo.connect(lfoDepth);
    lfoDepth.connect(padFilter.frequency);
    lfo.start();

    // Bass: a sine with a quiet octave above so small speakers still carry it
    const bassGain = ctx.createGain();
    bassGain.gain.value = 0.2;
    const bassA = ctx.createOscillator();
    bassA.type = 'sine';
    const bassB = ctx.createOscillator();
    bassB.type = 'triangle';
    const bassBGain = ctx.createGain();
    bassBGain.gain.value = 0.28;
    const bassTone = ctx.createBiquadFilter();
    bassTone.type = 'lowpass';
    bassTone.frequency.value = 420;
    bassA.connect(bassGain);
    bassB.connect(bassBGain);
    bassBGain.connect(bassGain);
    bassGain.connect(bassTone);
    bassTone.connect(dry);
    bassA.frequency.value = mtof(38);
    bassB.frequency.value = mtof(50);
    bassA.start();
    bassB.start();

    // Wind: filtered noise that rises with the camera's speed
    const noise = noiseBuffer(3);
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noise;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.5;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.012;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(dry);
    windGain.connect(reverb);
    windSrc.start();

    // Rhythm bus: only audible in Construction, and only while the flight plays
    const rhythm = ctx.createGain();
    rhythm.gain.value = 0;
    rhythm.connect(dry);
    const pluckBus = ctx.createGain();
    pluckBus.gain.value = 0;
    pluckBus.connect(dry);
    pluckBus.connect(delay);
    pluckBus.connect(reverb);

    // Heartbeat bus for Operations
    const heart = ctx.createGain();
    heart.gain.value = 0;
    heart.connect(dry);
    heart.connect(reverb);

    // Bells
    const bellBus = ctx.createGain();
    bellBus.gain.value = 1;
    bellBus.connect(delay);
    bellBus.connect(reverb);
    const bellDry = ctx.createGain();
    bellDry.gain.value = 0.5;
    bellBus.connect(bellDry);
    bellDry.connect(dry);

    n = { master, analyser, dry, reverb, delay, padBus, padFilter, bassA, bassB, windFilter, windGain, rhythm, pluckBus, heart, bellBus, noise };
  }

  // --- Voices ---------------------------------------------------------------

  function padVoice(note, t0, dur, level) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(level, t0 + 2.4);
    g.gain.setValueAtTime(level, t0 + dur - 0.4);
    g.gain.linearRampToValueAtTime(0, t0 + dur + 3.2);
    g.connect(n.padBus);
    for (const det of [-8, 7]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(note);
      o.detune.value = det + (Math.random() - 0.5) * 4;
      o.connect(g);
      o.start(t0);
      o.stop(t0 + dur + 3.3);
    }
  }

  function bell(note, t0, level, long = 2.4) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(level, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + long);
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.4 - 0.7;
    g.connect(pan);
    pan.connect(n.bellBus);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = mtof(note);
    o.connect(g);
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = mtof(note) * 2.01;
    const g2 = ctx.createGain();
    g2.gain.value = 0.18;
    o2.connect(g2);
    g2.connect(g);
    o.start(t0);
    o2.start(t0);
    o.stop(t0 + long + 0.1);
    o2.stop(t0 + long + 0.1);
  }

  function pluck(note, t0, level) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = mtof(note);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 3;
    f.frequency.setValueAtTime(2600, t0);
    f.frequency.exponentialRampToValueAtTime(380, t0 + 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(level, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.38);
    o.connect(f);
    f.connect(g);
    g.connect(n.pluckBus);
    o.start(t0);
    o.stop(t0 + 0.42);
  }

  function thump(t0, level, from, to, bus) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(from, t0);
    o.frequency.exponentialRampToValueAtTime(to, t0 + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(level, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);
    o.connect(g);
    g.connect(bus);
    o.start(t0);
    o.stop(t0 + 0.45);
  }

  function tick(t0, level) {
    const s = ctx.createBufferSource();
    s.buffer = n.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);
    s.connect(f);
    f.connect(g);
    g.connect(n.rhythm);
    s.start(t0, Math.random() * 2, 0.06);
  }

  /** Passing a validation gate: a held chord and a breath of air. */
  function gateSwell(t0) {
    [62, 69, 74, 76, 81].forEach((note, i) => bell(note, t0 + i * 0.07, 0.085, 5.5));
    const s = ctx.createBufferSource();
    s.buffer = n.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(260, t0 - 0.9);
    f.frequency.exponentialRampToValueAtTime(3200, t0 + 0.1);
    f.frequency.exponentialRampToValueAtTime(500, t0 + 1.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0 - 0.9);
    g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.7);
    s.connect(f);
    f.connect(g);
    g.connect(n.dry);
    g.connect(n.reverb);
    s.start(Math.max(ctx.currentTime, t0 - 0.9), 0, 2.8);
  }

  // --- Sequencer ------------------------------------------------------------

  const phaseName = () => (mix.con >= mix.inc && mix.con >= mix.ops ? 'construction' : mix.ops > mix.inc ? 'operations' : 'inception');

  function scheduleStep(i, t0) {
    const s = i % STEPS_PER_CHORD;
    if (s === 0) {
      const set = CHORDS[phaseName()];
      chord = set[chordIndex % set.length];
      chordIndex++;
      const dur = STEPS_PER_CHORD * STEP;
      chord.pad.forEach((note) => padVoice(note, t0, dur, 0.04));
      n.bassA.frequency.setTargetAtTime(mtof(chord.bass), t0, 0.35);
      n.bassB.frequency.setTargetAtTime(mtof(chord.bass + 12), t0, 0.35);
    }

    // Construction: the Bolt sequence
    if (mix.con > 0.03) {
      const order = [0, 2, 1, 3, 2, 3, 1, 2];
      const note = chord.pad[order[i % 8]] + (i % 16 >= 8 ? 12 : 0);
      pluck(note, t0, (s % 4 === 0 ? 0.11 : 0.065) * (0.8 + Math.random() * 0.4));
      if (i % 8 === 0) thump(t0, 0.5, 105, 44, n.rhythm);
      if (i % 8 === 5) thump(t0, 0.22, 95, 44, n.rhythm);
      if (i % 2 === 1) tick(t0, i % 4 === 3 ? 0.05 : 0.025);
    }

    // Operations: a calm double heartbeat
    if (mix.ops > 0.03) {
      if (i % 16 === 0) thump(t0, 0.42, 70, 46, n.heart);
      if (i % 16 === 2) thump(t0, 0.26, 64, 44, n.heart);
    }

    // Bell tones, denser where the landscape is more alive
    const chance = 0.085 * mix.inc + 0.04 * mix.con + 0.15 * mix.ops;
    if (Math.random() < chance) {
      const scale = SPARKLE[phaseName()];
      bell(scale[Math.floor(Math.random() * scale.length)], t0 + Math.random() * STEP, 0.03 + Math.random() * 0.04);
    }
  }

  function pump() {
    if (!enabled || !ctx) return;
    const now = ctx.currentTime;
    if (nextStep < now) nextStep = now + 0.05; // recover after a stalled timer
    while (nextStep < now + 0.3) {
      scheduleStep(stepIndex++, nextStep);
      nextStep += STEP;
    }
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
      n.master.gain.setTargetAtTime(0, now, 0.18);
      suspendTimer = setTimeout(() => !enabled && ctx.suspend(), 1500);
    }
    return enabled;
  }

  /** Call every frame with the timeline time and flight info. */
  function update(t, playing, info) {
    const con = sstep(46.5, 50.5, t) * (1 - sstep(74.5, 78.5, t));
    const back = sstep(101.5, 106, t); // the loop closes: return to the opening harmony
    mix.ops = sstep(74.5, 78.5, t) * (1 - back);
    mix.con = con;
    mix.inc = Math.max(1 - sstep(46.5, 50.5, t), back);
    mix.rhythm = playing ? con : 0;

    if (!enabled || !ctx) {
      prevT = t;
      return;
    }
    const now = ctx.currentTime;
    n.rhythm.gain.setTargetAtTime(mix.rhythm * 0.55, now, 0.5);
    n.pluckBus.gain.setTargetAtTime(mix.rhythm * 0.75, now, 0.5);
    n.heart.gain.setTargetAtTime(mix.ops * 0.6, now, 0.8);
    n.padFilter.frequency.setTargetAtTime(700 + 600 * mix.con + 1150 * mix.ops, now, 2.0);

    const speed = playing ? Math.min(info.speed, 85) : 0;
    n.windGain.gain.setTargetAtTime(0.008 + (speed / 85) * 0.05 + Math.min(info.altitude, 500) / 500 * 0.018, now, 0.6);
    n.windFilter.frequency.setTargetAtTime(300 + speed * 9, now, 0.6);

    // One-shot cues, only when the timeline moves through them at normal speed
    const dt = t - prevT;
    if (playing && dt > 0 && dt < 0.5) {
      for (const cue of [47.6, 75.6]) if (prevT < cue && t >= cue) gateSwell(now + 0.9);
      if (prevT < 1.0 && t >= 1.0) [50, 62, 69, 76].forEach((note, i) => bell(note, now + i * 0.35, 0.07, 6));
    }
    prevT = t;
  }

  /** Output level after the compressor, for checking the mix. */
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
    n.master.gain.setTargetAtTime(document.hidden ? 0 : MASTER_LEVEL, ctx.currentTime, 0.3);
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
