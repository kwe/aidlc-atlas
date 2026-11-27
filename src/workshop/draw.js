// A tiny cartoon drawing kit for Canvas 2D: flat fills, chunky ink outlines.

export const INK = '#2a2433';

export const C = {
  paper: '#f6ecd7',
  cream: '#fff8e7',
  white: '#ffffff',
  red: '#e8503a',
  orange: '#f28b30',
  yellow: '#f7c843',
  mustard: '#e3a92c',
  green: '#58b368',
  darkgreen: '#3f8f58',
  teal: '#22a6a0',
  blue: '#2f9fd0',
  sky: '#a9def0',
  navy: '#3b4a8a',
  violet: '#7a5ce0',
  pink: '#f39ab9',
  brick: '#cf5d45',
  brickDark: '#a94735',
  grey: '#b9b4b0',
  steel: '#8e97a6',
  steelLight: '#cdd5df',
  dark: '#4a4458',
  wood: '#c98f57',
  woodDark: '#9c6638',
  asphalt: '#5a5566',
  earth: '#9a7358',
  earthDark: '#7d5a45',
  grass: '#7cc36a',
  hill: '#a6d884',
  hillDark: '#86c56c',
  glass: '#c4ecf6',
  skin: '#f2c9a0',
};

export const LW = 5;

export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const lerp = (a, b, t) => a + (b - a) * t;
/** 0 before a, 1 after b, linear between. */
export const seg = (t, a, b) => clamp01((t - a) / (b - a));
export const ease = {
  io: (t) => t * t * (3 - 2 * t),
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
  back: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  bounce: (t) => {
    const n = 7.5625;
    const d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
};
/** Deterministic pseudo-random in 0..1 from an integer-ish seed. */
export const rnd = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// Drawing mode lets the same part be rendered as a blueprint sketch, a
// wireframe jig or the finished article.
const S = { mode: 'normal' };
export function setMode(mode) {
  S.mode = mode;
}

export function shape(c, fill, stroke = INK, lw = LW) {
  c.lineJoin = 'round';
  c.lineCap = 'round';
  if (S.mode === 'sketch') {
    c.strokeStyle = 'rgba(255,255,255,0.95)';
    c.lineWidth = 2.6;
    c.stroke();
    return;
  }
  if (S.mode === 'wire') {
    c.strokeStyle = INK;
    c.lineWidth = 8;
    c.stroke();
    c.strokeStyle = C.orange;
    c.lineWidth = 3.6;
    c.stroke();
    return;
  }
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}

export function rr(c, x, y, w, h, r, fill, stroke, lw) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  shape(c, fill, stroke, lw);
}

export function circ(c, x, y, r, fill, stroke, lw) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  shape(c, fill, stroke, lw);
}

export function poly(c, pts, fill, stroke, lw, close = true) {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  if (close) c.closePath();
  shape(c, close ? fill : null, stroke, lw);
}

export function line(c, x1, y1, x2, y2, stroke = INK, lw = LW) {
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  shape(c, null, stroke, lw);
}

/** A limb: a coloured stroke with an ink outline. */
export function limb(c, x1, y1, x2, y2, color, w = 9) {
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  if (S.mode !== 'normal') return shape(c, null);
  c.strokeStyle = INK;
  c.lineWidth = w + 7;
  c.stroke();
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
}

export function text(c, str, x, y, size, fill = INK, align = 'center', font = 'Bungee', weight = '') {
  c.font = `${weight} ${size}px ${font}, system-ui, sans-serif`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = fill;
  c.fillText(str, x, y);
}

/** Speech bubble with a pictogram. `pop` 0..1 scales it in. */
export function bubble(c, x, y, kind, pop = 1, flip = 1) {
  if (pop <= 0.01) return;
  const k = ease.back(clamp01(pop));
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.beginPath();
  c.moveTo(-6 * flip, 2);
  c.lineTo(-16 * flip, 22);
  c.lineTo(8 * flip, 4);
  shape(c, C.white);
  rr(c, -30, -46, 60, 52, 18, C.white);
  // cover the tail join
  c.beginPath();
  c.moveTo(-9 * flip, 3.5);
  c.lineTo(9 * flip, 3.5);
  c.strokeStyle = C.white;
  c.lineWidth = 6;
  c.stroke();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (kind === 'yes') {
    c.beginPath();
    c.moveTo(-13, -20);
    c.lineTo(-4, -10);
    c.lineTo(14, -31);
    c.strokeStyle = C.green;
    c.lineWidth = 8;
    c.stroke();
  } else if (kind === 'no') {
    c.beginPath();
    c.moveTo(-11, -31);
    c.lineTo(11, -9);
    c.moveTo(11, -31);
    c.lineTo(-11, -9);
    c.strokeStyle = C.red;
    c.lineWidth = 8;
    c.stroke();
  } else if (kind === 'idea') {
    circ(c, 0, -24, 11, C.yellow, INK, 3.5);
    rr(c, -5, -14, 10, 7, 2, C.steel, INK, 3);
  } else if (kind === 'alert') {
    text(c, '!', 0, -19, 34, C.orange);
  } else if (kind === 'q') {
    text(c, '?', 0, -19, 32, C.blue);
  } else if (kind === 'heart') {
    text(c, '♥', 0, -18, 30, C.red, 'center', 'system-ui');
  }
  c.restore();
}

