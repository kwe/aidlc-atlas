// Street furniture and structures: lamp posts, barriers, the two checkpoints,
// the gantries, the bridge, the interchange and the orbital road. Almost all
// of it is boxes, so it is one instanced mesh fed by a small `box` helper.

import * as THREE from 'three';
import { U, SHARED } from './shared.js';
import { coneGeometry, coneMaterial } from './fx.js';
import { ST, LANE, TOLL, RING_R, RING_H, lampPosts, lerp } from '../layout.js';
import { ORBITAL } from '../choreo.js';

const LAMP_TINT = [
  [0.62, 0.86, 1.0],
  [1.0, 0.56, 0.2],
  [0.74, 0.66, 1.0],
];
const CONCRETE = [0.2, 0.2, 0.21];
const STEEL = [0.1, 0.105, 0.12];
const DARK = [0.03, 0.032, 0.04];

/** Where the gate arms pivot: [gate index, lane, pivot x, z, arm length]. */
const ARMS = [];
for (let i = 0; i < 5; i++) ARMS.push([0, i, (i - 2) * TOLL - 3.1, ST.gate1, 6.0]);
for (let i = 0; i < 5; i++) ARMS.push([1, i, (i - 2) * LANE - 1.7, ST.gate2, 3.4]);

export function createProps() {
  const group = new THREE.Group();
  const boxes = [];
  const cones = [];
  const E0 = [0, 0, 0];
  /** A box centred at (x, y, z) of size (sx, sy, sz), turned ry about Y then rx about X. */
  const box = (x, y, z, sx, sy, sz, color = CONCRETE, emit = E0, ry = 0, rx = 0) => boxes.push({ x, y, z, sx, sy, sz, color, emit, ry, rx });
  const scaled = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

  // ---- Lamp posts --------------------------------------------------------
  for (const [x, z, kind] of lampPosts()) {
    const tall = kind > 0;
    const h = tall ? 9.7 : 7.7;
    const reach = tall ? 2.4 : 1.4;
    const inward = tall ? -Math.sign(x) : Math.sign(Math.round(x / 48) * 48 - x);
    box(x, h / 2, z, 0.2, h, 0.2, STEEL);
    box(x + (inward * reach) / 2, h - 0.12, z, reach, 0.12, 0.12, STEEL);
    box(x + inward * reach, h - 0.24, z, 0.9, 0.1, 0.32, DARK, scaled(LAMP_TINT[kind], 5.5));
    cones.push([x + inward * reach, h - 0.3, z, h * 0.62, h - 0.3, scaled(LAMP_TINT[kind], 1)]);
  }

  // ---- Expressway and bridge barriers --------------------------------------
  for (let z = ST.lanes1 + 10; z < ST.deploy0; z += 20) {
    for (const sx of [-1, 1]) {
      if (sx > 0 && z > 430 && z < 625) continue; // the slip road joins here
      if (Math.abs(z - ST.gate2) < 12) continue;
      box(sx * 11.75, 0.45, z, 0.45, 0.9, 20, CONCRETE);
      box(sx * 11.5, 0.78, z, 0.05, 0.1, 20, DARK, [0.5, 0.26, 0.08]);
    }
  }

  // ---- Checkpoint one: a toll plaza ------------------------------------------
  {
    const z = ST.gate1;
    for (let k = -3; k <= 2; k++) {
      const x = (k + 0.5) * TOLL;
      box(x, 0.16, z, 1.5, 0.32, 11, CONCRETE);
      box(x, 2.9, z + 1.5, 0.28, 5.4, 0.28, STEEL);
      if ((k & 1) === 0) {
        box(x, 1.5, z - 0.6, 1.3, 2.4, 2.6, [0.12, 0.13, 0.15]);
        box(x, 1.75, z - 0.6, 1.34, 0.9, 2.2, DARK, [0.85, 0.66, 0.4]); // someone is in
      }
    }
    box(0, 5.85, z + 0.5, 47, 0.5, 10, [0.09, 0.095, 0.11]);
    for (let i = 0; i < 5; i++) box((i - 2) * TOLL, 5.56, z + 0.5, 0.35, 0.06, 6, DARK, [2.1, 2.3, 2.6]);
    box(0, 8.4, z - 4.2, 30, 3.4, 0.4, [0.02, 0.02, 0.025]);
    box(0, 4.78, z + 5.3, 30, 1.56, 0.3, [0.02, 0.02, 0.025]); // the same board again, for whoever is looking back
    for (const sx of [-1, 1]) box(sx * 13, 7.2, z - 4.0, 0.3, 2.4, 0.3, STEEL);
  }

  // ---- Checkpoint two: a barrier line under a gantry ---------------------------
  {
    const z = ST.gate2;
    for (const sx of [-1, 1]) box(sx * 12.5, 4.6, z, 0.55, 9.2, 0.55, STEEL);
    box(0, 9.0, z, 25.6, 0.6, 0.6, STEEL);
    box(0, 7.0, z - 0.3, 22, 3.0, 0.4, [0.02, 0.02, 0.025]);
    for (let i = 0; i <= 5; i++) box((i - 2.5) * LANE - (i === 0 ? -0.2 : 0), 0.6, z, 0.26, 1.2, 0.26, STEEL);
    for (let i = 0; i < 5; i++) box((i - 2) * LANE, 5.36, z, 0.3, 0.06, 3, DARK, [2.1, 2.3, 2.6]);
  }

  // ---- The four gantries: every Bolt passes under all of them -------------------
  for (const z of ST.gantry) {
    for (const sx of [-1, 1]) box(sx * 12.4, 4.4, z, 0.5, 8.8, 0.5, STEEL);
    box(0, 8.7, z, 25.3, 0.55, 0.55, STEEL);
    box(0, 9.2, z, 25.3, 0.12, 0.12, STEEL);
    box(0, 6.7, z - 0.25, 21.4, 3.0, 0.35, [0.02, 0.02, 0.025]);
  }

  // ---- The bridge -----------------------------------------------------------------
  {
    const mid = (ST.bridge0 + ST.bridge1) / 2;
    const violet = [0.74, 0.66, 1.0];
    for (const tz of [mid - 55, mid + 55]) {
      for (const sx of [-1, 1]) {
        box(sx * 14.6, 38, tz, 2.6, 78, 3.4, [0.13, 0.13, 0.15]);
        box(sx * 14.6, 77.6, tz, 0.5, 0.5, 0.5, DARK, [9, 0.4, 0.3]);
        // Stays fan down to the deck, each strung with lamps
        for (let k = 1; k <= 7; k++) {
          for (const dir of [-1, 1]) {
            const reach = k * 7.6;
            const top = 74 - k * 2.2;
            const len = Math.hypot(reach, top - 1);
            box(sx * 13.2, (top + 1) / 2, tz + (dir * reach) / 2, 0.16, 0.16, len, DARK, scaled(violet, 0.55), 0, dir * Math.atan2(top - 1, reach));
          }
        }
      }
      box(0, 70, tz, 29.2, 2.2, 2.6, [0.13, 0.13, 0.15]);
      box(0, 52, tz, 29.2, 1.4, 2.2, [0.13, 0.13, 0.15]);
    }
    // Deck edges, lit violet
    for (const sx of [-1, 1]) box(sx * 13.3, -0.2, mid, 0.7, 1.0, ST.bridge1 - ST.bridge0, [0.1, 0.1, 0.11], scaled(violet, 0.35));
  }

  // ---- The interchange: a ring road over the expressway -------------------------------
  {
    const N = 56;
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2;
      const seg = ((RING_R + 7) * Math.PI * 2) / N + 0.2;
      for (const r of [RING_R - 6.6, RING_R + 6.6]) {
        box(Math.sin(a) * r, RING_H + 0.5, ST.ring + Math.cos(a) * r, seg, 1.0, 0.4, CONCRETE, E0, a);
      }
      if (k % 4 === 0) {
        const r = RING_R;
        const px = Math.sin(a) * r;
        if (Math.abs(px) > 16) box(px, RING_H / 2 - 0.4, ST.ring + Math.cos(a) * r, 2.2, RING_H - 0.8, 2.2, [0.14, 0.14, 0.15]);
        const lr = RING_R + 6.2;
        box(Math.sin(a) * lr, RING_H + 3.6, ST.ring + Math.cos(a) * lr, 0.16, 6.2, 0.16, STEEL);
        box(Math.sin(a) * (lr - 1), RING_H + 6.6, ST.ring + Math.cos(a) * (lr - 1), 0.5, 0.12, 0.5, DARK, scaled(LAMP_TINT[1], 5.5));
      }
    }
  }

  // ---- The orbital road -----------------------------------------------------------------
  for (let z = ORBITAL.z0 + 20; z < ORBITAL.z1; z += 60) {
    const x = ORBITAL.x(z);
    if (z > ST.bridge0 - 20 && z < ST.bridge1 + 20) box(x, ORBITAL.y / 2 - 1.2, z, 3, ORBITAL.y, 3, [0.12, 0.12, 0.13]);
    else box(x, ORBITAL.y / 2 - 0.6, z, 2.2, ORBITAL.y - 1.2, 2.2, [0.12, 0.12, 0.13]);
  }
  for (let z = ORBITAL.z0; z < ORBITAL.z1; z += 30) {
    const side = (z / 30) & 1 ? 1 : -1;
    const kind = z < ST.gate1 ? 0 : z < ST.gate2 ? 1 : 2;
    box(ORBITAL.x(z) + side * 7.2, ORBITAL.y + 4.2, z, 0.5, 0.14, 0.5, DARK, scaled(LAMP_TINT[kind], 5.5));
    box(ORBITAL.x(z) + side * 7.4, ORBITAL.y + 2.1, z, 0.14, 4.2, 0.14, STEEL);
  }

  // ---- Build the instanced mesh -----------------------------------------------------------
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const n = boxes.length;
  const mesh = new THREE.InstancedMesh(geo, null, n);
  const color = new Float32Array(n * 3);
  const emit = new Float32Array(n * 3);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  boxes.forEach((b, i) => {
    q.setFromEuler(e.set(b.rx, b.ry, 0, 'YXZ'));
    m.compose(p.set(b.x, b.y, b.z), q, s.set(b.sx, b.sy, b.sz));
    mesh.setMatrixAt(i, m);
    color.set(b.color, i * 3);
    emit.set(b.emit, i * 3);
  });
  geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(color, 3));
  geo.setAttribute('aEmit', new THREE.InstancedBufferAttribute(emit, 3));
  mesh.material = new THREE.ShaderMaterial({
    uniforms: { ...U },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute vec3 aEmit;
      varying vec3 vWorld;
      varying vec3 vN;
      varying vec3 vColor;
      varying vec3 vEmit;
      void main() {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vN = normalize(mat3(instanceMatrix) * normal);
        vColor = aColor;
        vEmit = aEmit;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${SHARED}
      varying vec3 vWorld;
      varying vec3 vN;
      varying vec3 vColor;
      varying vec3 vEmit;
      void main() {
        vec3 N = normalize(vN);
        vec3 L = uGlow * (1.3 + 0.9 * N.y) + lamps(vWorld, N);
        // Wet concrete catches a little of whatever is bright nearby
        vec3 V = normalize(cameraPosition - vWorld);
        float rim = pow(1.0 - max(dot(N, V), 0.0), 4.0);
        vec3 col = vColor * L * (1.0 + rim * 1.5) + vEmit;
        gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
      }
    `,
  });
  mesh.frustumCulled = false;
  group.add(mesh);

  // Light cones under the lamp posts; the ring and orbital lamps have none
  const coneMesh = new THREE.InstancedMesh(coneGeometry(), coneMaterial(0.026), cones.length);
  const down = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0));
  const c = new THREE.Color();
  cones.forEach(([x, y, z, r, h, tint], i) => {
    m.compose(p.set(x, y, z), down, s.set(r, r, h));
    coneMesh.setMatrixAt(i, m);
    coneMesh.setColorAt(i, c.setRGB(tint[0], tint[1], tint[2]));
  });
  coneMesh.frustumCulled = false;
  coneMesh.layers.set(1);
  group.add(coneMesh);

  // ---- Decks: the ring and the orbital road, flat ribbons with their own lines ------------------
  const deckMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uPulse: { value: -1 } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec2 aDeck; // (across -1..1, along 0..1)
      attribute float aLen;
      varying vec3 vWorld;
      varying vec2 vDeck;
      varying float vLen;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vDeck = aDeck;
        vLen = aLen;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${SHARED}
      uniform float uPulse;
      uniform vec3 uMint;
      varying vec3 vWorld;
      varying vec2 vDeck;
      varying float vLen;
      void main() {
        float up = gl_FrontFacing ? 1.0 : 0.0;
        vec3 col = vec3(0.05) * (uGlow * 2.2 + vec3(0.5, 0.3, 0.14) * 0.5 * up);
        float m = vDeck.y * vLen;
        float edge = smoothstep(0.86, 0.9, abs(vDeck.x)) * (1.0 - smoothstep(0.93, 0.96, abs(vDeck.x)));
        float dash = (1.0 - smoothstep(0.02, 0.05, abs(vDeck.x))) * step(fract(m / 12.0), 0.4);
        col += vec3(0.35) * (edge + dash) * up * (uGlow * 3.0 + 0.25);
        // What Operations learned, travelling home. Only the orbital road is
        // longer than 500 m, so the ring carries no pulse.
        if (uPulse >= 0.0 && vLen > 500.0) {
          float d = (uPulse - vDeck.y) * vLen;
          float headGlow = exp(-pow(d / 15.0, 2.0)) * 3.0;
          float tail = d > 0.0 ? exp(-d / 260.0) * 1.1 : 0.0;
          col += uMint * (headGlow + tail) * (0.6 + 0.4 * up);
        }
        gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
      }
    `,
  });
  const ribbon = (points, half, length) => {
    const pos = [];
    const deck = [];
    const len = [];
    const idx = [];
    points.forEach(([x, y, z, nx, nz], i) => {
      pos.push(x - nx * half, y, z - nz * half, x + nx * half, y, z + nz * half);
      const v = i / (points.length - 1);
      deck.push(-1, v, 1, v);
      len.push(length, length);
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aDeck', new THREE.Float32BufferAttribute(deck, 2));
    g.setAttribute('aLen', new THREE.Float32BufferAttribute(len, 1));
    g.setIndex(idx);
    const r = new THREE.Mesh(g, deckMat);
    r.frustumCulled = false;
    group.add(r);
  };
  const ringPts = [];
  for (let k = 0; k <= 96; k++) {
    const a = (k / 96) * Math.PI * 2;
    ringPts.push([Math.sin(a) * RING_R, RING_H, ST.ring + Math.cos(a) * RING_R, Math.sin(a), Math.cos(a)]);
  }
  ribbon(ringPts, 6.8, RING_R * Math.PI * 2);
  const orbPts = [];
  let orbLen = 0;
  const NO = 260;
  for (let k = 0; k <= NO; k++) {
    const z = lerp(ORBITAL.z1, ORBITAL.z0, k / NO);
    const x = ORBITAL.x(z);
    const dx = ORBITAL.x(z + 1) - ORBITAL.x(z - 1);
    const l = Math.hypot(dx, 2);
    orbPts.push([x, ORBITAL.y, z, 2 / l, -dx / l]);
    if (k) orbLen += Math.hypot(x - orbPts[k - 1][0], z - orbPts[k - 1][2]);
  }
  ribbon(orbPts, 6.6, orbLen);

  return { group, deck: deckMat };
}

/** The gate arms: ten boxes that swing up when someone says yes. */
export function createArms() {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.13, 0.13).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), ARMS.length);
  mesh.frustumCulled = false;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const c = new THREE.Color();
  ARMS.forEach((_, i) => mesh.setColorAt(i, c.setRGB(0.7, 0.72, 0.76)));
  /** @param open [gate1, gate2] 0..1; @param glows shared glow pool for the signal lamps */
  function update(open, glows) {
    ARMS.forEach(([gate, lane, x, z, len], i) => {
      const o = open[gate];
      // Each arm lifts a beat after its neighbour
      const lift = Math.min(1, Math.max(0, o * 1.5 - Math.abs(lane - 2) * 0.12));
      const a = lift * lift * (3 - 2 * lift) * 1.42;
      q.setFromAxisAngle(zAxis, a);
      m.compose(p.set(x, 1.05, z - 6.2 * (gate === 0 ? 1 : 0)), q, s.set(len, 1, 1));
      mesh.setMatrixAt(i, m);
      // Signal lamp: red until approved
      const go = lift > 0.5;
      const sx = gate === 0 ? x + 3.1 : x + 1.7;
      const sy = gate === 0 ? 5.2 : 5.9;
      glows.add(sx, sy, z - (gate === 0 ? 4.6 : 0.4), go ? 0.15 : 3.4, go ? 3.2 : 0.12, go ? 0.9 : 0.08, 1.5, 0.75, 0.7);
      glows.add(x + Math.cos(a) * len, 1.05 + Math.sin(a) * len, z - 6.2 * (gate === 0 ? 1 : 0), go ? 0.1 : 2.2, go ? 1.6 : 0.08, go ? 0.5 : 0.05, 0.7, 0.4, 0);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, update };
}
