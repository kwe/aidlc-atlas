// The choreography: where everything is at timeline time t.
// Pure functions of t, so the timeline can be scrubbed to any moment.

import { seg, ease, lerp, clamp01 } from './draw.js';

export const DURATION = 96;
export const G = 800; // ground level

// Landmarks along the building, left to right
export const X = {
  wall: 1400, // front wall with the order hatch
  table: 2150,
  studioEnd: 2950,
  gate1: 3700,
  lift: 3945,
  hall0: 3880,
  laneEnd: 5612,
  hall1: 5700,
  car: 6090, // where the car comes together
  inspect: 6330,
  door: 6650, // roller door in the end wall
  tower: 8050,
  rampR0: 8400,
  rampR1: 9600,
  rampL0: -900,
  rampL1: 300,
  park: 620,
};

export const BELT_Y = 778; // top surface of the floor belt
export const LANE_Y = [218, 358, 498, 638, 778]; // belt tops, top lane first
export const SX = [4170, 4530, 4890, 5250]; // the four stations every Unit passes
export const WORK = 2.3; // seconds a Bolt takes at a station
export const HOP = 0.9;

const sm = (a, b, x) => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
// The loop road rides the crest of the hill behind the works. The hill is low
// at either end, so there is sky over the street, and humps up behind the
// tall hall so the road stays in view above its roof.
export const hillRoadY = (x) =>
  215 - 125 * sm(1000, 1700, x) * (1 - sm(6500, 7100, x)) - 245 * sm(3250, 3950, x) * (1 - sm(5650, 6350, x)) + 16 * Math.sin(x / 400) + 9 * Math.sin(x / 170 + 1);

/** When item k (0 = lead crate) starts work at station j. */
export const stationStart = (k, j) => 41.4 + k + (WORK + HOP) * j;

export function boltsDone(t) {
  let n = 0;
  for (let k = 0; k < 5; k++) for (let j = 0; j < 4; j++) if (t >= stationStart(k, j) + WORK) n++;
  return n;
}

const crateX0 = (k) => 3300 - k * 135;

// When each Unit is fitted to the car, by lane index (0 electrics .. 4 chassis)
export const FIT = [
  { from: 61.6, to: 62.2 },
  { from: 59.7, to: 60.6 },
  { from: 60.5, to: 61.7 },
  { from: 59.0, to: 59.9 },
  { from: 58.0, to: 59.0 },
];

/**
 * A Unit on its way from crate to finished part. k is its place in the line of
 * crates (0 leads); its lane is 4 - k.
 */
export function itemState(k, t) {
  const lane = 4 - k;
  const ly = LANE_Y[lane];
  const born = 26.3 + lane * 0.15;
  if (t < born) return null;
  if (t >= FIT[lane].from) return null;
  const pop = ease.back(seg(t, born, born + 0.4));
  const xGate = crateX0(k) + 340;
  if (t < 30.3) return { x: crateX0(k), y: BELT_Y, from: 0, to: 0, p: 1, pop, lane };
  const depart = 39.6 + 0.45 * k;
  if (t < depart) return { x: lerp(crateX0(k), xGate, ease.io(seg(t, 30.3, 35.5))), y: BELT_Y, from: 0, to: 0, p: 1, pop: 1, lane };
  const arrive = depart + (X.lift - xGate) / 500;
  if (t < arrive) return { x: lerp(xGate, X.lift, seg(t, depart, arrive)), y: BELT_Y, from: 0, to: 0, p: 1, pop: 1, lane };
  const risen = arrive + (BELT_Y - ly) / 350;
  if (t < risen) return { x: X.lift, y: lerp(BELT_Y, ly, ease.io(seg(t, arrive, risen))), from: 0, to: 0, p: 1, pop: 1, lane, lifting: true };
  const s0 = stationStart(k, 0);
  if (t < s0) return { x: lerp(X.lift, SX[0], ease.io(seg(t, risen, s0))), y: ly, from: 0, to: 0, p: 1, pop: 1, lane };
  for (let j = 0; j < 4; j++) {
    const a = stationStart(k, j);
    if (t < a + WORK) return { x: SX[j], y: ly, from: j, to: j + 1, p: seg(t, a, a + WORK), pop: 1, lane, station: j };
    const nextX = j < 3 ? SX[j + 1] : X.laneEnd;
    if (t < a + WORK + HOP) return { x: lerp(SX[j], nextX, ease.io(seg(t, a + WORK, a + WORK + HOP))), y: ly, from: j + 1, to: j + 1, p: 1, pop: 1, lane, hop: true };
  }
  return { x: X.laneEnd, y: ly, from: 4, to: 4, p: 1, pop: 1, lane };
}

