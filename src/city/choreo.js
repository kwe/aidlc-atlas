// Who is where, and what the camera sees, at any second of the night.
// Everything here is a pure function of timeline time, so scrubbing is exact
// and the trails, the minimap and the soundtrack can all ask about any moment.
// No three.js in this file: it is plain numbers, so it also runs under Node.

import { ST, LOT_R, RING_H, UNIT_COLORS, COLORS, DEPLOY, laneX, laneW, clamp, lerp, sstep } from './layout.js';

export const DURATION = 108;

/** Story beats, in seconds. story.js and audio.js are written against these. */
export const T = {
  arrive: 12, // the crew starts pulling in
  proposals: [21.5, 25], // the AI fans out options
  prune: [24.2, 28], // people cut them back
  assign: 27.6, // five Units, five colours
  depart: 28.8,
  gate1: 47.6, // first approval
  launch1: 48.5,
  gantry: [58.6, 60.3, 61.9, 63.6],
  gate2: 76.6, // second approval
  launch2: 77.4,
  deploy: 88,
  pulse: [97.5, 104], // what Operations learned, on its way home
  relight: 104.2,
};

export const CARS = 9; // 0..4 carry the Units, 5..7 are crew, 8 is the AI
export const AI = 8;

const DEG = Math.PI / 180;
const ease = (u) => u * u * (3 - 2 * u);
const mix3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];

/** Monotone cubic interpolation (Fritsch-Carlson): eases through keys without overshoot. */
function pchip(keys) {
  const xs = keys.map((k) => k[0]);
  const ys = keys.map((k) => k[1]);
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

// ---- The meet ---------------------------------------------------------------
// A horseshoe round the Intent, open towards the city. Angles are measured
// from the side away from the city, so the Unit cars face their way out.
const SLOT_ANGLE = [-60, -30, 0, 30, 60, -120, -90, 120, 90].map((a) => a * DEG);
const ARRIVE_ORDER = [2, 6, 0, 7, 3, 1, 5, 8, 4];
const ARRIVE_TIME = 4.6;
const ARRIVE_FROM = 78;

function slot(j) {
  const a = SLOT_ANGLE[j];
  return { x: LOT_R * Math.sin(a), z: ST.lot - LOT_R * Math.cos(a), heading: -a };
}
const arriveAt = (j) => T.arrive + ARRIVE_ORDER[j] * 0.75;

// ---- The Unit cars ----------------------------------------------------------
const Z_ENTER = ST.lot + 40;
const STOP1 = ST.gate1 - 10.5;
const STOP2 = ST.gate2 - 10.5;
// [time, station] for the middle car; the others keep the same schedule in their own lanes.
const SCHEDULE = [
  [33.4, -952],
  [36, -890],
  [38, -810],
  [42.2, -660],
  [44.6, -520],
  [46.6, STOP1],
  [T.launch1, STOP1],
  [52, -300],
  [55, -130],
  [58.3, 80],
  [64.6, 500],
  [68, 660],
  [72, 760],
  [74.8, STOP2],
  [T.launch2, STOP2],
  [80, 850],
  [84.5, 1060],
  [87, 1190],
  [89.6, ST.stop],
];
const DEPART_LAG = [0.9, 0.45, 0, 0.45, 0.9];

function buildPath(i) {
  const s = slot(i);
  const pts = [];
  const k0 = 16 + 22 * Math.cos(SLOT_ANGLE[i]);
  const k1 = 44;
  const p0 = [s.x, s.z];
  const m0 = [Math.sin(s.heading) * k0, Math.cos(s.heading) * k0];
  const p1 = [laneX(i, Z_ENTER), Z_ENTER];
  const m1 = [0, k1];
  const N = 48;
  for (let n = 0; n < N; n++) {
    const u = n / N;
    const u2 = u * u;
    const u3 = u2 * u;
    const a = 2 * u3 - 3 * u2 + 1;
    const b = u3 - 2 * u2 + u;
    const c = -2 * u3 + 3 * u2;
    const d = u3 - u2;
    pts.push([a * p0[0] + b * m0[0] + c * p1[0] + d * m1[0], a * p0[1] + b * m0[1] + c * p1[1] + d * m1[1]]);
  }
  const laneStart = pts.length;
  for (let z = Z_ENTER; z <= ST.stop + 0.01; z += 1.5) pts.push([laneX(i, z), z]);
  const len = [0];
  for (let n = 1; n < pts.length; n++) len.push(len[n - 1] + Math.hypot(pts[n][0] - pts[n - 1][0], pts[n][1] - pts[n - 1][1]));

  const dOfZ = (z) => {
    const f = clamp((z - Z_ENTER) / 1.5, 0, pts.length - laneStart - 1);
    const n = Math.floor(f);
    const a = len[laneStart + n];
    const b = len[Math.min(laneStart + n + 1, len.length - 1)];
    return lerp(a, b, f - n);
  };
  const at = (d) => {
    d = clamp(d, 0, len[len.length - 1] - 1e-3);
    let lo = 0;
    let hi = len.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (len[mid] <= d) lo = mid;
      else hi = mid;
    }
    const u = (d - len[lo]) / (len[hi] - len[lo] || 1);
    // Tangent from the neighbours either side, so the heading turns smoothly
    const a = pts[Math.max(lo - 1, 0)];
    const b = pts[Math.min(hi + 1, pts.length - 1)];
    return { x: lerp(pts[lo][0], pts[hi][0], u), z: lerp(pts[lo][1], pts[hi][1], u), heading: Math.atan2(b[0] - a[0], b[1] - a[1]) };
  };
  const depart = T.depart + DEPART_LAG[i];
  const dist = pchip([[depart, 0], ...SCHEDULE.map(([t, z], n) => [t + (n === 0 ? DEPART_LAG[i] * 0.5 : 0), dOfZ(z)])]);
  return { at, dist, depart };
}
const PATHS = [0, 1, 2, 3, 4].map(buildPath);

