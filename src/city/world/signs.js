// Everything in the city that is written in light: the gantries, the two
// checkpoint boards, the billboards and the neon. All the words are drawn once
// into one canvas, and every sign is a quad that points at its word.

import * as THREE from 'three';
import { U } from './shared.js';
import { ST, SPREAD, UNIT_COLORS, COLORS, hash } from '../layout.js';
import { DEPLOY_TOWERS } from './buildings.js';

/** Indices into uSign: a sign with state s and polarity +1 shows as uSign[s] rises, -1 as it falls. gantry and tower are the first of four and five slots, twelve in all. */
export const SIGN = { gate1: 0, gate2: 1, gantry: 2, tower: 6, always: 11 };
const FONT = '"Barlow Condensed", "Arial Narrow", "Helvetica Neue", sans-serif';
const LAYERS = ['DOMAIN DESIGN', 'LOGICAL DESIGN', 'CODE', 'TESTS'];
const STREET_WORDS = ['INTENT', 'UNITS', 'STORIES', 'BOLT', 'OPEN 24H', 'NOODLES', 'GARAGE', 'HOTEL', 'DOMAIN', 'LOGIC', 'TESTS', 'MOB', 'RISKS', 'BAR', 'PARTS', 'ARCADE'];

export async function createSigns() {
  // The signs want the display face, but the city does not wait long for it
  const faces = Promise.all([document.fonts.load(`700 96px ${FONT}`), document.fonts.load(`italic 700 96px ${FONT}`)]);
  await Promise.race([faces.catch(() => {}), new Promise((done) => setTimeout(done, 2500))]);
  const SIZE = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  // A fallback face is wider than the display face. Lettering shrinks by the
  // same ratio, so every word still fits the atlas. The probe string is 985 px
  // wide in Barlow Condensed.
  ctx.font = `700 96px ${FONT}`;
  const fit = Math.min(1, 1000 / ctx.measureText('CHECKPOINT APPROVED 0123').width);
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  let px = 4;
  let py = 4;
  let rowH = 0;
  const cache = new Map();
  /** Draws a word into the atlas once and returns where it is. */
  const word = (text, nominal = 96, italic = false) => {
    const key = `${text}|${nominal}|${italic}`;
    if (cache.has(key)) return cache.get(key);
    const size = Math.round(nominal * fit);
    ctx.font = `${italic ? 'italic ' : ''}700 ${size}px ${FONT}`;
    ctx.letterSpacing = `${Math.round(size * 0.04)}px`;
    const w = Math.ceil(ctx.measureText(text).width) + 8;
    const h = Math.ceil(size * 1.06);
    if (px + w > SIZE - 4) {
      px = 4;
      py += rowH + 6;
      rowH = 0;
    }
    ctx.fillText(text, px + 4, py + size * 0.86);
    const r = { u0: px / SIZE, u1: (px + w) / SIZE, v0: 1 - py / SIZE, v1: 1 - (py + h) / SIZE, aspect: w / h };
    px += w + 6;
    rowH = Math.max(rowH, h);
    cache.set(key, r);
    return r;
  };

  const pos = [];
  const uv = [];
  const col = [];
  const state = [];
  const idx = [];
  const backs = [];
  const m = new THREE.Matrix4();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  /**
   * A line of glowing text centred at (x, y, z), `h` metres tall, facing ry (0 looks down +Z).
   * roll turns it in its own plane, for signs that read downwards.
   */
  const text = (str, x, y, z, h, color, { ry = Math.PI, roll = 0, s = SIGN.always, pol = 1, flicker = 0, italic = false, bright = 3 } = {}) => {
    const r = word(str, 112, italic);
    const hw = (h * r.aspect) / 2;
    const hh = h / 2;
    m.makeRotationFromEuler(e.set(0, ry, roll, 'YXZ')).setPosition(x, y, z);
    const base = pos.length / 3;
    for (const [cx, cy, cu, cv] of [
      [-hw, -hh, r.u0, r.v1],
      [hw, -hh, r.u1, r.v1],
      [-hw, hh, r.u0, r.v0],
      [hw, hh, r.u1, r.v0],
    ]) {
      v.set(cx, cy, 0).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      uv.push(cu, cv);
      col.push(color.r * bright, color.g * bright, color.b * bright);
      state.push(s, pol, flicker);
    }
    idx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
    return hw * 2;
  };
  /** A dark board behind some text, facing -Z, optionally on a pair of posts. */
  const board = (x, y, z, w, h, posts = true) => {
    backs.push([x, y, z + 0.12, w, h]);
    if (posts) for (const sx of [-0.32, 0.32]) backs.push([x + sx * w, (y - h / 2) / 2, z + 0.2, 0.5, y - h / 2]);
  };
  const C = (hex) => new THREE.Color(hex);
  const amber = C('#ffa53a');
  const mint = C(COLORS.mint);
  const red = C('#ff2a1c');
  const go = C('#38ff8e');

  // The four layers every Bolt passes through, in order
  ST.gantry.forEach((z, k) => {
    const zz = z - 0.46;
    const label = `0${k + 1}  ${LAYERS[k]}`;
    text(label, 0, 7.05, zz, 1.3, amber, { s: SIGN.gantry + k, pol: -1, bright: 2.2 });
    text(label, 0, 7.05, zz, 1.3, mint, { s: SIGN.gantry + k, pol: 1, bright: 3.6 });
    text('AWAITING VALIDATION', 0, 5.78, zz, 0.5, amber, { s: SIGN.gantry + k, pol: -1, bright: 1.6 });
    text('VALIDATED', 0, 5.78, zz, 0.56, mint, { s: SIGN.gantry + k, pol: 1, bright: 3.2 });
  });

  // The two checkpoints
  const gates = [
    [ST.gate1 - 4.45, 8.4, SIGN.gate1, 'HUMAN APPROVAL REQUIRED', 'INCEPTION SIGNED OFF'],
    [ST.gate2 - 0.55, 7.0, SIGN.gate2, 'READY TO OPERATE?', 'CLEARED FOR OPERATIONS'],
  ];
  for (const [z, y, s, ask, ok] of gates) {
    text('CHECKPOINT', 0, y + 0.62, z, 1.15, red, { s, pol: -1, bright: 3.4 });
    text(ask, 0, y - 0.72, z, 0.66, red, { s, pol: -1, bright: 2.6 });
    text('APPROVED', 0, y + 0.62, z, 1.25, go, { s, pol: 1, bright: 3.6 });
    text(ok, 0, y - 0.72, z, 0.66, go, { s, pol: 1, bright: 2.8 });
  }
  // Both checkpoints say the same thing to anyone looking back at them
  const exitSide = [
    [ST.gate1 + 5.5, 4.78, 0.56, SIGN.gate1, 'HUMAN APPROVAL REQUIRED', 'INCEPTION SIGNED OFF'],
    [ST.gate2 - 0.05, 7.0, 1, SIGN.gate2, 'READY TO OPERATE?', 'CLEARED FOR OPERATIONS'],
  ];
  for (const [z, y, k, s, ask, ok] of exitSide) {
    text('CHECKPOINT', 0, y + 0.62 * k, z, 1.15 * k, red, { s, pol: -1, bright: 3.4, ry: 0 });
    text(ask, 0, y - 0.72 * k, z, 0.66 * k, red, { s, pol: -1, bright: 2.6, ry: 0 });
    text('APPROVED', 0, y + 0.62 * k, z, 1.25 * k, go, { s, pol: 1, bright: 3.6, ry: 0 });
    text(ok, 0, y - 0.72 * k, z, 0.66 * k, go, { s, pol: 1, bright: 2.8, ry: 0 });
  }

  // Billboards along the expressway: the method, as the city would advertise it
  const boards = [
    [-25, -215, C('#ff9438'), 'BOLTS', 'HOURS. NOT WEEKS.'],
    [25, -20, C('#3fdcff'), 'AI PLANS', 'PEOPLE DECIDE'],
    [-25, 265, C('#ffe2a8'), 'DESIGN FIRST', 'THEN CODE. THEN TESTS.'],
    [-25, 540, C('#ff4fd8'), 'ONE CREW', 'EVERY LANE IN STEP'],
    [25, 730, C('#9a7dff'), 'NEXT EXIT', 'OPERATIONS'],
  ];
  for (const [x, z, color, big, small] of boards) {
    board(x, 15, z, 19, 7.4);
    text(big, x, 16.2, z, 3.1, color, { italic: true, bright: 2.4 });
    text(small, x, 13.2, z, 1.25, C('#eef4ff'), { bright: 1.3 });
  }

  // Neon down the five streets, each in its Unit's colour
  for (let i = 0; i < 5; i++) {
    const color = C(UNIT_COLORS[i]);
    for (let k = 0; k < 9; k++) {
      const n = i * 9 + k;
      const side = k % 2 ? 1 : -1;
      const z = -790 + k * 26 + hash(n) * 12;
      const x = (i - 2) * SPREAD + side * (6.4 + hash(n + 50) * 0.8);
      const w = STREET_WORDS[Math.floor(hash(n + 9) * STREET_WORDS.length)];
      const down = hash(n + 31) > 0.45;
      const tint = hash(n + 77) > 0.75 ? C('#f2f6ff') : color;
      text(w, x, 6.5 + hash(n + 3) * 5, z, down ? 1.25 : 1.0, tint, { roll: down ? -Math.PI / 2 : 0, flicker: hash(n + 13) > 0.8 ? 1 : 0, bright: 3 });
    }
  }

  // Each tower wears its Unit's name once it is live
  for (const t of DEPLOY_TOWERS) {
    text(`UNIT 0${t.unit + 1}`, t.x, t.h * 0.8 - 7, t.z - t.d / 2 - 0.2, 4.4, C(UNIT_COLORS[t.unit]), { s: SIGN.tower + t.unit, bright: 4, italic: true });
    text('LIVE', t.x, t.h * 0.8 - 12.4, t.z - t.d / 2 - 0.2, 2.2, C('#f2f6ff'), { s: SIGN.tower + t.unit, bright: 3 });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aState', new THREE.Float32BufferAttribute(state, 3));
  geo.setIndex(idx);
  const uSign = { value: new Array(12).fill(0) };
  uSign.value[SIGN.always] = 1;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uAtlas: { value: tex }, uSign },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uSign[12];
      uniform float uTime;
      uniform float uFogDensity;
      attribute vec3 aColor;
      attribute vec3 aState;
      varying vec2 vUv;
      varying vec3 vColor;
      void main() {
        vUv = uv;
        float on = uSign[int(aState.x + 0.5)];
        on = aState.y > 0.0 ? on : 1.0 - on;
        // A few tubes are on their way out
        float buzz = step(0.5, aState.z) * step(0.93, fract(sin(floor(uTime * 14.0) * 12.99 + position.x) * 43758.5));
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float d = distance(wp.xyz, cameraPosition);
        vColor = aColor * on * (1.0 - 0.7 * buzz) * exp(-d * uFogDensity * 0.8);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      varying vec2 vUv;
      varying vec3 vColor;
      void main() {
        float a = texture2D(uAtlas, vUv).a;
        gl_FragColor = vec4(vColor * a, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;

  const group = new THREE.Group();
  const backGeo = [];
  for (const [x, y, z, w, h] of backs) backGeo.push(new THREE.PlaneGeometry(w, h).translate(x, y, z));
  if (backGeo.length) {
    const merged = new THREE.BufferGeometry();
    const p = [];
    const ix = [];
    backGeo.forEach((g) => {
      const base = p.length / 3;
      p.push(...g.attributes.position.array);
      ix.push(...Array.from(g.index.array, (n) => n + base));
    });
    merged.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    merged.setIndex(ix);
    const back = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ color: 0x030305, side: THREE.DoubleSide }));
    back.frustumCulled = false;
    group.add(back);
  }
  group.add(mesh);
  return { group, state: uSign.value };
}
