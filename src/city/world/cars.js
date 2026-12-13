// The cast. One coupe, lofted from a handful of curves, drawn once per car
// with different paint. Lamps, glows, light cones and tail-light trails ride
// along with each car; where a car is at any moment is decided in choreo.js.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, MAX_CARS } from './shared.js';
import { coneGeometry, coneMaterial } from './fx.js';
import { sstep, lerp, clamp } from '../layout.js';

// metres; axle and track are measured from the centre
const CAR = { L: 4.55, W: 1.92, wheelR: 0.335, axle: 1.36, track: 0.79, arch: 0.425 };

// ---- The body ---------------------------------------------------------------
const keys = (pts) => (s) => {
  if (s <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (s <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], sstep(pts[i - 1][0], pts[i][0], s));
  }
  return pts[pts.length - 1][1];
};
const belt = keys([
  [0, 0.8],
  [0.1, 0.86],
  [0.3, 0.82],
  [0.62, 0.79],
  [0.84, 0.68],
  [1, 0.57],
]);
const cabin = (s) => 0.43 * sstep(0.13, 0.4, s) * (1 - sstep(0.46, 0.675, s));
const SUPER = 3.4; // superellipse exponent of the cross-section: 2 is an ellipse, higher is boxier

/** A point on the body: s runs tail to nose, th is the angle round the cross-section. */
function surface(s, th, out = new THREE.Vector3()) {
  const end = clamp(Math.min(s, 1 - s), 0, 1);
  const round = Math.pow(clamp(end / 0.075, 0, 1), 0.42);
  const hw = (CAR.W / 2) * (0.9 + 0.1 * Math.sin(Math.PI * clamp(s * 1.06, 0, 1))) * round;
  const y0 = 0.17 + 0.07 * sstep(0.88, 1, s) + 0.05 * sstep(0.1, 0, s);
  const top = belt(s);
  const mid = (y0 + top) / 2;
  const hh = ((top - y0) / 2) * (0.25 + 0.75 * Math.pow(clamp(end / 0.05, 0, 1), 0.5));
  const c = Math.cos(th);
  const sn = Math.sin(th);
  const px = Math.sign(c) * Math.pow(Math.abs(c), 2 / SUPER);
  const py = Math.sign(sn) * Math.pow(Math.abs(sn), 2 / SUPER);
  let y = mid + py * hh;
  const u = Math.abs(px);
  if (sn > 0) y += cabin(s) * (1 - sstep(0.4, 0.87, u)) * Math.pow(sn, 0.35);
  // The sills tuck under, and the wheel arches are pressed into the flanks
  let x = px * hw * (sn < 0 ? 1 - 0.1 * sn * sn : 1);
  const z = (s - 0.5) * CAR.L;
  if (u > 0.55) x *= lerp(0.56, 1, sstep(CAR.arch - 0.03, CAR.arch, archDistance(z, y)));
  return out.set(x, y, z);
}
const archDistance = (z, y) => Math.hypot(Math.abs(z) - CAR.axle, y - CAR.wheelR);

function buildBody() {
  const NS = 156;
  const NA = 96;
  const pos = new Float32Array((NS + 1) * NA * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i <= NS; i++) {
    for (let j = 0; j < NA; j++) {
      surface(i / NS, (j / NA) * Math.PI * 2 - Math.PI / 2, v);
      pos.set([v.x, v.y, v.z], (i * NA + j) * 3);
    }
  }
  const paint = [];
  const dark = [];
  for (let i = 0; i < NS; i++) {
    const s = (i + 0.5) / NS;
    for (let j = 0; j < NA; j++) {
      const th = ((j + 0.5) / NA) * Math.PI * 2 - Math.PI / 2;
      const u = Math.pow(Math.abs(Math.cos(th)), 2 / SUPER);
      const up = Math.sin(th) > 0;
      const side = up && u > 0.5 && u < 0.845 && s > 0.2 && s < 0.615;
      const screen = up && u < 0.43 && s > 0.49 && s < 0.655;
      const rear = up && u < 0.43 && s > 0.17 && s < 0.34;
      const sill = Math.sin(th) < -0.62;
      const mid = surface(s, th, v);
      const arch = u > 0.55 && archDistance(mid.z, mid.y) < CAR.arch - 0.012;
      const a = i * NA + j;
      const b = i * NA + ((j + 1) % NA);
      const c = (i + 1) * NA + j;
      const d = (i + 1) * NA + ((j + 1) % NA);
      (side || screen || rear || sill || arch ? dark : paint).push(a, b, c, b, d, c);
    }
  }
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  base.setIndex([...paint, ...dark]);
  base.computeVertexNormals();
  const part = (index) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', base.attributes.position);
    g.setAttribute('normal', base.attributes.normal);
    g.setIndex(index);
    return g;
  };
  return { paint: part(paint), dark: part(dark) };
}