// Racing is never perfectly level: each car drifts a few metres ahead and behind.
const jostle = (i, t) => {
  const street = sstep(34.5, 36.5, t) * (1 - sstep(43, 45.5, t));
  const race = sstep(49.6, 52.5, t) * (1 - sstep(69.5, 73, t));
  const bridge = sstep(78.6, 80.5, t) * (1 - sstep(85, 88, t));
  return (Math.sin(t * 0.43 + i * 1.9) * 5 + Math.sin(t * 0.91 + i * 4.1) * 1.6) * Math.max(street, race) + Math.sin(t * 0.5 + i * 2.3) * 1.5 * bridge;
};
const unitDist = (i, t) => PATHS[i].dist(t) + (i === 2 ? 0 : jostle(i, t));

/** Station of the middle Unit car: what the camera and the route lines follow. */
export const leadZ = (t) => PATHS[2].at(PATHS[2].dist(t)).z;

// ---- The rest of the crew, and the AI ----------------------------------------
const CREW_LANE = { 5: 0, 8: 1, 6: 3, 7: 4 };
const CREW_ORDER = { 5: 0, 8: 1, 6: 2, 7: 3 };
const RAMP = [395, 455]; // slip road joins here
const MERGE = [480, 610];
const crewX = (j, z) => {
  const ramp = 15.3 + 15.5 * (1 - sstep(RAMP[0], RAMP[1], z));
  return lerp(ramp, laneX(CREW_LANE[j], z), sstep(MERGE[0], MERGE[1], z));
};
const crewZ = (j, t) => {
  const k = CREW_ORDER[j];
  return leadZ(t) - 13 - (36 + k * 9) * (1 - sstep(62.5, 68.2 + k * 0.3, t));
};

