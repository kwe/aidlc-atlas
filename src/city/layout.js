// Where everything in the city is. The job runs along +Z: the lot where it
// starts sits at low z, downtown at high z. `laneW` is mirrored in GLSL
// (world/shared.js), so roads, cars, lamps and buildings all agree.

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export const COLORS = {
  inception: '#3fdcff',
  construction: '#ff9438',
  operations: '#9a7dff',
  mint: '#5cffc0',
  human: '#fff0d6',
};

/** One colour per Unit: its car's underglow, its route line, its street, its tower. */
export const UNIT_COLORS = ['#ff4a78', '#ffab2e', '#e8ff3a', '#3d8bff', '#b56bff'];

export const ST = {
  lot: -1000, // the Intent
  fan0: -930, // five routes leave the lot together...
  fan1: -800, // ...and take a street each
  merge0: -560,
  merge1: -450,
  gate1: -400, // toll plaza: the first human validation
  lanes0: -385,
  lanes1: -330, // five expressway lanes from here
  gantry: [100, 210, 320, 430], // domain design, logical design, code, tests
  ring: 640, // the interchange where the crew regroups
  gate2: 800, // second validation, at the foot of the bridge
  bridge0: 830,
  bridge1: 1050,
  deploy0: 1140,
  deploy1: 1230,
  stop: 1262, // where each Unit parks outside its tower
  towers: 1300,
  spire: 1430,
};

// Lamp posts line the expressway and the bridge between these stations.
export const LAMP_Z0 = -320;
export const LAMP_Z1 = 1100;
export const LOT_R = 13; // radius of the horseshoe the crew parks in

export const LANE = 3.8; // expressway lane width
export const SPREAD = 48; // one city block between the Unit streets
export const TOLL = 7.5; // booth spacing at the plazas
export const DEPLOY = 30; // spacing of the deployment towers
export const GRID_X = SPREAD; // avenue spacing: the Unit streets are avenues
export const GRID_Z = 80; // cross-street spacing
export const RING_R = 62; // radius of the interchange ring
export const RING_H = 13; // height of its deck

/** Spacing between neighbouring Unit lanes at station z. */
export function laneW(z) {
  const a = sstep(ST.fan0, ST.fan1, z);
  const b = sstep(ST.merge0, ST.merge1, z);
  const c = sstep(ST.lanes0, ST.lanes1, z);
  const d = sstep(ST.deploy0, ST.deploy1, z);
  return LANE + (SPREAD - LANE) * a * (1 - b) + (TOLL - LANE) * b * (1 - c) + (DEPLOY - LANE) * d;
}

/** Centre of Unit lane i (0..4) at station z. */
export const laneX = (i, z) => (i - 2) * laneW(z);

/** Lamp posts along the route: [x, z, colour index] with 0 cool, 1 sodium, 2 violet. */
export function lampPosts() {
  const out = [];
  // Expressway and bridge: both sides, every 40 m
  for (let z = LAMP_Z0; z <= LAMP_Z1; z += 40) {
    if (Math.abs(z - ST.gate2) < 30) continue;
    const kind = z > ST.gate2 ? 2 : 1;
    out.push([-12.6, z, kind], [12.6, z, kind]);
  }
  // Unit streets: alternating sides, every 40 m
  for (let i = 0; i < 5; i++) {
    for (let z = -760; z <= -600; z += 40) {
      const side = ((z / 40) & 1) === 0 ? 1 : -1;
      out.push([(i - 2) * SPREAD + side * 4.6, z, 0]);
    }
  }
  return out;
}
