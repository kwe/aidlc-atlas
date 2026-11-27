import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './style.css';

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { U, PALETTE, sstep } from './world/common.js';
import { createTerrain, heightAt } from './world/terrain.js';
import { createWater } from './world/water.js';
import { createSky, createAurora } from './world/sky.js';
import { createStreams, createFeedbackArc } from './world/streams.js';
import { createLandmarks } from './world/landmarks.js';
import { createMotes, createSparks } from './world/particles.js';
import { createFlight } from './flight.js';
import { createHud } from './hud.js';
import { createSoundtrack } from './audio.js';
import { PHASES, CAPTIONS, LABELS } from './story.js';

const params = new URLSearchParams(location.search);
const loader = document.getElementById('loader');

function boot() {
  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const maxDpr = Number(params.get('dpr')) || 1.5;
  let dpr = Math.min(devicePixelRatio || 1, maxDpr);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight, false);

  const scene = new THREE.Scene();
  // Widen the lens on portrait screens so landmarks stay in frame.
  const fovFor = (aspect) => 56 + Math.max(0, 1 - aspect) * 42;
  const camera = new THREE.PerspectiveCamera(fovFor(innerWidth / innerHeight), innerWidth / innerHeight, 0.5, 6000);

  // --- World ---------------------------------------------------------------
  const sky = createSky(dpr);
  scene.add(sky);
  scene.add(createAurora());
  scene.add(createTerrain());
  scene.add(createWater());
  const streams = createStreams();
  scene.add(streams.group);
  scene.add(createFeedbackArc());
  const landmarks = createLandmarks(streams.samples);
  scene.add(landmarks.group);
  scene.add(createMotes(dpr));
  scene.add(createSparks(dpr));

  // --- Post ----------------------------------------------------------------
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(dpr);
  composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.55, 0.55);
  composer.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFade: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform float uFade;
      varying vec2 vUv;
      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      void main() {
        vec2 c = vUv - 0.5;
        float r2 = dot(c, c);
        vec2 off = c * r2 * 0.012;
        vec3 col = vec3(
          texture2D(tDiffuse, vUv + off).r,
          texture2D(tDiffuse, vUv).g,
          texture2D(tDiffuse, vUv - off).b
        );
        col *= mix(1.0, 0.42, smoothstep(0.08, 0.62, r2));
        col += (hash(gl_FragCoord.xy + fract(uTime) * 311.0) - 0.5) * 0.010;
        gl_FragColor = vec4(max(col, 0.0) * uFade, 1.0);
      }
    `,
  });
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  // --- Flight + HUD --------------------------------------------------------
  const flight = createFlight();
  const DURATION = flight.duration;
  let t = THREE.MathUtils.clamp(Number(params.get('t')) || 0, 0, DURATION - 0.01);
  let playing = !params.has('paused');
  let wall = 0;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

  const seek = (to) => {
    t = THREE.MathUtils.clamp(to, 0, DURATION - 0.01);
  };
  const toggle = () => {
    playing = !playing;
  };

  const pv = new THREE.Vector3();
  const project = (point) => {
    pv.copy(point).project(camera);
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
    anchors: landmarks.anchors,
    project,
    onSeek: seek,
    onToggle: toggle,
  });
  if (params.has('clean')) document.body.classList.add('clean');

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

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.fov = fovFor(camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setSize(innerWidth, innerHeight);
  });

  // --- Atmosphere per phase ------------------------------------------------
  const fogA = new THREE.Color(0.010, 0.030, 0.050);
  const fogB = new THREE.Color(0.046, 0.026, 0.016);
  const fogC = new THREE.Color(0.026, 0.022, 0.060);
  const tmp = new THREE.Color();

  function atmosphere(head) {
    const p1 = sstep(-380, -220, head);
    const p2 = sstep(330, 480, head);
    U.uFog.value.copy(fogA).lerp(fogB, p1).lerp(fogC, p2);
    U.uPhase.value.copy(PALETTE.inception).lerp(PALETTE.construction, p1).lerp(tmp.copy(PALETTE.operations), p2);
    U.uAurora.value = 0.12 + 0.88 * sstep(250, 620, head);
  }

  // --- Adaptive resolution: hold frame rate on slower GPUs ------------------
  // Lower the resolution only if that actually buys frames. Where the browser
  // caps the frame rate (low power mode, background panes) it would not, so
  // the trial is undone and adaptation switches off.
  const setDpr = (v) => {
    dpr = v;
    renderer.setPixelRatio(v);
    composer.setPixelRatio(v);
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

  let last = performance.now();
  function frame(now = performance.now()) {
    const dt = Math.min(Math.max((now - last) / 1000, 0), 0.1);
    last = now;
    wall += dt;
    if (playing) {
      t += dt;
      if (t >= DURATION) t -= DURATION;
    }

    pointer.x += (pointer.tx - pointer.x) * 0.04;
    pointer.y += (pointer.ty - pointer.y) * 0.04;

    const info = flight.apply(camera, t, wall, pointer);
    sky.position.copy(camera.position);
    U.uTime.value = wall;
    U.uHead.value = info.head;
    atmosphere(info.head);
    landmarks.update(wall, dt, info.head);

    grade.uniforms.uTime.value = wall;
    grade.uniforms.uFade.value = sstep(0, 1.6, t) * (1 - sstep(DURATION - 2.2, DURATION - 0.2, t));

    hud.update(t, playing, [
      String(Math.round(info.head + 1500)).padStart(4, '0'),
      `${String(Math.round(info.altitude)).padStart(3, '0')} m`,
      `${String(Math.round(info.speed)).padStart(2, '0')} m/s`,
    ]);
    sound.update(t, playing, info);
    composer.render(dt);
    if (playing) adapt(dt);
    requestAnimationFrame(frame);
  }

  // Dev handle: scrub from the console, check the path clears the ground.
  window.__atlas = {
    seek,
    play: () => (playing = true),
    pause: () => (playing = false),
    get time() {
      return t;
    },
    camera,
    renderer,
    sound,
    get dpr() {
      return dpr;
    },
    /** Milliseconds per fully finished frame, independent of the display's frame pacing. */
    bench(n = 40) {
      const gl = renderer.getContext();
      const px = new Uint8Array(4);
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        composer.render(0.016);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      }
      return +((performance.now() - t0) / n).toFixed(2);
    },
    clearance(step = 0.25) {
      let min = Infinity;
      const tight = [];
      for (let s = 0; s <= DURATION; s += step) {
        const p = flight.position(s);
        const c = p.y - Math.max(heightAt(p.x, p.z), 0);
        if (c < min) min = c;
        if (c < 8) tight.push([s, +c.toFixed(1)]);
      }
      return { min: +min.toFixed(1), tight };
    },
  };

  frame();
  requestAnimationFrame(() => loader.classList.add('done'));
}

// Let the loader paint before the terrain is generated.
requestAnimationFrame(() =>
  setTimeout(() => {
    try {
      boot();
    } catch (err) {
      console.error(err);
      loader.classList.add('error');
      loader.textContent = `This flight needs WebGL 2. ${err.message}`;
    }
  }, 30)
);