function basePose(j, t) {
  const s = slot(j);
  const a0 = arriveAt(j);
  if (t < a0) return null;
  const unit = j < 5;
  if (unit && t >= PATHS[j].depart) return PATHS[j].at(unitDist(j, t));
  // The crew and the AI leave the picture on the 34.2 cut and come back at 62 on the slip road
  if (!unit && t >= 62) {
    const z = crewZ(j, t);
    if (z < RAMP[0]) return null;
    const x = crewX(j, z);
    return { x, z, heading: Math.atan2(crewX(j, z + 1) - crewX(j, z - 1), 2) };
  }
  if (!unit && t >= 34.2) return null;
  // Pulling in to the meet, nose to the Intent
  const u = clamp((t - a0) / ARRIVE_TIME, 0, 1);
  const back = ARRIVE_FROM * Math.pow(1 - u, 2.3);
  return { x: s.x - Math.sin(s.heading) * back, z: s.z - Math.cos(s.heading) * back, heading: s.heading };
}

const PAINT = ['#151b28', '#231518', '#1f2228', '#0f1f2c', '#1b1628', '#6d1218', '#b9bec8', '#17334c', '#e6fff5'];
const E = 0.12; // seconds either side, for speed and acceleration by finite difference

/** Everything the renderer needs to draw car j at time t, or null if it is not in the scene. */
export function carPose(j, t) {
  const p = basePose(j, t);
  if (!p) return null;
  const a = basePose(j, t - E) || p;
  const b = basePose(j, t + E) || p;
  const v0 = Math.hypot(p.x - a.x, p.z - a.z) / E;
  const v1 = Math.hypot(b.x - p.x, b.z - p.z) / E;
  const speed = (v0 + v1) / 2;
  const accel = (v1 - v0) / E;
  const unit = j < 5;
  return {
    x: p.x,
    z: p.z,
    heading: p.heading,
    speed,
    pitch: clamp(-accel * 0.0026, -0.035, 0.045),
    brake: clamp(-accel / 14 - 0.15, 0, 1),
    lights: sstep(arriveAt(j), arriveAt(j) + 0.5, t),
    paint: PAINT[j],
    lamp: j === AI ? '#b9ffe4' : '#fff1dc',
    glow: unit ? UNIT_COLORS[j] : j === AI ? COLORS.mint : null,
    glowAmount: unit ? sstep(T.assign + j * 0.18, T.assign + j * 0.18 + 0.5, t) : 1,
    visible: true,
  };
}

/** Uniform-driving state of the world at time t. */
export function world(t) {
  const lz = leadZ(t);
  let head = -1e5;
  if (t >= T.assign) {
    const early = pchip([
      [T.assign, ST.lot + 13],
      [29.2, ST.lot + 62],
      [33, ST.fan1],
      [38, -640],
      [41, ST.gate1 - 8],
    ])(t);
    head = early;
    // Nothing is drawn past a checkpoint until someone has said yes
    if (t > T.gate1) head = Math.min(Math.max(ST.gate1 - 8, lz + 300 * sstep(T.gate1, T.gate1 + 1.6, t)), ST.gate2 - 8);
    if (t > T.gate2) head = Math.min(Math.max(ST.gate2 - 8, lz + 320 * sstep(T.gate2, T.gate2 + 1.6, t)), ST.stop + 14);
  }
  const pulse = clamp((t - T.pulse[0]) / (T.pulse[1] - T.pulse[0]), 0, 1);
  return {
    intent: 1 - 0.72 * sstep(30, 33.5, t) + 0.72 * sstep(T.relight - 0.2, T.relight + 0.4, t) + 1.8 * (t > T.relight ? Math.exp(-(t - T.relight) * 0.9) : 0),
    ink: 1 - sstep(T.relight - 0.3, T.relight + 0.5, t),
    proposal: sstep(T.proposals[0], T.proposals[1], t) * (1 - sstep(31, 34, t)),
    prune: clamp((t - T.prune[0]) / (T.prune[1] - T.prune[0]), 0, 1.2),
    routeHead: head,
    deploy: [0, 1, 2, 3, 4].map((i) => sstep(T.deploy + i * 0.5, T.deploy + 2.6 + i * 0.5, t)),
    live: sstep(T.deploy + 0.5, T.deploy + 5, t),
    gate1: sstep(T.gate1, T.gate1 + 0.8, t),
    gate2: sstep(T.gate2, T.gate2 + 0.8, t),
    gantry: T.gantry.map((g) => sstep(g - 0.12, g + 0.2, t)),
    pulse: t >= T.pulse[0] && t <= T.pulse[1] + 0.3 ? ease(pulse) : -1,
    leadZ: lz,
  };
}

