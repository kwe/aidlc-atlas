// Every building is one instanced box. Windows, shopfronts and neon trim are
// drawn in the fragment shader from the position on the wall and a seed, so
// a few thousand buildings cost one draw call and no textures.

import * as THREE from 'three';
import { U, SHARED } from './shared.js';
import { ST, GRID_X, GRID_Z, SPREAD, DEPLOY, RING_R, UNIT_COLORS, laneW, laneX, clamp, lerp } from '../layout.js';
import { ORBITAL } from '../choreo.js';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const COOL = ['#3fdcff', '#dfe8ff', '#5cffc0', '#6fa8ff'];
const WARM = ['#ffb347', '#ff7a3d', '#ffe2a8', '#ff5a4a', '#3fdcff'];
const NIGHT = ['#9a7dff', '#ff4fd8', '#3fdcff', '#dfe8ff', '#ff6fa3'];

export const DEPLOY_TOWERS = [118, 152, 190, 140, 108].map((h, i) => ({ x: (i - 2) * DEPLOY, z: ST.towers, w: 21, d: 24, h, unit: i }));

/** Keeps a footprint off the route, the lot, the water and the plazas. Returns the trimmed rect or null. */
function fit(r) {
  let { xa, xb, za, zb } = r;
  // The river
  if (zb > ST.bridge0 - 6 && za < ST.bridge1 + 6) {
    if (za < ST.bridge0 - 6) zb = ST.bridge0 - 6;
    else if (zb > ST.bridge1 + 6) za = ST.bridge1 + 6;
    else return null;
  }
  const cx = (xa + xb) / 2;
  const cz = (za + zb) / 2;
  const nearest = (px, pz) => Math.hypot(Math.max(xa - px, 0, px - xb), Math.max(za - pz, 0, pz - zb));
  if (nearest(0, ST.lot) < 96) return null;
  if (nearest(0, ST.ring) < RING_R + 16) return null;
  if (zb > ST.deploy0 - 14 && za < ST.spire + 74 && xb > -100 && xa < 100) return null;
  // The expressway corridor, wider at the two plazas
  if (zb > ST.merge1 - 30 && za < ST.deploy0) {
    const plaza = Math.min(Math.abs(cz - ST.gate1), Math.abs(cz - ST.gate2)) < 110;
    const lim = plaza ? 38 : 22;
    if (xa > -lim && xb < lim) return null;
    if (xa < lim && xb > lim && xa > -lim) xa = lim;
    if (xb > -lim && xa < -lim && xb < lim) xb = -lim;
  }
  // Any Unit lane, wherever it wanders
  if (zb > ST.lot && za < ST.stop + 20) {
    for (let i = 0; i < 5; i++) {
      for (let k = 0; k <= 4; k++) {
        const z = lerp(za, zb, k / 4);
        if (z < ST.lot || z > ST.stop + 20) continue;
        const lx = laneX(i, z);
        if (lx + 7.5 > xa && lx - 7.5 < xb) return null;
      }
    }
    // The open apron where the routes fan out
    if (za < ST.fan1 + 14 && Math.abs(cx) < 2.5 * laneW(clamp(cz, ST.lot, ST.fan1)) + 16) return null;
  }
  // The slip road the crew rejoins by, and the orbital road overhead
  if (zb > 350 && za < 480 && xb > 12 && xa < 38) return null;
  if (zb > ORBITAL.z0 && za < ORBITAL.z1) {
    for (let k = 0; k <= 4; k++) {
      const ox = ORBITAL.x(clamp(lerp(za, zb, k / 4), ORBITAL.z0, ORBITAL.z1));
      if (ox + 13 > xa && ox - 13 < xb) return null;
    }
  }
  if (xb - xa < 9 || zb - za < 9) return null;
  return { xa, xb, za, zb };
}

