import { C, INK, rr, circ, poly, line, shape, text, setMode, seg, ease, clamp01 } from './draw.js';

// Every job is a one-off. The line re-tools for each.
export const TYPES = [
  { id: 'camper', name: 'Camper van', color: C.teal, trim: C.cream },
  { id: 'racer', name: 'Racing car', color: C.red, trim: C.white },
  { id: 'icecream', name: 'Ice-cream truck', color: C.pink, trim: C.cream },
];

// The five Units a car is split into, top lane to bottom lane.
export const UNITS = [
  { id: 'electrics', name: 'Electrics', color: C.yellow },
  { id: 'interior', name: 'Interior', color: C.wood },
  { id: 'body', name: 'Body', color: C.teal },
  { id: 'engine', name: 'Engine', color: C.orange },
  { id: 'chassis', name: 'Chassis', color: C.steel },
];

function path(c, d) {
  c.beginPath();
  for (const s of d) {
    if (s[0] === 'M') c.moveTo(s[1], s[2]);
    else if (s[0] === 'L') c.lineTo(s[1], s[2]);
    else if (s[0] === 'Q') c.quadraticCurveTo(s[1], s[2], s[3], s[4]);
  }
  c.closePath();
}

/** The body shell alone, in car coordinates (origin on the ground, mid-car). */
export function bodyShell(c, type, driver = null) {
  const t = type;
  if (t.id === 'racer') {
    path(c, [['M', -128, -40], ['L', -131, -68], ['L', -108, -71], ['L', -58, -75], ['Q', -38, -110, 2, -105], ['Q', 32, -102, 46, -77], ['L', 110, -64], ['Q', 136, -58, 136, -40]]);
    shape(c, t.color);
    path(c, [['M', -34, -79], ['Q', -22, -100, 1, -97], ['Q', 22, -95, 33, -79]]);
    shape(c, C.glass, INK, 4);
    if (driver) {
      circ(c, -2, -88, 11, driver, INK, 3);
    }
    line(c, -116, -71, -116, -94, INK, 5);
    rr(c, -136, -101, 40, 10, 4, t.trim);
    circ(c, 78, -57, 14, t.trim, INK, 3.5);
    text(c, '7', 78, -56, 17, INK);
    line(c, -100, -52, 20, -52, t.trim, 5);
  } else if (t.id === 'icecream') {
    rr(c, -128, -138, 172, 98, 10, t.trim);
    c.save();
    c.beginPath();
    c.roundRect(-128, -138, 172, 98, 10);
    c.clip();
    c.fillStyle = t.color;
    c.fillRect(-130, -72, 176, 34);
    c.restore();
    rr(c, -128, -138, 172, 98, 10, null);
    path(c, [['M', 44, -40], ['L', 44, -114], ['L', 84, -114], ['Q', 100, -112, 108, -92], ['L', 118, -74], ['Q', 132, -70, 132, -56], ['L', 132, -40]]);
    shape(c, t.color);
    poly(c, [[54, -104], [84, -104], [100, -78], [54, -78]], C.glass, INK, 4);
    if (driver) circ(c, 72, -86, 10, driver, INK, 3);
    rr(c, -106, -122, 82, 40, 6, C.glass, INK, 4);
    // awning
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.arc(-103 + i * 15.2, -122, 7.6, 0, Math.PI);
      c.closePath();
      shape(c, i % 2 ? t.trim : C.red, INK, 3);
    }
    // the cone on the roof
    poly(c, [[-67, -176], [-41, -176], [-54, -138]], C.wood, INK, 4);
    circ(c, -54, -180, 14, t.color, INK, 4);
    circ(c, -54, -198, 10, C.cream, INK, 4);
    circ(c, -54, -210, 4.5, C.red, INK, 3);
  } else {
    path(c, [['M', -126, -40], ['L', -126, -104], ['Q', -126, -130, -100, -130], ['L', 62, -130], ['Q', 84, -130, 96, -106], ['L', 110, -80], ['L', 124, -74], ['Q', 132, -72, 132, -60], ['L', 132, -40]]);
    shape(c, t.color);
    path(c, [['M', -126, -92], ['L', -126, -104], ['Q', -126, -130, -100, -130], ['L', 62, -130], ['Q', 84, -130, 96, -106], ['L', 103, -92]]);
    shape(c, t.trim);
    rr(c, -108, -119, 44, 26, 7, C.glass, INK, 4);
    rr(c, -54, -119, 44, 26, 7, C.glass, INK, 4);
    poly(c, [[4, -119], [58, -119], [82, -93], [4, -93]], C.glass, INK, 4);
    if (driver) circ(c, 36, -104, 10, driver, INK, 3);
    line(c, -2, -90, -2, -44, INK, 3.5);
    rr(c, 6, -80, 13, 5, 2.5, INK, null);
    rr(c, -92, -140, 110, 10, 5, t.trim);
  }
}