// ---- The orbital road: the long way home -------------------------------------
const orbitalXOf = pchip([
  [ST.lot, -92],
  [-850, -300],
  [-450, -455],
  [150, -505],
  [700, -470],
  [1150, -310],
  [ST.towers, -62],
]);
export const ORBITAL = { z0: ST.lot, z1: ST.towers, y: 19, x: orbitalXOf };
/** Point on the orbital road: u = 0 downtown, 1 back at the lot. */
export function orbitalPoint(u) {
  const z = lerp(ORBITAL.z1, ORBITAL.z0, u);
  return [orbitalXOf(z), ORBITAL.y, z];
}

// ---- Helicopters over downtown ------------------------------------------------
export function heliPose(k, t) {
  const a = t * (k ? -0.21 : 0.17) + k * 2.4;
  const r = k ? 210 : 150;
  const cx = 0;
  const cz = ST.towers + 60;
  const x = cx + Math.sin(a) * r;
  const z = cz + Math.cos(a) * r;
  const dir = k ? -1 : 1;
  // Searchlight sweeps the towers
  const sweep = a * 1.7 + k;
  return {
    x,
    y: 172 + k * 30 + Math.sin(t * 0.3 + k) * 8,
    z,
    heading: a + (dir * Math.PI) / 2,
    aim: [Math.sin(sweep) * 70, 60 + 40 * Math.sin(sweep * 0.7), ST.towers + Math.cos(sweep * 1.3) * 50],
    on: sstep(T.deploy + 1, T.deploy + 3, t),
  };
}

// ---- Camera -------------------------------------------------------------------
const L = ST.lot;
const orbit = (deg, r, y) => [Math.sin(deg * DEG) * r, y, L - Math.cos(deg * DEG) * r];

/** Each shot: until `to`, `cam(t, u)` with u running 0..1 across the shot. */
/** Where the camera starts. The last shot ends here, so the loop has no seam. */
const OPENING = { p: [-150, 230, L - 500], q: [0, 30, L + 260], fov: 46 };

