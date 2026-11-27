import '@fontsource/bungee/400.css';
import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import './style.css';

import { createHud } from '../hud.js';
import { PHASES, CAPTIONS, LABELS } from './story.js';
import { DURATION, X, cameraAt, carState, boltsDone, clockText } from './script.js';
import { TYPES, UNITS } from './cars.js';
import { drawSky, drawHills, drawGround, drawBuildingBack, drawBelts, drawFrontWall, drawEndWall, drawOutside, drawHallSigns } from './world.js';
import { actStreet, actStudio, actGate1, actGate1Front, actHall, drawItems, actHallFront, actBayBack, actBayFront, drawCar, actTower, drawTelemetry, drawTraffic, drawPlane } from './acts.js';
import { stationWork } from './script.js';
import { seg, ease } from './draw.js';
import { createSoundtrack } from './audio.js';

const params = new URLSearchParams(location.search);
const loader = document.getElementById('loader');
const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');

let W = 0;
let H = 0;
let dpr = 1;
function resize() {
  dpr = Math.min(devicePixelRatio || 1, Number(params.get('dpr')) || 2);
  W = innerWidth;
  H = innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
}

// Paper grain, drawn once and laid over every frame
const grain = document.createElement('canvas');
grain.width = grain.height = 256;
{
  const g = grain.getContext('2d');
  const img = g.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 16;
  }
  g.putImageData(img, 0, 0);
}