/** A patch of the body's own surface, lifted a centimetre: lamps that follow the bodywork. */
function patch(s0, s1, t0, t1, ns = 6, na = 10, lift = 0.012) {
  const pos = [];
  const idx = [];
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  const r = new THREE.Vector3();
  for (let i = 0; i <= ns; i++) {
    for (let j = 0; j <= na; j++) {
      const s = lerp(s0, s1, i / ns);
      const th = lerp(t0, t1, j / na);
      surface(s, th, p);
      surface(s + 0.004, th, q).sub(p);
      surface(s, th + 0.01, r).sub(p);
      const n = r.cross(q).normalize();
      pos.push(p.x + n.x * lift, p.y + n.y * lift, p.z + n.z * lift);
    }
  }
  for (let i = 0; i < ns; i++) {
    for (let j = 0; j < na; j++) {
      const a = i * (na + 1) + j;
      idx.push(a, a + na + 1, a + 1, a + 1, a + na + 1, a + na + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

function buildWheels() {
  const tyre = new THREE.CylinderGeometry(CAR.wheelR, CAR.wheelR, 0.25, 30, 1).rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(CAR.wheelR * 0.66, CAR.wheelR * 0.66, 0.262, 12, 1).rotateZ(Math.PI / 2);
  const paintVerts = (g, v) => {
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3).fill(v);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  };
  paintVerts(tyre, 0.02);
  paintVerts(rim, 0.15);
  const one = mergeGeometries([tyre, rim]);
  const parts = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(one.clone().translate(sx * CAR.track, CAR.wheelR, sz * CAR.axle));
  return mergeGeometries(parts);
}

// ---- The cars, and the light that travels with them ------------------------
const TRAIL_N = 18;

export function createCars(envMap) {
  const group = new THREE.Group();
  const body = buildBody();

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.72,
    roughness: 0.3,
    clearcoat: 1,
    clearcoatRoughness: 0.035,
    envMap,
    envMapIntensity: 1.25,
  });
  const darkMat = new THREE.MeshPhysicalMaterial({
    color: 0x05070a,
    metalness: 0.2,
    roughness: 0.07,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMap,
    envMapIntensity: 1.5,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.34, envMap, envMapIntensity: 0.9 });

  const instanced = (geo, mat) => {
    const m = new THREE.InstancedMesh(geo, mat, MAX_CARS);
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(m);
    return m;
  };
  // Coloured per car. Seeded now, because three recompiles a material the first time its mesh gains instance colours.
  const tinted = (geo, mat) => {
    const m = instanced(geo, mat);
    for (let i = 0; i < MAX_CARS; i++) m.setColorAt(i, new THREE.Color(0));
    return m;
  };
  const paint = tinted(body.paint, paintMat);
  const dark = instanced(body.dark, darkMat);
  const wheels = instanced(buildWheels(), wheelMat);

  // Head lamps sweep back along the wings; the tail lamp is one bar across the car.
  const headGeo = mergeGeometries([patch(0.925, 0.975, 0.1, 0.62, 3, 10), patch(0.925, 0.975, Math.PI - 0.62, Math.PI - 0.1, 3, 10)]);
  const tailGeo = patch(0.022, 0.05, 0.22, Math.PI - 0.22, 2, 28);
  const head = tinted(headGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
  const tail = tinted(tailGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));

  // Light cones: the beam of each pair of head lamps, seen in the rain
  const cones = new THREE.InstancedMesh(coneGeometry(), coneMaterial(0.022), MAX_CARS);
  cones.frustumCulled = false;
  cones.layers.set(1);
  for (let i = 0; i < MAX_CARS; i++) cones.setColorAt(i, new THREE.Color(0));
  cones.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(cones);

  // Tail-light trails: a ribbon behind each lamp, as long as the car is fast
  const trailPos = new Float32Array(MAX_CARS * 2 * TRAIL_N * 2 * 3);
  const trailA = new Float32Array(MAX_CARS * 2 * TRAIL_N * 2);
  const trailIdx = [];
  for (let r = 0; r < MAX_CARS * 2; r++) {
    for (let k = 0; k < TRAIL_N - 1; k++) {
      const a = (r * TRAIL_N + k) * 2;
      trailIdx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3).setUsage(THREE.DynamicDrawUsage));
  trailGeo.setAttribute('aAlpha', new THREE.BufferAttribute(trailA, 1).setUsage(THREE.DynamicDrawUsage));
  trailGeo.setIndex(trailIdx);
  const trails = new THREE.Mesh(
    trailGeo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aAlpha;
        varying float vA;
        void main() { vA = aAlpha; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() { gl_FragColor = vec4(vec3(1.0, 0.06, 0.03) * vA * 2.6, 1.0); }
      `,
    })
  );
  trails.frustumCulled = false;
  group.add(trails);

  const m = new THREE.Matrix4();
  const mc = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  const pv = new THREE.Vector3();
  const lp = new THREE.Vector3();
  const col = new THREE.Color();
  const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0).setPosition(0, -1e4, 0);

  /**
   * @param {Array} states one per car: { x, z, heading, pitch, roll, paint, glow, glowAmount, lights, lamp, brake, speed, history }
   *   `history(k)` returns the car's pose k steps back in time, for the trails. A missing state hides the car.
   * @param glows the shared glow pool
   */
  function update(states, glows) {
    for (let i = 0; i < MAX_CARS; i++) {
      const s = states[i];
      const cp = U.uCarPos.value[i];
      const cl = U.uCarLight.value[i];
      if (!s) {
        for (const mesh of [paint, dark, wheels, head, tail, cones]) mesh.setMatrixAt(i, HIDDEN);
        cp.set(0, -1e5, 0, 1);
        cl.set(0, 0, 0, 0);
        for (let k = 0; k < 2 * TRAIL_N * 2; k++) trailA[i * 2 * TRAIL_N * 2 + k] = 0;
        continue;
      }
      const fx = Math.sin(s.heading);
      const fz = Math.cos(s.heading);
      e.set(s.pitch || 0, s.heading, s.roll || 0, 'YXZ');
      q.setFromEuler(e);
      pv.set(s.x, 0, s.z);
      m.compose(pv, q, one);
      paint.setMatrixAt(i, m);
      dark.setMatrixAt(i, m);
      wheels.setMatrixAt(i, m);
      head.setMatrixAt(i, m);
      tail.setMatrixAt(i, m);
      paint.setColorAt(i, col.set(s.paint));

      const on = s.lights;
      const lamp = s.lamp || 0xfff1dc;
      head.setColorAt(i, col.set(lamp).multiplyScalar(4.5 * on));
      const brake = 1 + 1.1 * (s.brake || 0);
      tail.setColorAt(i, col.setRGB(1.7 * on * brake, 0.03 * on * brake, 0.02 * on * brake));

      cp.set(s.x, s.z, fx, fz);
      col.set(s.glow || 0x000000).multiplyScalar(s.glowAmount ?? 1);
      cl.set(col.r, col.g, col.b, on);

      // Beam
      mc.makeScale(3.3, 1.5, 28).setPosition(0, 0.62, 2.0).premultiply(m);
      cones.setMatrixAt(i, mc);
      cones.setColorAt(i, col.set(lamp).multiplyScalar(on));

      // Glows
      const lampC = col.set(lamp);
      for (const sx of [-0.62, 0.62]) {
        lp.set(sx, 0.62, 2.13).applyMatrix4(m);
        glows.add(lp.x, lp.y, lp.z, lampC.r * on, lampC.g * on, lampC.b * on, 1.15, 0.42, 0.7);
        lp.set(sx * 0.97, 0.84, -2.2).applyMatrix4(m);
        glows.add(lp.x, lp.y, lp.z, 0.9 * brake * on, 0.02 * on, 0.014 * on, 0.9, 0.32, 0.4);
      }

      // Trails
      for (let side = 0; side < 2; side++) {
        const sx = side ? 0.6 : -0.6;
        for (let k = 0; k < TRAIL_N; k++) {
          const h = k === 0 ? s : s.history ? s.history(k) : s;
          const hx = Math.sin(h.heading);
          const hz = Math.cos(h.heading);
          const bx = h.x - hx * 2.22 + hz * sx;
          const bz = h.z - hz * 2.22 - hx * sx;
          const o = ((i * 2 + side) * TRAIL_N + k) * 2;
          trailPos.set([bx, 0.8, bz, bx, 0.88, bz], o * 3);
          const a = on * Math.pow(1 - k / (TRAIL_N - 1), 1.6) * clamp(((s.speed || 0) - 9) / 20, 0, 1) * (k === 0 ? 0 : 1);
          trailA[o] = a;
          trailA[o + 1] = a;
        }
      }
    }
    for (const mesh of [paint, dark, wheels, head, tail, cones]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.aAlpha.needsUpdate = true;
  }

  return { group, update };
}