/** Which station of lane k is busy, and how far through. */
export function stationWork(k, j, t) {
  const a = stationStart(k, j);
  return t >= a && t < a + WORK ? seg(t, a, a + WORK) : -1;
}

/** The car once it exists: assembly bay, inspection, road, hill loop, parked. */
export function carState(t) {
  const parts = { chassis: t >= FIT[4].to, engine: t >= FIT[3].to, interior: t >= FIT[1].to, body: t >= FIT[2].to, electrics: t >= FIT[0].to };
  if (t < FIT[4].from) return null;
  const base = { parts, s: 1, f: 1, y: G, moving: 0 };
  if (t < 64.6) return { ...base, x: X.car };
  if (t < 66.0) {
    const u = ease.io(seg(t, 64.6, 66.0));
    return { ...base, x: lerp(X.car, X.inspect, u), moving: 1, dist: (X.inspect - X.car) * u };
  }
  if (t < 68.6) return { ...base, x: X.inspect, dist: X.inspect - X.car };
  const d0 = X.inspect - X.car;
  if (t < 79.5) {
    const u = seg(t, 68.6, 79.5);
    const e = u < 0.2 ? (u * u) / 0.36 : (u - 0.1) / 0.9; // ease away from rest, then cruise
    const x = lerp(X.inspect, X.rampR0, e);
    return { ...base, x, moving: 1, dist: d0 + x - X.inspect, driver: true };
  }
  const d1 = d0 + X.rampR0 - X.inspect;
  if (t < 83.6) {
    const u = seg(t, 79.5, 83.6);
    const x = lerp(X.rampR0, X.rampR1, u);
    return { ...base, x, y: lerp(G, hillRoadY(X.rampR1), ease.io(u)), s: lerp(1, 0.55, u), moving: 1, dist: d1 + u * 1200, driver: true };
  }
  if (t < 84.3) {
    const u = seg(t, 83.6, 84.3);
    return { ...base, x: X.rampR1, y: hillRoadY(X.rampR1), s: 0.55, f: Math.cos(u * Math.PI) >= 0 ? 1 : -1, squash: 1, turn: Math.abs(Math.cos(u * Math.PI)), driver: true, dist: d1 + 1200 };
  }
  if (t < 92.0) {
    const u = seg(t, 84.3, 92.0);
    const x = lerp(X.rampR1, X.rampL0, u);
    return { ...base, x, y: hillRoadY(x), s: 0.55, f: -1, moving: 1, dist: d1 + 1200 + u * 10500, driver: true };
  }
  if (t < 92.4) {
    const u = seg(t, 92.0, 92.4);
    return { ...base, x: X.rampL0, y: hillRoadY(X.rampL0), s: 0.55, f: Math.cos(u * Math.PI) >= 0 ? -1 : 1, turn: Math.abs(Math.cos(u * Math.PI)), driver: true, dist: 0 };
  }
  if (t < 93.8) {
    const u = seg(t, 92.4, 93.8);
    const x = lerp(X.rampL0, X.rampL1, u);
    return { ...base, x, y: lerp(hillRoadY(X.rampL0), G, ease.io(u)), s: lerp(0.55, 1, u), moving: 1, dist: u * 1300, driver: true };
  }
  const u = ease.out(seg(t, 93.8, 94.4));
  return { ...base, x: lerp(X.rampL1, X.park, u), moving: t < 94.4 ? 1 : 0, dist: 1300 + u * 320, driver: t < 94.5 };
}

/** The customer outside the hatch. */
export function customerState(t) {
  if (t >= 60 && t < 94.4) return null;
  if (t >= 94.4) {
    const u = seg(t, 94.5, 95.9);
    return { x: lerp(X.park + 70, 1180, ease.io(u)), walking: u > 0 && u < 1, hasNapkin: t >= 95.6, pose: 'carry', catching: seg(t, 95.2, 95.6) };
  }
  if (t < 3) return { x: 1180, hasNapkin: true, pose: 'carry' };
  if (t < 6.4) {
    const u = seg(t, 3, 6.4);
    return { x: lerp(1180, 1300, ease.io(u)), walking: true, hasNapkin: true, pose: 'carry' };
  }
  if (t < 9.6) return { x: 1300, hasNapkin: true, pose: 'show', lift: ease.back(seg(t, 6.4, 7.2)) };
  if (t < 10.5) return { x: 1300, hasNapkin: true, pose: 'give', give: ease.io(seg(t, 9.6, 10.5)) };
  return { x: 1300, hasNapkin: false, pose: 'wait' };
}

// The pneumatic tube from the hatch to the studio table
export const TUBE = [
  [1404, 650],
  [1470, 640],
  [1540, 600],
  [1540, 352],
  [1570, 330],
  [2120, 330],
  [2150, 360],
  [2150, 640],
];

