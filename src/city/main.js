import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/700-italic.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './style.css';

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { U, MAX_CARS } from './world/shared.js';
import { createGround } from './world/ground.js';
import { createSky, createRain } from './world/sky.js';
import { createBuildings } from './world/buildings.js';
import { createCars } from './world/cars.js';
import { createEnvironment } from './world/env.js';
import { createProps, createArms } from './world/props.js';
import { createSigns, SIGN } from './world/signs.js';
import { createGlows, createHelis } from './world/fx.js';
import { createIntent } from './world/intent.js';
import { createTraffic } from './world/traffic.js';
import { ST, lampPosts, sstep, clamp } from './layout.js';
import { DURATION, CARS, CUTS, T, camera as cameraAt, carPose, world, heliPose, anchors, track, districtAt, orbitalPoint } from './choreo.js';
import { PHASES, CAPTIONS, LABELS, OBJECTIVES, STINGERS } from './story.js';
import { createHud } from '../hud.js';
import { createMinimap } from './minimap.js';
import { createSoundtrack } from './audio.js';

const params = new URLSearchParams(location.search);
const loader = document.getElementById('loader');
const LAMP_RGB = [
  [0.62, 0.86, 1.0],
  [1.0, 0.56, 0.2],
  [0.74, 0.66, 1.0],
];
// Fog and horizon glow for the three phases: cold, sodium, violet
const AIR = [
  { fog: [0.008, 0.014, 0.026], glow: [0.03, 0.058, 0.082] },
  { fog: [0.016, 0.012, 0.014], glow: [0.092, 0.052, 0.03] },
  { fog: [0.012, 0.01, 0.026], glow: [0.062, 0.042, 0.1] },
];
// Reduced motion: no camera shake, speed blur or flash on a cut
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TRAIL_DT = 0.028; // seconds between tail-light trail samples

