import * as THREE from 'three';
import { makeNoise2D } from './noise.js';
import { cx, sstep, lerp, BEACON, SPIRE, STATION, U, GLSL_COMMON } from './common.js';

const nA = makeNoise2D(11);
const nB = makeNoise2D(47);

function fbm(x, z, oct) {
  let a = 0.5;
  let f = 1;
  let s = 0;
  let n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * nA(x * f, z * f);
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return s / n; // -1..1
}

function ridged(x, z, oct) {
  let a = 0.5;
  let f = 1;
  let s = 0;
  let n = 0;
  let prev = 1;
  for (let i = 0; i < oct; i++) {
    let v = 1 - Math.abs(nA(x * f + i * 17.1, z * f - i * 9.3));
    v *= v;
    s += a * v * prev;
    prev = 0.4 + 0.6 * v;
    n += a;
    a *= 0.5;
    f *= 2.1;
  }
  return s / n; // 0..1
}

/**
 * The landscape as a function. The methodology shapes it:
 *   - a crater lake where the Intent stands,
 *   - a broad valley that widens into a plateau where Units are laid out,
 *   - a terraced canyon for Construction,
 *   - an open bay for Operations.
 */
export function heightAt(x, z) {
  const u = -z;
  const c = cx(u);
  const d = Math.abs(x - c);
  const r = Math.hypot(x - BEACON.x, z - BEACON.z);

  const open = sstep(380, 620, u);
  const canyon = sstep(-340, -250, u) * (1 - sstep(360, 440, u));
  const plateau = sstep(-520, -450, u) * (1 - sstep(-340, -290, u));

  const w = 62 + 95 * plateau + 30 * canyon + 520 * open;
  let fall = lerp(200, 115, canyon);
  fall = lerp(fall, 240, open);

  const exists = sstep(-830, -760, u);
  const corridor = lerp(1, sstep(w, w + fall, d), exists);
  const basin = sstep(125, 290, r);
  let mask = Math.min(corridor, basin);
  mask = Math.max(mask, sstep(1120, 1380, u));

  // Mountains
  const amp = 190 + 110 * canyon + 20 * open;
  const wx = x + 60 * nB(x * 0.0016, z * 0.0016);
  const wz = z + 60 * nB(x * 0.0016 + 31.7, z * 0.0016 - 12.2);
  const rg = ridged(wx / 520, wz / 520, 5);
  const soft = fbm(x / 300, z / 300, 4) * 0.5 + 0.5;
  const m = lerp(soft * 0.6 + rg * 0.4, rg, 0.35 + 0.65 * canyon);
  let mountain = amp * (0.16 + 0.84 * m);
  const stepH = 20;
  const tt = mountain / stepH;
  const ft = Math.floor(tt);
  const terr = (ft + sstep(0.3, 0.7, tt - ft)) * stepH;
  mountain = lerp(mountain, terr, 0.15 + 0.6 * canyon);

  // Valley floor, with the river channel cut into it
  const fl = lerp(5, -6, sstep(390, 480, u));
  const detail = 2.2 * fbm(x / 60, z / 60, 3);
  const cw = 9 + 37 * canyon;
  const ch = Math.exp(-Math.pow(d / cw, 2 + 2 * canyon)) * exists;
  let floorY = lerp(fl + detail * (1 - ch), Math.min(fl, -5), ch);

  // Crater lake and the island the beacon stands on
  const inner = 1 - sstep(105, 150, r);
  floorY = lerp(floorY, -5, inner);
  floorY += 8 * (1 - sstep(5, 17, r));

  let h = lerp(floorY, fl + 8 + mountain, mask);

  // A few far islands in the bay, kept clear of the Operations estate
  const rs = Math.hypot(x - SPIRE.x, z - SPIRE.z);
  const isl = Math.max(0, fbm(x / 170 + 9.1, z / 170 - 4.2, 3) - 0.3);
  h += isl * 150 * open * (1 - mask) * sstep(380, 560, rs) * sstep(STATION.gate2 + 160, STATION.gate2 + 320, u);

  return h;
}

const HALF_W = 1000;
const U0 = -1500;
const U1 = 1500;