function generate() {
  const rnd = mulberry(20251);
  const out = [];
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  // kind: 0 ordinary, 1 deployment tower, 2 spire, 3 warehouse
  const add = (x, z, w, d, y0, h, seed, tint, kind = 0, unit = 0, lit = 0.4) => out.push({ x, z, w, d, y0, h, seed, tint, kind, unit, lit });

  for (let kx = -14; kx < 14; kx++) {
    for (let kz = -19; kz < 22; kz++) {
      const bx0 = kx * GRID_X + 8;
      const bx1 = (kx + 1) * GRID_X - 8;
      const bz0 = kz * GRID_Z + 9;
      const bz1 = (kz + 1) * GRID_Z - 9;
      const cuts = [bz0];
      const n = 1 + Math.floor(rnd() * 3);
      for (let k = 1; k < n; k++) cuts.push(lerp(bz0, bz1, k / n + (rnd() - 0.5) * 0.16));
      cuts.push(bz1);
      for (let k = 0; k < cuts.length - 1; k++) {
        const r = fit({ xa: bx0, xb: bx1, za: cuts[k], zb: cuts[k + 1] });
        if (!r) continue;
        const x = (r.xa + r.xb) / 2;
        const z = (r.za + r.zb) / 2;
        const w = r.xb - r.xa;
        const d = r.zb - r.za;
        const seed = rnd() * 100;
        const far = clamp((Math.abs(x) - 330) / 300, 0, 1);
        let h;
        let tint;
        let kind = 0;
        let lit = 0.3;
        if (z < -1085) {
          h = 7 + rnd() * 9;
          kind = 3;
          tint = pick(COOL);
          lit = 0.06;
        } else if (z < ST.fan1 - 10) {
          h = 8 + rnd() * 14;
          kind = rnd() < 0.7 ? 3 : 0;
          tint = pick(COOL);
          lit = 0.12;
        } else if (z < ST.merge0) {
          h = 14 + rnd() * rnd() * 46;
          // Each Unit's street is washed in that Unit's colour
          const side = rnd() < 0.5 ? Math.floor(x / SPREAD) : Math.ceil(x / SPREAD);
          tint = Math.abs(x) < 2.7 * SPREAD ? UNIT_COLORS[clamp(side + 2, 0, 4)] : pick(COOL);
          lit = 0.34;
        } else if (z < ST.gate2 + 20) {
          h = 22 + rnd() * rnd() * 96;
          tint = pick(z < ST.gate1 ? COOL : WARM);
          lit = 0.36;
        } else {
          const dd = Math.hypot(x, z - ST.spire);
          h = 46 + rnd() * (60 + 190 * Math.exp(-((dd / 300) ** 2)));
          tint = pick(NIGHT);
          lit = 0.46;
        }
        h *= 1 - 0.45 * far;
        if (h > 62 && kind === 0) {
          const split = 0.6 + rnd() * 0.2;
          add(x, z, w, d, 0, h * split, seed, tint, 0, 0, lit);
          const s = 0.62 + rnd() * 0.2;
          add(x + (rnd() - 0.5) * w * 0.1, z + (rnd() - 0.5) * d * 0.1, w * s, d * s, h * split, h * (1 - split), seed + 0.37, tint, 0, 0, lit);
          if (h > 130) add(x, z, w * s * 0.5, d * s * 0.5, h, h * 0.16, seed + 0.61, tint, 0, 0, lit * 0.5);
        } else add(x, z, w, d, 0, h, seed, tint, kind, 0, lit);
      }
    }
  }

  // The five deployment towers and the spire they stand under
  for (const t of DEPLOY_TOWERS) {
    add(t.x, t.z, t.w, t.d, 0, t.h * 0.8, 40 + t.unit, UNIT_COLORS[t.unit], 1, t.unit, 0.75);
    add(t.x, t.z, t.w * 0.72, t.d * 0.72, t.h * 0.8, t.h * 0.2, 50 + t.unit, UNIT_COLORS[t.unit], 1, t.unit, 0.75);
  }
  const spire = [
    [40, 0, 150],
    [29, 150, 90],
    [18, 240, 62],
    [8, 302, 30],
    [1.6, 332, 58],
  ];
  for (const [s, y0, h] of spire) add(0, ST.spire, s, s, y0, h, 77.7, '#9a7dff', 2, 0, 0.7);
  return out;
}