function boot() {
  resize();
  addEventListener('resize', resize);

  let t = Math.min(DURATION - 0.01, Math.max(0, Number(params.get('t')) || 0));
  let playing = !params.has('paused');
  let wall = 0;
  let job = 0; // which one-off is on the line; changes every lap
  const view = { x0: 0, x1: 0, y0: 0, y1: 0 };
  let scale = 1;
  let cam = cameraAt(t);

  // Points the HUD pins labels to. The acts move them every frame.
  const A = {};
  for (const k of ['intent', 'ai', 'team', 'gate1', 'bolt', 'mobc', 'gate2', 'car', 'tower', 'plane']) A[k] = { x: -9999, y: -9999 };

  const seek = (to) => {
    t = Math.min(DURATION - 0.01, Math.max(0, to));
  };
  const toggle = () => {
    playing = !playing;
  };

  const project = (p) => {
    const x = (p.x - cam.x) * scale + W / 2;
    const y = (p.y - cam.y) * scale + H / 2;
    return { x, y, visible: x > 20 && x < W - 60 && y > H * 0.13 && y < H * 0.86 };
  };

  const hud = createHud({ duration: DURATION, phases: PHASES, captions: CAPTIONS, labels: LABELS, anchors: A, project, titleRange: [0.5, 6.4], onSeek: seek, onToggle: toggle });
  if (params.has('clean')) document.body.classList.add('clean');

  // --- Sound ---------------------------------------------------------------
  const sound = createSoundtrack();
  const soundBtn = document.getElementById('sound');
  const setSound = (on) => {
    const now = sound.setEnabled(on);
    soundBtn.classList.remove('invite');
    soundBtn.classList.toggle('on', now);
    soundBtn.setAttribute('aria-pressed', String(now));
    soundBtn.querySelector('.sound-label').textContent = now ? 'Sound on' : 'Sound off';
    try {
      localStorage.setItem('atlas-sound', now ? '1' : '0');
    } catch {}
  };
  soundBtn.addEventListener('click', () => setSound(!sound.enabled));
  let wantSound = false;
  try {
    wantSound = localStorage.getItem('atlas-sound') === '1';
  } catch {}
  if (wantSound) {
    const resume = (e) => {
      removeEventListener('pointerdown', resume, true);
      removeEventListener('keydown', resume, true);
      const viaToggle = e.target?.closest?.('#sound') || e.key?.toLowerCase() === 'm';
      if (!viaToggle && !sound.enabled) setSound(true);
    };
    addEventListener('pointerdown', resume, true);
    addEventListener('keydown', resume, true);
  } else soundBtn.classList.add('invite');

  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === ' ') toggle();
    else if (k === 'arrowright') seek(t + 5);
    else if (k === 'arrowleft') seek(t - 5);
    else if (k === '1' || k === '2' || k === '3') seek(PHASES[Number(k) - 1].start + 0.01);
    else if (k === '0' || k === 'home') seek(0);
    else if (k === 'h') document.body.classList.toggle('clean');
    else if (k === 'm') setSound(!sound.enabled);
    else if (k === 'f') {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen?.();
    } else return;
    e.preventDefault();
  });

  let idleTimer;
  const wake = () => {
    document.body.classList.remove('idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => document.body.classList.add('idle'), 3500);
  };
  addEventListener('pointermove', wake);
  wake();

  let last = performance.now();
  let frameMs = 0; // smoothed cost of drawing one frame
  function frame(now = performance.now()) {
    now = performance.now();
    const dt = Math.min(Math.max((now - last) / 1000, 0), 0.1);
    last = now;
    wall += dt;
    if (playing) {
      t += dt;
      if (t >= DURATION) {
        t -= DURATION;
        job++; // a new one-off rolls onto the line
      }
    }

    const type = TYPES[job % TYPES.length];
    const st = {
      t,
      time: wall,
      job,
      jobNo: String(7 + job).padStart(2, '0'),
      type,
      prev: TYPES[(job + TYPES.length - 1) % TYPES.length],
      next: TYPES[(job + 1) % TYPES.length],
      A,
    };

    // Camera. On narrow screens pull back so the action still fits.
    cam = cameraAt(t);
    const fit = Math.min(1, Math.max(0.5, W / H / 1.55));
    scale = (H / 1000) * cam.zoom * fit;
    // On narrow screens the caption card spans the width, so lift the scene clear of it.
    if (W < 820) cam.y += (H * 0.13) / scale;
    const hw = W / 2 / scale;
    const hh = H / 2 / scale;
    view.x0 = cam.x - hw;
    view.x1 = cam.x + hw;
    view.y0 = cam.y - hh;
    view.y1 = cam.y + hh;

    const c = ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawSky(c, W, H, cam, scale, wall);

    c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (W / 2 - cam.x * scale), dpr * (H / 2 - cam.y * scale));
    const cs = carState(t);
    const carOnHill = cs && cs.s < 0.99;
    const inBuilding = view.x1 > X.wall - 200 && view.x0 < X.door + 200;

    drawHills(c, view, wall);
    drawTraffic(c, st);
    if (carOnHill) drawCar(c, st, cs);
    drawGround(c, view);
    drawOutside(c, view, wall);

    if (inBuilding) {
      const active = [0, 1, 2, 3].map((j) => {
        let a = 0;
        for (let k = 0; k < 5; k++) if (stationWork(k, j, t) >= 0) a = 1;
        return a;
      });
      const units = UNITS.map((u, i) => (i === 2 ? { ...u, color: type.color } : u));
      drawBuildingBack(c, view, wall);
      if (view.x0 < 3100) actStudio(c, st);
      if (view.x1 > 3000 && view.x0 < 4300) actGate1(c, st);
      if (view.x1 > X.hall0 - 100) {
        drawHallSigns(c, units, active);
        actHall(c, st);
      }
      drawBelts(c, wall);
      drawItems(c, st);
      if (view.x1 > 3000 && view.x0 < 4300) actGate1Front(c, st);
      if (view.x1 > X.hall0 - 100 && view.x0 < X.hall1 + 200) actHallFront(c, st);
      if (view.x1 > X.hall1 - 200) actBayBack(c, st);
      drawFrontWall(c, wall);
    }
    if (view.x1 > 7500) actTower(c, st);
    if (view.x0 < 1700) actStreet(c, st);
    if (cs && !carOnHill) drawCar(c, st, cs);
    if (inBuilding) {
      if (view.x1 > X.hall1 - 200) actBayFront(c, st);
      drawEndWall(c, ease.io(seg(t, 67.6, 68.6)) * (1 - ease.io(seg(t, 72, 73.5))));
    }
    drawTelemetry(c, st, cs);
    drawPlane(c, st);

    // paper grain and a soft vignette, in screen space
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = c.createPattern(grain, 'repeat');
    c.fillRect(0, 0, W, H);

    frameMs += (performance.now() - now - frameMs) * 0.1;
    hud.update(t, playing, [`No. ${st.jobNo} · ${type.name}`, clockText(t), `${String(boltsDone(t)).padStart(2, '0')} / 20`]);
    sound.update(t, playing);
    requestAnimationFrame(frame);
  }

  window.__workshop = {
    seek,
    play: () => (playing = true),
    pause: () => (playing = false),
    get time() {
      return t;
    },
    setJob: (n) => (job = n),
    get frameMs() {
      return +frameMs.toFixed(2);
    },
    sound,
  };

  frame();
  requestAnimationFrame(() => loader.classList.add('done'));
}

// Canvas text needs the fonts loaded before the first frame.
Promise.all([document.fonts.load('40px Bungee'), document.fonts.load('500 16px Rubik')])
  .catch(() => {})
  .then(() => {
    try {
      boot();
    } catch (err) {
      console.error(err);
      loader.classList.add('error');
      loader.textContent = `The workshop could not open. ${err.message}`;
    }
  });