function wheel(c, x, rot) {
  circ(c, x, -26, 26, C.dark);
  circ(c, x, -26, 12, C.steelLight, INK, 4);
  c.save();
  c.translate(x, -26);
  c.rotate(rot);
  line(c, -9, 0, 9, 0, INK, 3);
  line(c, 0, -9, 0, 9, INK, 3);
  c.restore();
}

/**
 * A whole car, or as much of one as has been assembled so far.
 * parts: { chassis, engine, interior, body, electrics } each truthy when fitted.
 */
export function car(c, x, y, type, o = {}) {
  const { s = 1, f = 1, parts = null, wheelRot = 0, lights = false, driver = null, bounce = 0, squash = 1 } = o;
  const has = (k) => !parts || parts[k];
  c.save();
  c.translate(x, y);
  c.scale(s * f, s * squash);
  c.translate(0, -bounce);
  if (has('engine')) {
    rr(c, 54, -80, 56, 36, 7, C.orange);
    for (let i = 0; i < 3; i++) rr(c, 60 + i * 16, -90, 11, 13, 3, C.steelLight, INK, 3.5);
  }
  if (has('interior')) {
    rr(c, -64, -92, 24, 46, 8, C.wood);
    rr(c, -14, -92, 24, 46, 8, C.wood);
    circ(c, 34, -74, 10, null, INK, 4.5);
    line(c, 34, -64, 40, -48, INK, 4.5);
  }
  if (has('chassis')) rr(c, -124, -48, 250, 18, 8, C.steel);
  if (has('body')) bodyShell(c, type, driver);
  if (has('chassis')) {
    wheel(c, -78, wheelRot);
    wheel(c, 78, wheelRot);
  }
  if (has('electrics')) {
    const fy = type.id === 'racer' ? -56 : -62;
    if (lights) {
      c.fillStyle = 'rgba(255, 233, 130, 0.5)';
      c.beginPath();
      c.moveTo(132, fy);
      c.lineTo(250, fy - 34);
      c.lineTo(250, fy + 40);
      c.closePath();
      c.fill();
    }
    circ(c, 129, fy, 8, lights ? C.yellow : C.cream, INK, 3.5);
    rr(c, -133, fy - 6, 8, 13, 3, C.red, INK, 3);
    const ax = type.id === 'racer' ? -70 : type.id === 'icecream' ? 20 : -112;
    const ay = type.id === 'racer' ? -75 : type.id === 'icecream' ? -138 : -130;
    line(c, ax, ay, ax - 8, ay - 34, INK, 3.5);
    circ(c, ax - 8, ay - 36, 4.5, C.red, INK, 2.5);
  }
  c.restore();
}

/** Where the antenna tip is, in world space, for telemetry. */
export function antennaTip(x, y, type, s = 1, f = 1) {
  const ax = type.id === 'racer' ? -78 : type.id === 'icecream' ? 12 : -120;
  const ay = type.id === 'racer' ? -111 : type.id === 'icecream' ? -174 : -166;
  return { x: x + ax * s * f, y: y + ay * s };
}

// --- Parts as they travel down the lanes -------------------------------------
// Each is drawn in a 96 x 60 box, origin at the bottom centre.

function icon(c, unit, type) {
  if (unit.id === 'chassis') {
    rr(c, -44, -30, 88, 11, 5, C.steel, INK, 4);
    for (const x of [-26, 26]) {
      circ(c, x, -15, 14, C.dark, INK, 4);
      circ(c, x, -15, 5, C.steelLight, INK, 3);
    }
  } else if (unit.id === 'engine') {
    line(c, 24, -28, 40, -28, INK, 6);
    line(c, 40, -28, 40, -8, INK, 6);
    rr(c, -24, -42, 50, 36, 7, C.orange, INK, 4);
    for (let i = 0; i < 3; i++) rr(c, -18 + i * 14, -52, 10, 12, 3, C.steelLight, INK, 3.5);
    circ(c, -32, -22, 11, C.steelLight, INK, 4);
    circ(c, -32, -22, 3, INK, null);
  } else if (unit.id === 'body') {
    c.save();
    c.translate(0, -2);
    c.scale(0.33, 0.33);
    c.translate(0, 38);
    bodyScaled(c, type);
    c.restore();
  } else if (unit.id === 'interior') {
    for (const x of [-38, -4]) {
      rr(c, x, -50, 20, 34, 7, C.wood, INK, 4);
      rr(c, x, -20, 30, 12, 5, C.woodDark, INK, 4);
    }
    circ(c, 36, -38, 10, null, INK, 4.5);
    line(c, 36, -28, 36, -8, INK, 4.5);
  } else {
    rr(c, -42, -36, 40, 30, 6, C.yellow, INK, 4);
    rr(c, -36, -43, 9, 8, 2, C.steel, INK, 3);
    rr(c, -17, -43, 9, 8, 2, C.steel, INK, 3);
    poly(c, [[-2, -22], [8, -22], [12, -30], [18, -14], [22, -22]], null, INK, 3.5, false);
    circ(c, 32, -36, 13, C.cream, INK, 4);
    rr(c, 26, -24, 12, 9, 3, C.steel, INK, 3.5);
  }
}