/** Where the red aircraft warning lights go: the top of everything tall. */
function beaconsOf(list) {
  const out = [];
  for (const b of list) {
    const top = b.y0 + b.h;
    if (top < 112) continue;
    const capped = list.some((q) => q !== b && Math.abs(q.y0 - top) < 0.01 && Math.abs(q.x - b.x) < b.w / 2 && Math.abs(q.z - b.z) < b.d / 2);
    if (!capped) out.push([b.x, top + 1.2, b.z, b.seed]);
  }
  return out;
}

export function createBuildings() {
  const list = generate();
  const n = list.length;
  const beacons = beaconsOf(list);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const size = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  const tint = new Float32Array(n * 3);
  const info = new Float32Array(n * 3);
  const mesh = new THREE.InstancedMesh(geo, null, n);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  list.forEach((b, i) => {
    m.makeScale(b.w, b.h, b.d).setPosition(b.x, b.y0 + b.h / 2, b.z);
    mesh.setMatrixAt(i, m);
    size.set([b.w, b.h, b.d], i * 3);
    seed[i] = b.seed;
    c.set(b.tint);
    tint.set([c.r, c.g, c.b], i * 3);
    info.set([b.kind, b.unit, b.lit], i * 3);
  });
  geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 3));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
  geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 3));

  mesh.material = new THREE.ShaderMaterial({
    uniforms: { ...U },
    vertexShader: /* glsl */ `
      attribute vec3 aSize;
      attribute float aSeed;
      attribute vec3 aTint;
      attribute vec3 aInfo;
      varying vec3 vWorld;
      varying vec3 vN;
      varying vec2 vFace;
      varying vec2 vFaceSize;
      varying float vSeed;
      varying vec3 vTint;
      varying vec3 vInfo;
      varying float vBase;
      void main() {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vN = normal;
        vec3 lp = position * aSize;
        float y = lp.y + aSize.y * 0.5;
        if (abs(normal.x) > 0.5) { vFace = vec2(lp.z + aSize.z * 0.5, y); vFaceSize = aSize.zy; }
        else if (abs(normal.z) > 0.5) { vFace = vec2(lp.x + aSize.x * 0.5, y); vFaceSize = aSize.xy; }
        else { vFace = lp.xz; vFaceSize = aSize.xz; }
        vSeed = aSeed;
        vTint = aTint;
        vInfo = aInfo;
        vBase = wp.y - y;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${SHARED}
      uniform float uDeploy[5];
      uniform float uLive;
      varying vec3 vWorld;
      varying vec3 vN;
      varying vec2 vFace;
      varying vec2 vFaceSize;
      varying float vSeed;
      varying vec3 vTint;
      varying vec3 vInfo;
      varying float vBase;

      void main() {
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vWorld);
        float kind = vInfo.x;
        float s1 = hash11(vSeed * 13.7), s2 = hash11(vSeed * 5.3 + 2.0), s3 = hash11(vSeed * 9.1 + 4.0), s4 = hash11(vSeed * 3.3 + 7.0);
        vec3 wall = mix(vec3(0.03, 0.033, 0.042), vec3(0.075, 0.066, 0.058), s3);
        vec3 L = uGlow * (1.6 + 1.2 * max(N.y, 0.0)) + lamps(vWorld, N) * 0.6;
        vec3 col;

        if (N.y > 0.5) {
          // Roof: a parapet
          vec2 e = vFaceSize * 0.5 - abs(vFace);
          float parapet = 1.0 - smoothstep(0.5, 0.7, min(e.x, e.y));
          // Plant on the roof: a few housings, lighter than the felt
          vec2 pid = floor(vFace / 3.6);
          vec2 pf = fract(vFace / 3.6);
          float plant = step(0.78, hash21(pid + vSeed * 3.0)) * step(0.15, pf.x) * step(pf.x, 0.85) * step(0.15, pf.y) * step(pf.y, 0.85) * step(2.5, min(e.x, e.y));
          col = wall * L * (0.24 + 0.3 * parapet + 0.5 * plant);
        } else {
          float h = vFace.y;
          float H = vFaceSize.y;
          float W = vFaceSize.x;
          float ground = step(vBase, 0.5);
          float shopH = 4.6 * ground * step(kind, 2.5);
          // Light bounced up off the street
          L += (mix(vec3(0.9, 0.8, 0.7), vTint, 0.6) * 0.55 * exp(-(h + vBase) / 7.0)) * step(kind, 2.5);
          col = wall * L;
          vec3 glassSky = atmosphere(reflect(-V, N)) * (0.25 + 0.75 * pow(1.0 - max(dot(N, V), 0.0), 3.0));
          vec3 em = vec3(0.0);

          float awake = 1.0;
          float accent = 0.0;
          if (kind > 0.5 && kind < 1.5) {
            // A deployment tower sleeps until its Unit arrives, then lights from the ground up
            float dp = uDeploy[int(vInfo.y + 0.5)];
            // 190 is the tallest deployment tower: the light climbs each one from the street
            awake = smoothstep(0.0, 0.04, dp * 1.08 - (h + vBase) / 190.0);
            accent = awake;
          }
          if (kind > 1.5 && kind < 2.5) { awake = 0.35 + 0.65 * uLive; accent = uLive; }

          if (h < shopH) {
            float bayW = mix(5.2, 8.5, s1);
            float bid = floor(vFace.x / bayW);
            float bf = fract(vFace.x / bayW);
            float open = step(0.32, hash11(bid * 9.1 + vSeed * 3.0));
            float glass = step(0.05, bf) * step(bf, 0.95) * step(0.45, h) * step(h, 3.35);
            vec3 shop = mix(vec3(1.0, 0.84, 0.62), vTint, 0.5 * hash11(bid * 2.3 + vSeed));
            float shelves = 0.75 + 0.25 * step(0.5, fract(h * 1.3)) * step(0.4, fract(bf * 5.0));
            em += shop * open * glass * shelves * 0.8;
            // Signboard above the window
            float sign = step(3.55, h) * step(h, 4.3) * step(0.1, bf) * step(bf, 0.9) * step(0.45, hash11(bid * 4.7 + vSeed * 1.3));
            em += vTint * sign * open * (1.3 + 0.8 * step(0.5, fract(bf * 9.0 + bid)));
            col = mix(col, glassSky * 0.6, glass * (1.0 - open));
          } else if (kind > 2.5) {
            // Warehouse: blank walls, a lamp over each loading door, a strip of high windows
            float bayW = mix(6.0, 9.0, s1);
            float bid = floor(vFace.x / bayW);
            float dx = (fract(vFace.x / bayW) - 0.5) * bayW;
            float lampOn = step(0.42, hash11(bid * 7.3 + vSeed * 5.0));
            float lampH = min(H - 0.8, 5.4);
            float below = max(lampH - h, 0.0);
            float wash = exp(-sq(dx / (0.45 + below * 0.5))) * exp(-below * 0.3) * step(h, lampH);
            vec3 lc = mix(vec3(1.0, 0.6, 0.26), vec3(0.6, 0.86, 1.0), step(0.55, s2));
            float door = step(abs(dx), bayW * 0.3) * step(h, 3.9) * step(0.45, hash11(bid * 3.9 + vSeed));
            col *= 1.0 - 0.5 * door * (0.55 + 0.45 * step(0.5, fract(h * 2.4)));
            col += wall * lc * wash * lampOn * 11.0;
            em += lc * lampOn * step(abs(dx), 0.26) * step(abs(h - lampH), 0.1) * 4.0;
            float pane = step(0.1, fract(vFace.x / 2.2)) * step(H - 2.5, h) * step(h, H - 1.2) * step(7.0, H);
            float paneOn = step(0.6, hash11(floor(vFace.x / 8.8) * 5.1 + vSeed * 9.0));
            em += vec3(0.5, 0.74, 1.0) * pane * paneOn * 0.42;
            col = mix(col, glassSky * 0.7, pane * (1.0 - paneOn));
          } else {
            // Three families of facade: punched windows, ribbon glazing, curtain wall
            float fam = floor(s4 * 2.999);
            vec2 cell = vec2(mix(1.8, 2.5, s1), mix(3.0, 3.5, s2));
            vec2 lo = vec2(0.2, 0.24);
            vec2 hi = vec2(0.8, 0.8);
            if (fam > 0.5) { cell = vec2(mix(1.5, 2.1, s1), mix(3.2, 3.8, s2)); lo = vec2(0.03, 0.3); hi = vec2(0.97, 0.82); }
            if (fam > 1.5 || kind > 0.5) { cell = vec2(mix(1.3, 1.7, s1), mix(3.4, 4.0, s2)); lo = vec2(0.05, 0.05); hi = vec2(0.95, 0.93); }
            // Whole windows only: the grid is stretched to fit the face
            vec2 span = vec2(W, max(H - shopH, 1.0));
            cell = span / max(floor(span / cell), 1.0);
            vec2 uv = vec2(vFace.x, h - shopH) / cell;
            vec2 id = floor(uv);
            vec2 fr = fract(uv);
            vec2 aa = fwidth(uv) * 1.2;
            float win = smoothstep(lo.x - aa.x, lo.x + aa.x, fr.x) * (1.0 - smoothstep(hi.x - aa.x, hi.x + aa.x, fr.x))
                      * smoothstep(lo.y - aa.y, lo.y + aa.y, fr.y) * (1.0 - smoothstep(hi.y - aa.y, hi.y + aa.y, fr.y));
            // A room runs several windows wide, and some parts of a building work later than others
            float wide = 1.0 + floor(hash11(id.y * 5.7 + vSeed * 3.0) * 4.0);
            vec2 room = vec2(floor((id.x + floor(hash11(id.y * 2.9 + vSeed) * 4.0)) / wide), id.y);
            float r = hash21(room + vSeed * 71.0);
            float busy = 0.25 + 1.5 * vnoise(vec2(id.x * 0.13 + vSeed * 3.0, id.y * 0.19 + vSeed));
            float prob = clamp(vInfo.z * busy, 0.0, 0.95);
            float on = step(1.0 - prob, r) * awake;
            float pickLight = hash21(room * 1.7 + vSeed);
            vec3 wc = pickLight < 0.5 ? vec3(1.0, 0.72, 0.42) : pickLight < 0.88 ? vec3(0.72, 0.86, 1.0) : mix(vec3(1.0, 0.9, 0.8), vTint, 0.75);
            if (kind > 0.5) wc = mix(wc, vTint, 0.35);
            float level = 0.3 + 0.9 * hash21(room * 3.3 + 1.0);
            // Blinds drawn part of the way, and a ceiling brighter than the floor
            float blind = step(fr.y, mix(lo.y, hi.y, 0.4 + 0.6 * hash21(id * 2.1 + vSeed * 3.0)));
            float inside = (0.55 + 0.55 * smoothstep(lo.y, hi.y, fr.y)) * mix(0.42, 1.0, blind);
            vec3 lit = wc * on * level * inside;
            // Far away a window is smaller than a pixel: use the average of the facade instead
            float blur = smoothstep(0.3, 0.9, max(aa.x, aa.y));
            float cover = (hi.x - lo.x) * (hi.y - lo.y);
            vec3 avg = vec3(0.9, 0.77, 0.62) * vInfo.z * 0.52 * awake * cover;
            em += mix(lit * win, avg, blur);
            col = mix(col, glassSky, win * (1.0 - on) * (1.0 - blur) * mix(0.55, 1.0, step(0.5, fam)));
            // A lit crown on some of the tall ones
            em += vTint * 0.3 * smoothstep(H - 9.0, H, h) * step(0.62, s3) * step(70.0, H + vBase) * step(kind, 0.5) * (1.0 - win);
          }

          // Neon trim: a line along the roof, sometimes down a corner
          float top = step(H - 0.55, h) * step(0.7, s2) * step(kind, 0.5);
          float corner = (step(vFace.x, 0.4) + step(W - 0.4, vFace.x)) * step(0.84, s3) * step(shopH, h) * step(kind, 0.5);
          em += vTint * (top + corner) * 2.4;
          // Towers that matter wear their colour on their edges
          float edge = (step(vFace.x, 0.5) + step(W - 0.5, vFace.x) + step(H - 0.8, h)) * step(0.5, kind) * step(kind, 2.5);
          em += vTint * min(edge, 1.0) * (0.14 + accent * 3.6);
          col += em;
        }

        gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
      }
    `,
  });
  mesh.frustumCulled = false;
  return { mesh, beacons };
}
