import * as THREE from 'three';
import { rel, BEACON, SPIRE, FORGE, STATION } from './world/common.js';

const fromB = (dx, y, du) => new THREE.Vector3(BEACON.x + dx, y, BEACON.z - du);
const fromS = (dx, y, du) => new THREE.Vector3(SPIRE.x + dx, y, SPIRE.z - du);
const B = (y) => new THREE.Vector3(BEACON.x, y, BEACON.z);
const S = (y) => new THREE.Vector3(SPIRE.x, y, SPIRE.z);

// [time (s), camera position, look-at target]
// rel(offset from valley centre, height, station)
const KEYS = [
  // Prologue: over unmapped mountains, one light ahead
  [0, rel(150, 520, -1430), B(70)],
  [6, rel(70, 330, -1140), B(50)],
  [11, rel(-40, 120, -955), B(34)],
  // Intent, and the mob gathered round it
  [16, fromB(-98, 27, -72), B(24)],
  [22, fromB(-114, 19, 28), B(22)],
  [28, fromB(-58, 30, 112), rel(0, 16, -600)],
  // Units
  [34, rel(22, 48, -560), rel(0, 12, -420)],
  [40, rel(-72, 60, -448), rel(12, 12, -384)],
  [45, rel(24, 34, -366), rel(0, 22, -280)],
  // Gate, then the canyon
  [48.5, rel(0, 22, STATION.gate1), rel(0, 20, -200)],
  [53, rel(-18, 12.5, -170), rel(6, 12, -60)],
  [58, rel(-24, 19, -50), rel(30, 27, 40)],
  [63, rel(8, 33, 58), FORGE.clone()],
  [68, rel(36, 27, 138), FORGE.clone().add(new THREE.Vector3(0, -4, -40))],
  [72, rel(26, 25, 252), rel(0, 23, 394)],
  // Second gate, out into the bay
  [76.5, rel(0, 22, STATION.gate2), rel(10, 34, 560)],
  [82, rel(-92, 72, 522), S(62)],
  [89, fromS(-172, 58, 62), S(72)],
  [95, fromS(-66, 150, 236), S(120)],
  // The loop: rise and look back down the whole lifecycle
  [102, fromS(46, 420, 430), rel(0, 170, 40)],
  [106, fromS(66, 520, 530), rel(0, 190, -60)],
];

export const DURATION = KEYS[KEYS.length - 1][0];

/** Monotone cubic interpolation (Fritsch-Carlson): eases without overshoot. */
function pchip(xs, ys) {
  const n = xs.length;
  const h = [];
  const d = [];
  for (let i = 0; i < n - 1; i++) {
    h.push(xs[i + 1] - xs[i]);
    d.push((ys[i + 1] - ys[i]) / h[i]);
  }
  const m = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i];
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}

export function createFlight() {
  const times = KEYS.map((k) => k[0]);
  const n = KEYS.length;

  const path = new THREE.CatmullRomCurve3(KEYS.map((k) => k[1]), false, 'centripetal');
  path.arcLengthDivisions = 4000;
  const lengths = path.getLengths(4000);
  const total = lengths[lengths.length - 1];
  const sAt = KEYS.map((_, i) => lengths[Math.round((i / (n - 1)) * 4000)] / total);
  const sOf = pchip(times, sAt);

  const look = new THREE.CatmullRomCurve3(KEYS.map((k) => k[2]), false, 'centripetal');
  const lOf = pchip(times, KEYS.map((_, i) => i / (n - 1)));

  const clampT = (t) => Math.min(DURATION, Math.max(0, t));
  const position = (t, out = new THREE.Vector3()) => path.getPointAt(Math.min(1, Math.max(0, sOf(clampT(t)))), out);
  const target = (t, out = new THREE.Vector3()) => look.getPoint(Math.min(1, Math.max(0, lOf(clampT(t)))), out);

  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  let roll = 0;

  /** Places the camera for timeline time t. Fully determined by t, so scrubbing is exact. */
  function apply(camera, t, wall, pointer) {
    position(t, p);
    target(t, q);

    // Bank into turns
    const e = 0.35;
    position(t - e, a);
    position(t + e, c);
    b.copy(p);
    const v0x = b.x - a.x;
    const v0z = b.z - a.z;
    const v1x = c.x - b.x;
    const v1z = c.z - b.z;
    const l0 = Math.hypot(v0x, v0z);
    const l1 = Math.hypot(v1x, v1z);
    let turn = 0;
    if (l0 > 1e-3 && l1 > 1e-3) turn = (v0z * v1x - v0x * v1z) / (l0 * l1);
    const wantRoll = THREE.MathUtils.clamp(turn * 1.6, -0.3, 0.3);
    roll += (wantRoll - roll) * 0.08;

    // A little life: the camera breathes even when paused
    camera.position.set(
      p.x + Math.sin(wall * 0.37) * 0.5 + Math.sin(wall * 0.83 + 1.0) * 0.22,
      p.y + Math.sin(wall * 0.29 + 2.0) * 0.4,
      p.z + Math.cos(wall * 0.31) * 0.4
    );
    camera.up.set(0, 1, 0);
    camera.lookAt(q);
    camera.rotateZ(roll);
    camera.rotateY(-pointer.x * 0.07);
    camera.rotateX(pointer.y * 0.045);

    const speed = c.distanceTo(a) / (2 * e);
    return { head: -p.z, altitude: p.y, speed };
  }

  return { apply, position, target, duration: DURATION };
}