// The shell is drawn at a third of its size, so its outlines are thickened to match.
function bodyScaled(c, type) {
  const stroke = c.stroke.bind(c);
  c.stroke = () => {
    c.lineWidth *= 2.6;
    stroke();
  };
  bodyShell(c, type);
  delete c.stroke;
}

function crate(c, unit) {
  rr(c, -48, -60, 96, 60, 6, C.wood, INK, 4.5);
  line(c, -48, -41, 48, -41, C.woodDark, 3);
  line(c, -48, -19, 48, -19, C.woodDark, 3);
  rr(c, -40, -46, 80, 24, 5, C.cream, INK, 3.5);
  rr(c, -40, -46, 11, 24, 4, unit.color, INK, 3.5);
  text(c, unit.name.toUpperCase(), 6, -33.5, 10.5, INK);
}

function stage(c, unit, type, n) {
  if (n === 0) return crate(c, unit);
  if (n === 1) {
    rr(c, -50, -62, 100, 62, 5, '#2f6fb0', INK, 4.5);
    c.strokeStyle = 'rgba(255,255,255,0.22)';
    c.lineWidth = 1.5;
    c.beginPath();
    for (let gx = -38; gx < 50; gx += 12) {
      c.moveTo(gx, -60);
      c.lineTo(gx, -2);
    }
    for (let gy = -50; gy < 0; gy += 12) {
      c.moveTo(-48, gy);
      c.lineTo(48, gy);
    }
    c.stroke();
    return;
  }
  if (n === 2) {
    setMode('wire');
    icon(c, unit, type);
    setMode('normal');
    return;
  }
  icon(c, unit, type);
  if (n === 4) {
    circ(c, 38, -54, 12, C.green, INK, 3.5);
    c.beginPath();
    c.moveTo(32, -54);
    c.lineTo(36.5, -49.5);
    c.lineTo(44.5, -59);
    c.strokeStyle = C.white;
    c.lineWidth = 3.6;
    c.lineCap = 'round';
    c.stroke();
  }
}

/**
 * A lane item part-way between two stages.
 * 0 crate, 1 blueprint sketch, 2 wireframe jig, 3 built, 4 tested.
 */
export function drawItem(c, unit, type, x, yTop, from, to, prog = 1, time = 0) {
  c.save();
  c.translate(x, yTop);
  const p = clamp01(prog);
  const wipe = (a, b, fn) => {
    const k = seg(p, a, b);
    if (k <= 0) return;
    c.save();
    c.beginPath();
    c.rect(-56, -70, 112 * k, 80);
    c.clip();
    fn();
    c.restore();
  };
  const fade = (alpha, fn) => {
    if (alpha <= 0.01) return;
    c.save();
    c.globalAlpha *= alpha;
    fn();
    c.restore();
  };
  const sketchLines = () => {
    setMode('sketch');
    icon(c, unit, type);
    setMode('normal');
  };

  if (to === from || p >= 1) {
    stage(c, unit, type, to);
    if (to === 1) sketchLines();
  } else if (to === 1) {
    fade(1 - seg(p, 0, 0.22), () => stage(c, unit, type, 0));
    const k = ease.back(seg(p, 0.08, 0.3));
    c.save();
    c.scale(1, k);
    stage(c, unit, type, 1);
    c.restore();
    wipe(0.3, 1, sketchLines);
  } else if (to === 2) {
    fade(1 - seg(p, 0.55, 1), () => {
      stage(c, unit, type, 1);
      sketchLines();
    });
    wipe(0, 0.92, () => stage(c, unit, type, 2));
  } else if (to === 3) {
    fade(1 - seg(p, 0.75, 1), () => stage(c, unit, type, 2));
    wipe(0, 0.95, () => stage(c, unit, type, 3));
  } else if (to === 4) {
    const shake = p > 0.08 && p < 0.8 ? Math.sin(time * 46) * 2.2 : 0;
    c.translate(shake, 0);
    stage(c, unit, type, p > 0.86 ? 4 : 3);
  }
  c.restore();
}

/** A finished part with no badge, for the moment it is fitted to the car. */
export function drawPart(c, unit, type, x, y, s = 1, rot = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(s, s);
  icon(c, unit, type);
  c.restore();
}