const SHOTS = [
  {
    // Down out of the rain towards one lit sign
    to: 10.4,
    cam: (t, u) => {
      const e = ease(u);
      const p = mix3(OPENING.p, [-30, 14, L - 96], e);
      p[0] += 46 * Math.sin(Math.PI * e);
      return { p, q: mix3(OPENING.q, [0, 5, L], e), fov: lerp(OPENING.fov, 40, e) };
    },
  },
  {
    // The Intent, alone; then headlights
    to: 18.6,
    cam: (t, u) => ({ p: orbit(lerp(166, 196, ease(u)), lerp(29, 23, u), lerp(0.7, 1.15, u)), q: [0, lerp(3.2, 2.2, u), L], fov: 33 }),
  },
  {
    // Round the far side of the board, the crew pulling in underneath it
    to: 24.6,
    cam: (t, u) => ({ p: orbit(lerp(200, 236, ease(u)), lerp(25, 22, u), lerp(1.2, 1.6, u)), q: [lerp(0, 1.5, u), 3, L], fov: 44 }),
  },
  {
    // Up over the lot: proposals out, proposals cut, five routes left
    to: 30.6,
    cam: (t, u) => {
      const e = ease(u);
      return { p: mix3([5, 15, L - 31], [12, 44, L - 46], e), q: mix3([0, 0, L + 7], [0, 0, L + 30], e), fov: 46 };
    },
  },
  {
    // Five cars coming straight at the lens
    to: 34.2,
    cam: (t, u) => {
      const c = carPose(2, t);
      return { p: [lerp(8.5, 7, u), 0.5, L + 76], q: [c.x * 0.4, 0.75, lerp(c.z + 2, L + 60, sstep(0.75, 1, u))], fov: lerp(22, 30, u) };
    },
  },
  {
    // From the air: one street each
    to: 42.8,
    cam: (t, u) => {
      const z = leadZ(t);
      return { p: [lerp(74, -58, ease(u)), lerp(98, 62, u), z - lerp(128, 96, u)], q: [0, 0, z + 54], fov: 42 };
    },
  },
  {
    // The checkpoint
    to: T.launch1,
    cam: (t, u) => {
      const e = ease(u);
      return { p: mix3([-14, 1.0, ST.gate1 + 13], [-3, 1.75, ST.gate1 + 19], e), q: [0, lerp(2.6, 3.7, e), ST.gate1 - 8], fov: 37 };
    },
  },
  {
    // Launch: tucked in behind the middle car
    to: 53.2,
    cam: (t, u) => {
      const c = carPose(2, t);
      return { p: [c.x + lerp(-1.7, 1.0, u), lerp(1.0, 1.22, u), c.z - lerp(6.0, 7.6, u)], q: [c.x, 0.95, c.z + 18], fov: lerp(50, 82, sstep(0, 0.85, u)), shake: u };
    },
  },
  {
    // Door-handle height, five abreast
    to: 58,
    cam: (t, u) => {
      const z = leadZ(t);
      return { p: [-10.9, 0.6, z + lerp(-10, 8, u)], q: [-1.5, 0.85, z + lerp(5, -3, u)], fov: 46, shake: 0.7 };
    },
  },
  {
    // Under the four gantries
    to: 64.8,
    cam: (t, u) => {
      const z = leadZ(t);
      return { p: [lerp(-2.4, 2.4, u), lerp(3.3, 4.4, u), z - 15.5], q: [0, 3.9, z + 70], fov: 62, shake: 0.85 };
    },
  },
  {
    // Over the interchange as the crew and the AI fall in behind
    to: 72.4,
    cam: (t, u) => {
      const z = leadZ(t);
      const e = ease(u);
      return { p: [lerp(46, 28, u), lerp(36, 15, e), z - lerp(66, 30, e)], q: [lerp(3, 0, u), 0, z + lerp(4, 20, u)], fov: 46, shake: 0.25 };
    },
  },
  {
    // The second checkpoint
    to: 78,
    cam: (t, u) => {
      const e = ease(u);
      return { p: mix3([-12.5, 0.95, ST.gate2 + 9], [-6.5, 1.4, ST.gate2 + 16], e), q: [0, lerp(2.0, 3.4, e), lerp(ST.gate2 - 14, ST.gate2 - 2, sstep(0.8, 1, u))], fov: 38 };
    },
  },
  {
    // Out over the water
    to: 84.6,
    cam: (t, u) => {
      const z = leadZ(t);
      return { p: [lerp(-72, -30, ease(u)), lerp(10, 3.4, u), z + lerp(-10, 30, u)], q: [0, 2.6, z + 10], fov: 40, shake: 0.2 };
    },
  },
  {
    // In among the towers as they wake
    to: 89.8,
    cam: (t, u) => {
      const z = leadZ(t);
      const e = ease(u);
      return { p: [lerp(-9, 7, u), lerp(7.5, 3.0, e), z - lerp(32, 25, u)], q: [0, lerp(14, 66, e), ST.towers], fov: 52 };
    },
  },
  {
    // Watching over it
    to: 96.6,
    cam: (t, u) => {
      const a = lerp(-142, -98, u) * DEG;
      return { p: [Math.sin(a) * 265, lerp(118, 176, u), ST.towers + 30 + Math.cos(a) * 265], q: [0, lerp(96, 128, u), ST.towers + 40], fov: 40 };
    },
  },
  {
    // The lesson goes home: riding the pulse back along the orbital road
    to: 101.8,
    cam: (t, u) => {
      // The same eased progress as world().pulse, so the light stays in frame
      const k = ease(clamp((t - T.pulse[0]) / (T.pulse[1] - T.pulse[0]), 0, 1));
      const a = orbitalPoint(k);
      const b = orbitalPoint(Math.min(k + 0.07, 1));
      return { p: [a[0] + lerp(9, -7, u), a[1] + lerp(5.5, 9.5, u), a[2] + lerp(46, 30, u)], q: [b[0], b[1] + 1.5, b[2]], fov: lerp(50, 66, sstep(0.1, 0.6, u)), shake: 0.6 * sstep(0.12, 0.3, u) };
    },
  },
  {
    // Ends on the first shot's opening pose, so the loop has no seam
    to: DURATION,
    cam: (t, u) => {
      const e = ease(sstep(0.3, 1, u));
      return { p: mix3([96, 58, L - 150], OPENING.p, e), q: mix3([-90, 10, L + 120], OPENING.q, e), fov: lerp(42, OPENING.fov, e) };
    },
  },
];