/** Starburst, used for sparks and stamps. */
export function burst(c, x, y, r, n, fill, rot = 0) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i / (n * 2)) * Math.PI * 2;
    const rad = i % 2 ? r * 0.45 : r;
    c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  c.closePath();
  shape(c, fill, INK, 3.5);
}

/** A conveyor belt whose top surface is at yTop. */
export function belt(c, x1, x2, yTop, offset = 0, h = 22) {
  rr(c, x1, yTop, x2 - x1, h, h / 2, C.dark);
  c.save();
  c.beginPath();
  c.roundRect(x1 + 3, yTop + 3, x2 - x1 - 6, h - 6, h / 2);
  c.clip();
  c.strokeStyle = 'rgba(255,255,255,0.28)';
  c.lineWidth = 4;
  const gap = 26;
  const o = ((offset % gap) + gap) % gap;
  c.beginPath();
  for (let x = x1 - gap + o; x < x2 + gap; x += gap) {
    c.moveTo(x, yTop + h - 3);
    c.lineTo(x + 9, yTop + 3);
  }
  c.stroke();
  c.restore();
  for (const x of [x1 + h / 2, x2 - h / 2]) circ(c, x, yTop + h / 2, h / 2 - 5, C.steelLight, INK, 3);
}

/** Two-bone IK. Returns the elbow and the reachable end point. */
export function ik(bx, by, tx, ty, l1, l2, bend = 1) {
  const dx = tx - bx;
  const dy = ty - by;
  const d = Math.min(l1 + l2 - 0.5, Math.max(Math.abs(l1 - l2) + 0.5, Math.hypot(dx, dy)));
  const a = Math.atan2(dy, dx);
  const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const ea = a + bend * Math.acos(Math.min(1, Math.max(-1, cosA)));
  return {
    ex: bx + Math.cos(ea) * l1,
    ey: by + Math.sin(ea) * l1,
    x: bx + Math.cos(a) * d,
    y: by + Math.sin(a) * d,
  };
}

/** An industrial robot arm from a mount to a target, with a tool at the tip. */
export function robotArm(c, bx, by, tx, ty, l1, l2, o = {}) {
  const { color = C.yellow, w = 11, bend = 1, tool = 'claw' } = o;
  const j = ik(bx, by, tx, ty, l1, l2, bend);
  rr(c, bx - w * 1.3, by - w * 0.7, w * 2.6, w * 1.4, 4, C.dark, INK, 3.5);
  limb(c, bx, by, j.ex, j.ey, color, w);
  limb(c, j.ex, j.ey, j.x, j.y, color, w * 0.8);
  circ(c, j.ex, j.ey, w * 0.55, C.steelLight, INK, 3);
  circ(c, bx, by, w * 0.55, C.steelLight, INK, 3);
  const a = Math.atan2(j.y - j.ey, j.x - j.ex);
  c.save();
  c.translate(j.x, j.y);
  c.rotate(a);
  if (tool === 'pencil') {
    poly(c, [[0, -3.5], [13, -3.5], [19, 0], [13, 3.5], [0, 3.5]], C.yellow, INK, 2.5);
  } else if (tool === 'weld') {
    rr(c, -1, -4.5, 13, 9, 3, C.dark, INK, 2.5);
    circ(c, 14, 0, 2.5, C.orange, INK, 2);
  } else if (tool === 'wrench') {
    rr(c, 0, -3, 12, 6, 2, C.steelLight, INK, 2.5);
    circ(c, 15, 0, 5.5, C.steelLight, INK, 2.5);
  } else {
    c.beginPath();
    c.arc(8, 0, 7, -2.2, 2.2);
    shape(c, null, INK, 4);
  }
  c.restore();
  return j;
}