async function boot() {
  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const maxDpr = Number(params.get('dpr')) || 1.5;
  let dpr = Math.min(devicePixelRatio || 1, maxDpr);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.25, 6000);
  camera.layers.enable(1); // layer 1: the rain and the light cones, seen directly but left out of the wet-road reflection

  // --- World ---------------------------------------------------------------
  const reflSize = () => [Math.max(64, Math.round(innerWidth * dpr * 0.5)), Math.max(64, Math.round(innerHeight * dpr * 0.5))];
  const ground = createGround(...reflSize());
  scene.add(ground);
  scene.add(createSky());
  const rain = createRain();
  scene.add(rain);
  const buildings = createBuildings();
  scene.add(buildings.mesh);
  const props = createProps();
  scene.add(props.group);
  const arms = createArms();
  scene.add(arms.mesh);
  const signs = await createSigns();
  scene.add(signs.group);
  const cars = createCars(createEnvironment(renderer));
  scene.add(cars.group);
  const glows = createGlows();
  scene.add(glows.mesh);
  const intent = createIntent();
  scene.add(intent.group);
  const helis = createHelis();
  scene.add(helis.group);
  const traffic = createTraffic();

  // A handful of real lights for the paintwork: sky, the Intent, the crew's pooled
  // headlights, and whichever four street lamps are nearest the action.
  scene.add(new THREE.HemisphereLight(0x8fa0d8, 0x1c1c24, 0.55));
  const boardLight = new THREE.PointLight(0xffdcae, 0, 90, 1.6);
  boardLight.position.set(0, intent.top + 0.6, ST.lot);
  const meetLight = new THREE.PointLight(0xfff0dc, 0, 40, 1.4);
  meetLight.position.set(0, 0.9, ST.lot);
  scene.add(boardLight, meetLight);
  const posts = lampPosts();
  const rig = [0, 1, 2, 3].map(() => {
    const l = new THREE.PointLight(0xffffff, 0, 46, 1.7);
    scene.add(l);
    return l;
  });

  // --- Post ----------------------------------------------------------------
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(dpr);
  composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.38, 0.6, 0.94));
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFade: { value: 0 }, uSpeed: { value: 0 }, uCut: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform float uFade;
      uniform float uSpeed;
      uniform float uCut;
      varying vec2 vUv;
      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      void main() {
        vec2 c = vUv - 0.5;
        float r2 = dot(c, c);
        // Speed pulls the edges of the frame towards the vanishing point
        vec3 col = vec3(0.0);
        float jitter = hash(gl_FragCoord.xy + fract(uTime) * 71.0);
        float pull = uSpeed * r2 * 0.22;
        vec2 off = c * r2 * (0.014 + uSpeed * 0.02);
        for (int i = 0; i < 8; i++) {
          vec2 uv = vUv - c * pull * (float(i) + jitter) / 8.0;
          col += vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
        }
        col /= 8.0;
        // Grade: cool shadows, warm highlights, a little more contrast, then vignette and grain
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(col, col * vec3(0.9, 1.0, 1.12), 1.0 - smoothstep(0.0, 0.35, l));
        col = mix(col, col * vec3(1.06, 1.0, 0.94), smoothstep(0.4, 1.2, l));
        col = mix(vec3(l), col, 1.08);
        col *= mix(1.0, 0.36, smoothstep(0.1, 0.7, r2));
        col += (hash(gl_FragCoord.xy + fract(uTime) * 311.0) - 0.5) * 0.014;
        // A cut lands with a frame of exposure, the way a splice does
        col *= 1.0 + uCut * 0.5;
        gl_FragColor = vec4(max(col, 0.0) * uFade, 1.0);
      }
    `,
  });
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  // --- Timeline ------------------------------------------------------------
  let t = clamp(Number(params.get('t')) || 0, 0, DURATION - 0.01);
  let playing = !params.has('paused');
  let wall = 0;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const seek = (to) => {
    t = clamp(to, 0, DURATION - 0.01);
  };
  const toggle = () => {
    playing = !playing;
  };

  const pv = new THREE.Vector3();
  const project = (point) => {
    pv.set(point.x, point.y, point.z).project(camera);
    return {
      x: (pv.x * 0.5 + 0.5) * innerWidth,
      y: (-pv.y * 0.5 + 0.5) * innerHeight,
      visible: pv.z < 1 && Math.abs(pv.x) < 0.96 && pv.y > -0.72 && pv.y < 0.72,
    };
  };
  const hud = createHud({
    duration: DURATION,
    phases: PHASES,
    captions: CAPTIONS,
    labels: LABELS,
    anchors,
    project,
    titleRange: [0.8, 8.6],
    onSeek: seek,
    onToggle: toggle,
  });
  if (params.has('clean')) document.body.classList.add('clean');
  const minimap = createMinimap(document.querySelector('#radar canvas'));
  const objective = document.querySelector('.objective b');
  const stinger = document.getElementById('stinger');
  const stingerTitle = stinger.querySelector('h3');
  const stingerSub = stinger.querySelector('p');
  let shownObjective = null;
  let shownStinger = null;

  // --- Sound ---------------------------------------------------------------
  // Browsers only allow audio after a gesture, so sound is opt-in. The choice
  // is remembered, and restored on the first interaction of the next visit.
  const sound = createSoundtrack();
  const soundBtn = document.getElementById('sound');
  const remember = (on) => {
    try {
      localStorage.setItem('atlas-sound', on ? '1' : '0');
    } catch {}
  };
  const setSound = (on) => {
    const now = sound.setEnabled(on);
    soundBtn.classList.remove('invite');
    soundBtn.classList.toggle('on', now);
    soundBtn.setAttribute('aria-pressed', String(now));
    soundBtn.querySelector('.sound-label').textContent = now ? 'Sound on' : 'Sound off';
    remember(now);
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
  addEventListener('pointermove', (e) => {
    pointer.tx = (e.clientX / innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / innerHeight) * 2 - 1;
    wake();
  });
  wake();

  // Widen the lens on portrait screens so the action stays in frame.
  const widen = () => 1 + Math.max(0, 1 - camera.aspect) * 0.75;
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setSize(innerWidth, innerHeight);
    ground.getRenderTarget().setSize(...reflSize());
  });

  // --- Adaptive resolution: hold frame rate on slower GPUs ------------------
  // Lower the resolution only if that actually buys frames. Where the browser
  // caps the frame rate (low power mode, background panes) it would not, so
  // the trial is undone and adaptation switches off.
  const setDpr = (v) => {
    dpr = v;
    renderer.setPixelRatio(v);
    composer.setPixelRatio(v);
    ground.getRenderTarget().setSize(...reflSize());
  };
  let adaptive = !params.has('dpr');
  let slow = 0;
  let acc = 0;
  let frames = 0;
  let trial = null;
  function adapt(dt) {
    if (!adaptive) return;
    acc += dt;
    frames++;
    if (acc < 2) return;
    const fps = frames / acc;
    acc = 0;
    frames = 0;
    if (trial) {
      if (fps < trial.fps * 1.12) {
        setDpr(trial.dpr);
        adaptive = false;
      }
      trial = null;
      return;
    }
    if (fps < 42 && dpr > 0.8) {
      if (++slow >= 2) {
        slow = 0;
        trial = { fps, dpr };
        setDpr(Math.max(0.75, dpr - 0.25));
      }
    } else slow = 0;
  }

  // --- One frame -----------------------------------------------------------
  const tgt = new THREE.Vector3();
  const air = (z) => {
    const a = sstep(ST.gate1 - 120, ST.gate1 + 160, z);
    const b = sstep(ST.gate2 - 120, ST.gate2 + 160, z);
    const mix = (k) =>
      AIR[0][k].map((v, i) => {
        const mid = v + (AIR[1][k][i] - v) * a;
        return mid + (AIR[2][k][i] - mid) * b;
      });
    return { fog: mix('fog'), glow: mix('glow') };
  };
  const states = new Array(MAX_CARS).fill(null);

  function step(dt) {
    wall += dt;
    if (playing) {
      t += dt;
      if (t >= DURATION) t -= DURATION;
    }
    pointer.x += (pointer.tx - pointer.x) * 0.04;
    pointer.y += (pointer.ty - pointer.y) * 0.04;

    // Camera: the shot's pose, plus a slow handheld drift, shake on the shots that ask for it, and a little pointer parallax
    const shot = cameraAt(t);
    const sh = calm ? 0 : shot.shake || 0;
    camera.position.set(
      shot.p[0] + Math.sin(wall * 0.41) * 0.05 + (Math.sin(wall * 23.0) * 0.012 + Math.sin(wall * 37.0) * 0.008) * sh,
      shot.p[1] + Math.sin(wall * 0.33 + 2.0) * 0.035 + (Math.sin(wall * 29.0) * 0.014 + Math.sin(wall * 47.0) * 0.007) * sh,
      shot.p[2] + Math.cos(wall * 0.29) * 0.04
    );
    camera.fov = Math.min(shot.fov * widen(), 110);
    camera.updateProjectionMatrix();
    camera.up.set(0, 1, 0);
    camera.lookAt(tgt.set(shot.q[0], shot.q[1], shot.q[2]));
    camera.rotateZ(Math.sin(wall * 31.0) * 0.0016 * sh);
    camera.rotateY(-pointer.x * 0.03);
    camera.rotateX(pointer.y * 0.02);

    const w = world(t);
    track(t);

    // Air follows the place the story is in
    const homeward = t > T.pulse[0];
    const focusZ = t < T.depart ? ST.lot : w.leadZ;
    const a = air(focusZ);
    U.uFog.value.setRGB(...a.fog);
    U.uGlow.value.setRGB(...a.glow);
    U.uTime.value = wall;
    U.uT.value = t;
    U.uIntent.value = w.intent;
    U.uInk.value = w.ink;
    U.uProposal.value = w.proposal;
    U.uPrune.value = w.prune;
    U.uRouteHead.value = w.routeHead;
    w.deploy.forEach((d, i) => (U.uDeploy.value[i] = d));
    U.uLive.value = w.live;
    props.deck.uniforms.uPulse.value = w.pulse;
    signs.state[SIGN.gate1] = w.gate1;
    signs.state[SIGN.gate2] = w.gate2;
    w.gantry.forEach((g, k) => (signs.state[SIGN.gantry + k] = g));
    w.deploy.forEach((d, i) => (signs.state[SIGN.tower + i] = sstep(0.55, 0.9, d)));

    // Everything that glows
    glows.begin();
    let pooled = 0;
    let lead = null;
    for (let j = 0; j < CARS; j++) {
      const p = carPose(j, t);
      states[j] = p;
      if (!p) continue;
      p.history = (k) => carPose(j, t - k * TRAIL_DT) || p;
      if (j === 2) lead = p;
      if (t < T.depart + 6) pooled += p.lights;
    }
    cars.update(states, glows);
    arms.update([w.gate1, w.gate2], glows);
    helis.update([heliPose(0, t), heliPose(1, t)], glows, wall);
    traffic.update(t, glows, camera.position);
    for (const b of buildings.beacons) {
      const blink = 0.25 + 0.75 * Math.max(0, Math.sin(wall * 2.1 + b[3] * 6.0)) ** 6;
      glows.add(b[0], b[1], b[2], 2.6 * blink, 0.12 * blink, 0.08 * blink, 1.5, 0.75, 0.3);
    }
    if (w.pulse >= 0) {
      const p = orbitalPoint(w.pulse);
      glows.add(p[0], p[1] + 1.2, p[2], 0.4, 1.9, 1.35, 10, 3.2, 1);
    }
    intent.update(w.intent, glows);
    // From across the city the Intent is a single point of light
    const far = w.intent * sstep(120, 420, Math.hypot(camera.position.x, camera.position.z - ST.lot));
    glows.add(0, 5, ST.lot, 1.9 * far, 1.5 * far, 0.95 * far, 7, 3.5, 0.6);
    glows.end();

    // Real lights
    boardLight.intensity = 80 * Math.min(w.intent, 1.5);
    meetLight.intensity = 10 * pooled;
    const fx = lead ? lead.x : 0;
    const fz = lead ? lead.z : ST.lot;
    const near = posts
      .map((p) => [p, (p[0] - fx) ** 2 * 0.3 + (p[1] - fz) ** 2])
      .sort((p, q) => p[1] - q[1])
      .slice(0, 4);
    rig.forEach((l, i) => {
      const p = near[i][0];
      const tall = p[2] > 0;
      const inward = tall ? -Math.sign(p[0]) : Math.sign(Math.round(p[0] / 48) * 48 - p[0]);
      l.position.set(p[0] + inward * (tall ? 2.4 : 1.4), tall ? 9.3 : 7.3, p[1]);
      l.color.setRGB(...LAMP_RGB[p[2]]);
      l.intensity = near[i][1] < 46 * 46 ? 240 : 0;
    });

    // Grade
    const speed = lead ? lead.speed : 0;
    const cutAge = Math.min(...CUTS.map((c) => (t >= c ? t - c : 99)));
    grade.uniforms.uTime.value = wall;
    // Full speed blur only on the shots that ride with the cars; a wide shot of fast cars is not itself moving fast
    grade.uniforms.uSpeed.value = calm ? 0 : sstep(18, 68, speed) * (sh ? 1 : 0.25);
    grade.uniforms.uCut.value = calm ? 0 : Math.exp(-cutAge * 9);
    grade.uniforms.uFade.value = sstep(0, 1.6, t) * (1 - sstep(DURATION - 2.0, DURATION - 0.15, t));
    rain.material.uniforms.uSpeed.value = speed;

    // HUD
    const bolts = Math.round(20 * sstep(T.launch1, T.gantry[3] + 4, t));
    hud.update(t, playing, [
      homeward && t < T.pulse[1] ? 'The Orbital' : districtAt(homeward ? ST.lot : focusZ),
      `${String(Math.round(speed * 3.6)).padStart(3, '0')} km/h`,
      `${String(bolts).padStart(2, '0')} / 20`,
    ]);
    const obj = OBJECTIVES.reduce((acc, o) => (t >= o[0] ? o[1] : acc), OBJECTIVES[0][1]);
    if (obj !== shownObjective) objective.textContent = shownObjective = obj;
    const st = STINGERS.find((s) => t >= s.from && t < s.to) || null;
    if (st !== shownStinger) {
      shownStinger = st;
      if (st) {
        stingerTitle.textContent = st.title;
        stingerSub.textContent = st.sub;
      }
      stinger.classList.toggle('on', !!st);
    }
    minimap.draw(t, { x: 0, z: clamp(focusZ, ST.lot, ST.towers) }, PHASES.find((p) => t < p.end).color);

    sound.update(t, playing, { speed });
    composer.render(dt);
  }

  let last = performance.now();
  function frame(now = performance.now()) {
    const dt = Math.min(Math.max((now - last) / 1000, 0), 0.1);
    last = now;
    step(dt);
    if (playing) adapt(dt);
    requestAnimationFrame(frame);
  }

  // Reflector clones this camera, layers included, the first time it renders.
  // Make the clone now and take layer 1 off it, so the wet road does not mirror
  // the rain or the cones.
  ground.getReflectionCamera(camera).layers.set(0);

  // Dev handle: scrub from the console, draw without waiting for an animation frame.
  window.__city = {
    seek,
    play: () => (playing = true),
    pause: () => (playing = false),
    get time() {
      return t;
    },
    get dpr() {
      return dpr;
    },
    camera,
    renderer,
    sound,
    /** Jump to a time and draw it, whether or not the tab is getting animation frames. */
    still(to, n = 2) {
      playing = false;
      seek(to);
      for (let i = 0; i < n; i++) step(1 / 60);
    },
    /** Milliseconds per fully finished frame, independent of the display's frame pacing. */
    bench(n = 40) {
      const gl = renderer.getContext();
      const px = new Uint8Array(4);
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        step(0);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      }
      return +((performance.now() - t0) / n).toFixed(2);
    },
  };

  frame();
  loader.classList.add('done');
}

// A timer, not an animation frame, so the page also boots in a background tab.
setTimeout(() => {
  boot().catch((err) => {
    console.error(err);
    loader.classList.add('error');
    loader.textContent = `This drive needs WebGL 2. ${err.message}`;
  });
}, 40);