export function createTerrain() {
  const NX = 360;
  const NZ = 760;
  const count = (NX + 1) * (NZ + 1);
  const pos = new Float32Array(count * 3);

  let k = 0;
  for (let j = 0; j <= NZ; j++) {
    const u = U0 + ((U1 - U0) * j) / NZ;
    const z = -u;
    const c = cx(u);
    for (let i = 0; i <= NX; i++) {
      // Denser columns near the valley centre, where the camera flies low.
      const s = (i / NX) * 2 - 1;
      const x = c + HALF_W * (0.22 * s + 0.78 * Math.sign(s) * Math.pow(Math.abs(s), 1.9));
      pos[k++] = x;
      pos[k++] = heightAt(x, z);
      pos[k++] = z;
    }
  }

  const idx = new Uint32Array(NX * NZ * 6);
  k = 0;
  for (let j = 0; j < NZ; j++) {
    for (let i = 0; i < NX; i++) {
      const a = j * (NX + 1) + i;
      const b = a + 1;
      const c2 = a + NX + 1;
      const d2 = c2 + 1;
      idx[k++] = a;
      idx[k++] = b;
      idx[k++] = c2;
      idx[k++] = b;
      idx[k++] = d2;
      idx[k++] = c2;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      varying vec3 vN;
      void main() {
        vW = position;
        vN = normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      varying vec3 vW;
      varying vec3 vN;

      void main() {
        float u = -vW.z;
        float h = vW.y;
        vec3 pc = phaseColor(u);
        vec3 N = normalize(vN);
        float dist = length(cameraPosition - vW);

        // Faint moonlit relief so the land reads as land, not just lines.
        vec3 L = normalize(vec3(-0.45, 0.5, -0.72));
        float dif = max(dot(N, L), 0.0);
        vec3 col = vec3(0.0055, 0.008, 0.015)
                 + dif * vec3(0.034, 0.050, 0.082)
                 + pc * 0.014 * smoothstep(0.0, 220.0, h);

        // Contour lines: the survey of the terrain.
        float f = (h - 0.6) / 7.0;
        float fw = fwidth(f);
        float dMin = abs(fract(f - 0.5) - 0.5) / max(fw, 1e-5);
        float minor = (1.0 - smoothstep(0.5, 1.5, dMin)) * (1.0 - smoothstep(0.22, 0.65, fw));
        float F = f / 5.0;
        float fW = fwidth(F);
        float dMaj = abs(fract(F - 0.5) - 0.5) / max(fW, 1e-5);
        float major = (1.0 - smoothstep(0.9, 2.2, dMaj)) * (1.0 - smoothstep(0.3, 0.8, fW));

        // Territory behind the camera is charted and bright; ahead is dimmer,
        // with a scan front sweeping forward.
        float lit = 0.36 + 0.64 * (1.0 - smoothstep(uHead + 80.0, uHead + 430.0, u));
        float scan = exp(-abs(u - (uHead + 300.0)) / 24.0);
        float rb = length(vW.xz - uBeacon.xz);
        float ring = pow(max(sin(rb * 0.045 - uTime * 1.1), 0.0), 30.0) * exp(-rb / 420.0);

        float lines = (minor * 0.085 + major * 0.36) * lit
                    + (minor * 0.3 + major) * (scan * 0.5 + ring * 0.45);
        col += pc * lines;

        // Warm spill from the river of light onto its banks.
        float d = abs(vW.x - cxf(u));
        float river = smoothstep(-790.0, -720.0, u) * (1.0 - smoothstep(420.0, 520.0, u));
        col += pc * 0.045 * exp(-d / 38.0) * river;
        col += uCA * 0.03 * exp(-rb / 90.0);

        // Survey grid
        vec2 gq = vW.xz / 50.0;
        vec2 gf = abs(fract(gq - 0.5) - 0.5) / fwidth(gq);
        float grid = 1.0 - smoothstep(0.0, 1.4, min(gf.x, gf.y));
        col += pc * grid * 0.03 * lit * (1.0 - smoothstep(250.0, 800.0, dist));

        col = mix(col, uFog, fogAmt(dist, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}