export const CUTS = SHOTS.slice(0, -1).map((s) => s.to);

export function camera(t) {
  t = clamp(t, 0, DURATION - 1e-3);
  let from = 0;
  for (const s of SHOTS) {
    if (t < s.to) {
      const c = s.cam(t, (t - from) / (s.to - from));
      return { fov: 45, shake: 0, ...c };
    }
    from = s.to;
  }
  return null;
}

// ---- Anchors for pinned labels ------------------------------------------------
/** Points that labels and the minimap hang on. Moving ones are refreshed by `track`. */
export const anchors = {
  intent: { x: 0, y: 8.4, z: L },
  ai: { x: 0, y: 0, z: 0 },
  units: [0, 1, 2, 3, 4].map(() => ({ x: 0, y: 0, z: 0 })),
  gate1: { x: 0, y: 8.4, z: ST.gate1 },
  gate2: { x: 0, y: 8.4, z: ST.gate2 },
  gantry: ST.gantry.map((z) => ({ x: -6.5, y: 8.2, z })),
  ring: { x: 0, y: RING_H + 2.5, z: ST.ring },
  towers: [0, 1, 2, 3, 4].map((i) => ({ x: (i - 2) * DEPLOY, y: 24, z: ST.towers - 13 })),
  heli: { x: 0, y: 0, z: 0 },
  pulse: { x: 0, y: 0, z: 0 },
};
const FAR = { x: 0, y: -1e4, z: 0 };

export function track(t) {
  const put = (a, p, y) => Object.assign(a, p ? { x: p.x, y, z: p.z } : FAR);
  put(anchors.ai, basePose(AI, t), 1.5);
  anchors.units.forEach((a, i) => put(a, basePose(i, t), 1.5));
  const h = heliPose(0, t);
  Object.assign(anchors.heli, { x: h.x, y: h.y + 4, z: h.z });
  const w = world(t);
  if (w.pulse >= 0) {
    const p = orbitalPoint(w.pulse);
    Object.assign(anchors.pulse, { x: p[0], y: p[1] + 4, z: p[2] });
  } else Object.assign(anchors.pulse, FAR);
}

export const districtAt = (z) =>
  z < ST.fan0 ? 'The Lot' : z < ST.merge1 ? 'Five Streets' : z < ST.lanes1 ? 'Checkpoint One' : z < ST.ring - 90 ? 'The Expressway' : z < ST.gate2 - 40 ? 'The Interchange' : z < ST.bridge0 ? 'Checkpoint Two' : z < ST.bridge1 ? 'The Bridge' : 'Downtown';

export { laneW };