function alongPolyline(pts, u) {
  let total = 0;
  const len = [];
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    len.push(l);
    total += l;
  }
  let d = clamp01(u) * total;
  for (let i = 0; i < len.length; i++) {
    if (d <= len[i] || i === len.length - 1) {
      const k = len[i] ? Math.min(1, d / len[i]) : 0;
      return {
        x: lerp(pts[i][0], pts[i + 1][0], k),
        y: lerp(pts[i][1], pts[i + 1][1], k),
        a: Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]),
      };
    }
    d -= len[i];
  }
}

/** The napkin after it has been handed over: through the tube, onto the table. */
export function napkinInTube(t) {
  if (t < 10.5) return null;
  if (t < 14.4) return { ...alongPolyline(TUBE, ease.io(seg(t, 10.5, 14.4))), inTube: true };
  if (t < 27.5) return { x: X.table, y: 676, a: 0.12, onTable: true };
  return null;
}

/** Feedback: the paper plane from the tower back to the hatch. */
export function planeState(t) {
  if (t < 84 || t >= 95.6) return null;
  const xs = [
    [84, 7950],
    [86.5, 7300],
    [93, 1900],
    [95.6, 1196],
  ];
  const ys = [
    [84, 310],
    [86.5, -90],
    [89.6, -300],
    [93, -40],
    [94.5, 300],
    [95.6, 662],
  ];
  const at = (keys) => {
    for (let i = 0; i < keys.length - 1; i++) {
      if (t <= keys[i + 1][0]) return lerp(keys[i][1], keys[i + 1][1], ease.io(seg(t, keys[i][0], keys[i + 1][0])));
    }
    return keys[keys.length - 1][1];
  };
  const x = at(xs);
  const mid = seg(t, 86.5, 87.5) * (1 - seg(t, 92, 93));
  const y = at(ys) + Math.sin(x / 240) * 26 * mid;
  return { x, y };
}

/** The factory's own clock: hours since the job came in. Bolts take hours, not weeks. */
export function factoryHours(t) {
  const keys = [
    [0, 7.5],
    [6, 8],
    [39.4, 12],
    [41.4, 13],
    [58.2, 61],
    [67.8, 64],
    [96, 79.5],
  ];
  for (let i = 0; i < keys.length - 1; i++) {
    if (t <= keys[i + 1][0]) return lerp(keys[i][1], keys[i + 1][1], seg(t, keys[i][0], keys[i + 1][0]));
  }
  return keys[keys.length - 1][1];
}

export function clockText(t) {
  const h = factoryHours(t);
  const day = Math.floor(h / 24) + 1;
  const hh = Math.floor(h % 24);
  const mm = Math.floor(((h % 1) * 60) / 10) * 10;
  return `Day ${day} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// --- Camera -------------------------------------------------------------------
// [t, centre x, centre y, zoom]. Ends where it starts, so the loop is seamless.
const CAM = [
  [0, 860, 430, 0.9],
  [6, 1060, 480, 1.02],
  [9, 1200, 560, 1.4],
  [12, 1560, 480, 1.22],
  [15.5, 2060, 520, 1.14],
  [25, 2120, 510, 1.16],
  [28.5, 2760, 545, 1.12],
  [33, 3200, 560, 1.16],
  [36, 3620, 560, 1.3],
  [39.6, 3700, 560, 1.3],
  [42.5, 4330, 408, 0.96],
  [49, 4480, 408, 0.96],
  [56, 4640, 408, 0.98],
  [59, 5960, 560, 1.16],
  [64, 6060, 580, 1.2],
  [67.5, 6400, 580, 1.2],
  [70, 6400, 565, 1.14],
  [72, 6660, 540, 1.05],
  [74, 7080, 520, 1.0],
  [76, 7480, 490, 0.98],
  [78, 7860, 440, 0.95],
  [84, 7960, 400, 1.04],
  [86.2, 7500, 170, 0.84],
  [89.5, 4700, 90, 0.8],
  [93, 1650, 260, 0.84],
  [96, 860, 430, 0.9],
];

function pchip(xs, ys) {
  const n = xs.length;
  const h = [];
  const d = [];
  for (let i = 0; i < n - 1; i++) {
    h.push(xs[i + 1] - xs[i]);
    d.push((ys[i + 1] - ys[i]) / h[i]);
  }
  const m = new Array(n).fill(0); // zero slope at both ends: rest, and a clean loop
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] > 0) {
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

const camT = CAM.map((k) => k[0]);
const camX = pchip(camT, CAM.map((k) => k[1]));
const camY = pchip(camT, CAM.map((k) => k[2]));
const camZ = pchip(camT, CAM.map((k) => k[3]));

export function cameraAt(t) {
  return { x: camX(t), y: camY(t), zoom: camZ(t) };
}
