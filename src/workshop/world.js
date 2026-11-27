// Scenery: sky, hills, roads and the cutaway building. Nothing here moves with
// the story except smoke and clouds; the action lives in acts.js.

import { C, INK, rr, circ, poly, line, shape, text, belt, lerp, ease, rnd } from './draw.js';
import { G, X, LANE_Y, SX, BELT_Y, hillRoadY } from './script.js';

const ROOF = '#3d4c8c';
const ROOF_LIGHT = '#5567ad';

export function drawSky(c, W, H, cam, scale, time) {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#8fd3ee');
  g.addColorStop(0.55, '#cfeef2');
  g.addColorStop(1, '#fdf1cf');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);

  // Sun with slowly turning rays
  const sx = W * 0.82;
  const sy = H * 0.2 - (cam.y - 470) * scale * 0.08;
  const r = Math.min(W, H) * 0.075;
  c.save();
  c.translate(sx, sy);
  c.rotate(time * 0.05);
  c.fillStyle = 'rgba(255, 244, 190, 0.55)';
  for (let i = 0; i < 12; i++) {
    c.rotate(Math.PI / 6);
    c.beginPath();
    c.moveTo(r * 1.25, -r * 0.16);
    c.lineTo(r * 2.1, 0);
    c.lineTo(r * 1.25, r * 0.16);
    c.closePath();
    c.fill();
  }
  c.restore();
  c.lineWidth = Math.max(2, r * 0.07);
  circ(c, sx, sy, r, '#ffe07a', INK, c.lineWidth);

  // Far mountains, moving at a third of the camera's speed
  const mx = -cam.x * scale * 0.3;
  const base = H * 0.5 - (cam.y - 470) * scale * 0.3 + 380 * scale * 0.3;
  c.fillStyle = '#b9d5e6';
  c.beginPath();
  c.moveTo(0, H);
  const step = 260 * scale;
  const first = Math.floor(-mx / step) - 1;
  for (let i = first; i < first + W / step + 3; i++) {
    const px = mx + i * step;
    const ph = (0.35 + rnd(i) * 0.65) * 300 * scale;
    c.lineTo(px, base);
    c.lineTo(px + step * 0.5, base - ph);
  }
  c.lineTo(W, base);
  c.lineTo(W, H);
  c.closePath();
  c.fill();

  // Clouds
  for (let i = 0; i < 9; i++) {
    const span = W + 500;
    const px = ((i * 397 + time * (6 + (i % 3) * 3) - cam.x * scale * 0.18) % span + span) % span - 250;
    const py = H * (0.08 + rnd(i + 3) * 0.3) - (cam.y - 470) * scale * 0.18;
    const s = (0.7 + rnd(i + 9) * 0.7) * Math.min(W, H) * 0.0011;
    cloud(c, px, py, s);
  }
}

function cloud(c, x, y, s) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.beginPath();
  c.arc(-46, 6, 30, Math.PI * 0.5, Math.PI * 1.5);
  c.arc(-14, -20, 38, Math.PI, Math.PI * 1.85);
  c.arc(34, -8, 30, Math.PI * 1.3, Math.PI * 0.5);
  c.closePath();
  shape(c, C.white, INK, 4);
  c.restore();
}

export function tree(c, x, y, s = 1, tone = C.green) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  rr(c, -9, -74, 18, 76, 5, C.woodDark);
  circ(c, 0, -112, 54, tone);
  circ(c, -22, -122, 9, 'rgba(255,255,255,0.28)', null);
  line(c, -12, -80, -30, -100, INK, 4);
  c.restore();
}

const hillTop = (x) => {
  if (x < X.rampL0) return hillRoadY(X.rampL0) - 12 + (X.rampL0 - x) * 0.75;
  if (x > X.rampR1) return hillRoadY(X.rampR1) - 12 + (x - X.rampR1) * 0.75;
  return hillRoadY(x) - 12;
};

function ramp(c, x0, x1, yHill, downToRight) {
  const N = 26;
  const top = [];
  const bot = [];
  const mid = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const k = downToRight ? u : 1 - u; // 0 on the hill, 1 on the street
    const x = lerp(x0, x1, u);
    const y = lerp(yHill + 6, G + 20, ease.io(k));
    const w = lerp(16, 30, k);
    top.push([x, y - w]);
    bot.unshift([x, y + w]);
    mid.push([x, y]);
  }
  poly(c, [...top, ...bot], C.asphalt, INK, 5);
  c.setLineDash([22, 22]);
  poly(c, mid, null, C.cream, 4, false);
  c.setLineDash([]);
}

/** Everything behind the building: hills, the loop road over them, the ramps. */
export function drawHills(c, view, time) {
  const x0 = Math.floor(view.x0 / 40) * 40 - 40;
  const x1 = view.x1 + 80;
  // back hill
  c.beginPath();
  c.moveTo(x0, G + 40);
  for (let x = x0; x <= x1; x += 40) c.lineTo(x, hillTop(x));
  c.lineTo(x1, G + 40);
  c.closePath();
  shape(c, C.hill, INK, 5);
  // a nearer fold of hill for depth
  c.beginPath();
  c.moveTo(x0, G + 40);
  for (let x = x0; x <= x1; x += 40) c.lineTo(x, 520 + 60 * Math.sin(x / 520 + 2) + 34 * Math.sin(x / 190));
  c.lineTo(x1, G + 40);
  c.closePath();
  shape(c, C.hillDark, INK, 5);

  // trees along the crest
  for (let i = Math.floor(x0 / 310); i <= Math.ceil(x1 / 310); i++) {
    const tx = i * 310 + rnd(i) * 150;
    if (tx > X.rampL0 && tx < X.rampR1) tree(c, tx, hillRoadY(tx) - 8, 0.42 + rnd(i + 5) * 0.14, rnd(i + 2) > 0.5 ? C.green : C.darkgreen);
  }

  // the loop road along the crest
  const a = Math.max(x0, X.rampL0);
  const b = Math.min(x1, X.rampR1);
  if (b > a) {
    const pts = [];
    for (let x = a; x <= b + 1; x += 40) pts.push([Math.min(x, b), hillRoadY(Math.min(x, b)) + 6]);
    poly(c, pts, null, INK, 38, false);
    poly(c, pts, null, C.asphalt, 28, false);
    c.setLineDash([20, 20]);
    poly(c, pts, null, C.cream, 3.5, false);
    c.setLineDash([]);
  }
  if (view.x0 < X.rampL1 + 100) ramp(c, X.rampL0, X.rampL1, hillRoadY(X.rampL0), true);
  if (view.x1 > X.rampR0 - 100) ramp(c, X.rampR0, X.rampR1, hillRoadY(X.rampR1), false);

  // mid-hill bushes
  for (let i = Math.floor(x0 / 420); i <= Math.ceil(x1 / 420); i++) {
    const bx = i * 420 + rnd(i + 20) * 260;
    if (bx > 500 && bx < 8200) {
      const by = 520 + 60 * Math.sin(bx / 520 + 2) + 34 * Math.sin(bx / 190) + 40;
      circ(c, bx, by, 26, C.green, INK, 4);
      circ(c, bx + 30, by + 8, 19, C.darkgreen, INK, 4);
    }
  }
}

export function drawGround(c, view) {
  const x0 = view.x0 - 20;
  const w = view.x1 - view.x0 + 40;
  c.fillStyle = C.earth;
  c.fillRect(x0, G, w, 900);
  // dots in the earth
  c.fillStyle = C.earthDark;
  for (let i = Math.floor(x0 / 90); i < (x0 + w) / 90; i++) {
    c.beginPath();
    c.arc(i * 90 + rnd(i) * 60, G + 70 + rnd(i + 7) * 200, 5 + rnd(i + 3) * 6, 0, 7);
    c.fill();
  }
  // street
  rr(c, x0, G, w, 40, 0, C.asphalt, null);
  line(c, x0, G, x0 + w, G, INK, 5);
  line(c, x0, G + 40, x0 + w, G + 40, INK, 5);
  c.setLineDash([34, 30]);
  line(c, Math.floor(x0 / 64) * 64, G + 20, x0 + w, G + 20, C.cream, 5);
  c.setLineDash([]);
  // factory floor slab
  const a = Math.max(x0, X.wall - 24);
  const b = Math.min(x0 + w, X.door + 26);
  if (b > a) rr(c, X.wall - 24, G, X.door + 50 - X.wall, 40, 0, '#c9c3bb');
}

function pendant(c, x, y0, len) {
  line(c, x, y0, x, y0 + len, INK, 3.5);
  c.fillStyle = 'rgba(255, 240, 170, 0.22)';
  c.beginPath();
  c.moveTo(x - 18, y0 + len + 20);
  c.lineTo(x + 18, y0 + len + 20);
  c.lineTo(x + 130, G);
  c.lineTo(x - 130, G);
  c.closePath();
  c.fill();
  poly(c, [[x - 24, y0 + len + 22], [x - 10, y0 + len], [x + 10, y0 + len], [x + 24, y0 + len + 22]], C.red, INK, 4);
}

function hangSign(c, x, y, w, h, label, fill = C.cream, size = 17, ink = INK) {
  line(c, x - w * 0.32, y - 26, x - w * 0.32, y, INK, 3.5);
  line(c, x + w * 0.32, y - 26, x + w * 0.32, y, INK, 3.5);
  rr(c, x - w / 2, y, w, h, 9, fill);
  text(c, label, x, y + h / 2 + 1, size, ink);
}

/** Back walls, roofs and fixed fittings of the building. */
export function drawBuildingBack(c, view, time, lit) {
  // Rooms
  rr(c, X.wall, 300, X.studioEnd - X.wall, 500, 0, '#fbe4c0');
  rr(c, X.studioEnd, 300, X.hall0 - X.studioEnd, 500, 0, '#efe5d3');
  rr(c, X.hall0, 30, X.hall1 - X.hall0, 770, 0, '#dce8ee');
  rr(c, X.hall1, 200, X.door - X.hall1, 600, 0, '#fdebb5');
  // skirting
  c.fillStyle = 'rgba(42, 36, 51, 0.09)';
  c.fillRect(X.wall, 742, X.hall0 - X.wall, 58);
  c.fillRect(X.hall1, 742, X.door - X.hall1, 58);

  // --- Roofs ---
  rr(c, X.wall - 34, 268, X.hall0 - X.wall + 34, 34, 6, ROOF);
  // sawtooth roof over the hall, the classic factory skyline
  const n = 7;
  const tw = (X.hall1 - X.hall0) / n;
  for (let i = 0; i < n; i++) {
    const x = X.hall0 + i * tw;
    poly(c, [[x, 32], [x, -74], [x + tw, 32]], ROOF, INK, 5);
    poly(c, [[x + 8, 22], [x + 8, -50], [x + tw * 0.34, -14], [x + tw * 0.34, 22]], C.glass, INK, 4);
  }
  rr(c, X.hall0 - 16, 20, X.hall1 - X.hall0 + 32, 22, 5, ROOF_LIGHT);
  rr(c, X.hall1 - 8, 168, X.door - X.hall1 + 42, 34, 6, ROOF);
  // upper walls where the hall stands taller than its neighbours
  rr(c, X.hall0 - 14, 40, 14, 232, 0, C.brick);
  rr(c, X.hall1, 40, 14, 130, 0, C.brick);

  // chimneys and their smoke
  for (const [cx, top] of [[4420, -180], [5290, -150]]) {
    for (let i = 0; i < 5; i++) {
      const k = (time * 0.22 + i / 5) % 1;
      c.globalAlpha = 0.9 * (1 - k);
      circ(c, cx + Math.sin(k * 6 + i) * 22 + k * 60, top - 30 - k * 260, 20 + k * 42, C.white, INK, 4);
      c.globalAlpha = 1;
    }
    rr(c, cx - 24, top, 48, 150, 4, C.brick);
    rr(c, cx - 30, top - 10, 60, 20, 5, C.brickDark);
    line(c, cx - 22, top + 34, cx + 22, top + 34, C.cream, 6);
  }

  // The sign on the studio roof
  for (const px of [1640, 2330]) line(c, px, 268, px, 150, INK, 9);
  rr(c, 1540, 116, 890, 124, 14, C.red);
  rr(c, 1556, 130, 858, 96, 8, C.cream, INK, 4);
  text(c, 'BOLT & CO.', 1985, 166, 62, INK);
  text(c, 'ONE-OFF CARS · BUILT TO ORDER', 1985, 211, 16, C.red);
  for (let i = 0; i < 20; i++) circ(c, 1562 + i * 44.5, 123, 4.5, Math.floor(time * 3 + i) % 3 === 0 ? C.yellow : C.cream, INK, 2);

  // --- Studio fittings ---
  pendant(c, 1760, 300, 44);
  pendant(c, 2560, 300, 44);
  // poster: the rule of the house
  rr(c, 2610, 372, 250, 150, 6, C.cream, INK, 4);
  rr(c, 2610, 372, 250, 30, 6, C.navy, INK, 4);
  text(c, 'HOUSE RULE', 2735, 388, 14, C.cream);
  text(c, 'ROBOTS PROPOSE', 2735, 436, 17, C.teal);
  text(c, 'PEOPLE DECIDE', 2735, 468, 17, C.red);
  line(c, 2650, 494, 2820, 494, INK, 3);
  // coat hooks, plant
  rr(c, 1600, 720, 44, 80, 8, C.woodDark);
  circ(c, 1622, 690, 30, C.green);
  circ(c, 1600, 662, 20, C.darkgreen);
  circ(c, 1645, 668, 18, C.green);

  // --- Dispatch fittings ---
  hangSign(c, 3170, 330, 210, 46, 'UNITS OUT', C.blue, 19, C.white);
  // shelving
  for (const sy of [470, 560]) {
    rr(c, 2990, sy, 260, 12, 3, C.woodDark, INK, 3.5);
    for (let i = 0; i < 4; i++) rr(c, 3004 + i * 62, sy - 38 - (i % 2) * 8, 46, 38 + (i % 2) * 8, 4, [C.orange, C.teal, C.yellow, C.pink][(i + sy) % 4], INK, 3.5);
  }
  hangSign(c, 3540, 330, 220, 46, 'CHECKPOINT', C.cream, 19);

  // --- Hall fittings ---
  // tinted bays, one per station
  const tint = ['rgba(47,111,176,0.13)', 'rgba(242,139,48,0.13)', 'rgba(88,179,104,0.14)', 'rgba(122,92,224,0.12)'];
  SX.forEach((sx, j) => {
    c.fillStyle = tint[j];
    c.fillRect(sx - 130, 112, 260, 688);
  });
  // steel posts
  for (const px of [X.lift + 48, 4350, 4710, 5070, 5430, 5650]) rr(c, px - 7, 112, 14, 688, 0, C.steel, INK, 3.5);
  // top rail the first lane's arms hang from
  rr(c, X.lift + 44, 104, 5650 - X.lift - 40, 12, 4, C.steel, INK, 3.5);
  // decks
  for (let l = 0; l < 4; l++) rr(c, X.lift + 44, LANE_Y[l] + 20, 5650 - X.lift - 40, 16, 4, C.steelLight, INK, 4);

  // --- Assembly bay fittings ---
  hangSign(c, 6180, 224, 300, 44, 'FINAL ASSEMBLY', C.yellow, 19);
  // pegboard of tools
  rr(c, 5760, 420, 150, 130, 6, C.wood, INK, 4);
  for (let i = 0; i < 3; i++) {
    line(c, 5790 + i * 44, 444, 5790 + i * 44, 506, INK, 7);
    circ(c, 5790 + i * 44, 440, 9, C.steelLight, INK, 3.5);
    circ(c, 5790 + i * 44, 520, 6, C.steelLight, INK, 3.5);
  }
  // hazard floor where the car comes together
  c.save();
  c.beginPath();
  c.rect(X.car - 170, G - 12, 340, 12);
  c.clip();
  c.fillStyle = C.yellow;
  c.fillRect(X.car - 170, G - 12, 340, 12);
  c.strokeStyle = INK;
  c.lineWidth = 8;
  for (let x = X.car - 190; x < X.car + 190; x += 28) {
    c.beginPath();
    c.moveTo(x, G);
    c.lineTo(x + 14, G - 12);
    c.stroke();
  }
  c.restore();
  rr(c, X.car - 170, G - 12, 340, 12, 0, null, INK, 3.5);
  // crane rail
  rr(c, X.hall1 + 20, 300, X.door - X.hall1 - 60, 14, 4, C.steel, INK, 4);

  // room outlines over the fills
  line(c, X.studioEnd, 300, X.studioEnd, 520, INK, 5);
}

/** The floor belt, the lift and the lane belts. */
export function drawBelts(c, time) {
  const off = time * 60;
  belt(c, 2650, 5640, BELT_Y, off);
  for (let l = 0; l < 4; l++) belt(c, X.lift + 50, 5640, LANE_Y[l], off + l * 7);
  // lift shaft
  rr(c, X.lift - 54, 130, 10, BELT_Y - 130, 3, C.steel, INK, 3.5);
  rr(c, X.lift + 44, 130, 10, BELT_Y - 130, 3, C.steel, INK, 3.5);
  rr(c, X.lift - 60, 116, 120, 18, 5, C.dark);
  c.setLineDash([6, 9]);
  c.lineDashOffset = -time * 40;
  line(c, X.lift, 134, X.lift, BELT_Y - 62, INK, 3.5);
  c.setLineDash([]);
  c.lineDashOffset = 0;
  // unit plates at the head of each lane
}

/** Front wall with the order hatch, drawn over the studio's edge. */
export function drawFrontWall(c, time) {
  rr(c, X.wall - 24, 300, 24, 296, 0, C.brick);
  rr(c, X.wall - 24, 694, 24, 106, 0, C.brick);
  // brick courses
  c.strokeStyle = C.brickDark;
  c.lineWidth = 2.5;
  c.beginPath();
  for (let y = 322; y < 800; y += 24) {
    if (y > 590 && y < 700) continue;
    c.moveTo(X.wall - 22, y);
    c.lineTo(X.wall - 2, y);
  }
  c.stroke();
  // counter and awning
  rr(c, X.wall - 62, 690, 76, 12, 4, C.wood);
  for (let i = 0; i < 5; i++) {
    const x = X.wall - 132 + i * 27;
    poly(c, [[x, 610 - i * 6.5], [x + 27, 603.5 - i * 6.5], [x + 27, 577.5 - i * 6.5], [x, 584 - i * 6.5]], i % 2 ? C.cream : C.red, INK, 3.5);
    c.beginPath();
    c.arc(x + 13.5, 607 - i * 6.5, 13.5, 0.1, Math.PI - 0.1);
    c.closePath();
    shape(c, i % 2 ? C.cream : C.red, INK, 3.5);
  }
  rr(c, X.wall - 108, 520, 92, 38, 8, C.navy);
  text(c, 'ORDERS', X.wall - 62, 540, 17, C.cream);
}

/** End wall and roller door. `open` 0..1. Drawn after the car so it passes through. */
export function drawEndWall(c, open) {
  rr(c, X.door, 200, 26, 360, 0, C.brick);
  c.strokeStyle = C.brickDark;
  c.lineWidth = 2.5;
  c.beginPath();
  for (let y = 224; y < 556; y += 24) {
    c.moveTo(X.door + 2, y);
    c.lineTo(X.door + 24, y);
  }
  c.stroke();
  const bottom = lerp(G, 572, open);
  if (bottom > 566) {
    rr(c, X.door + 3, 560, 20, bottom - 560, 0, C.steelLight, INK, 4);
    c.strokeStyle = INK;
    c.lineWidth = 2.5;
    c.beginPath();
    for (let y = bottom - 14; y > 562; y -= 16) {
      c.moveTo(X.door + 4, y);
      c.lineTo(X.door + 22, y);
    }
    c.stroke();
  }
  rr(c, X.door - 6, 548, 38, 16, 4, C.yellow);
}

/** Things standing outside: street furniture, bunting, signs. */
export function drawOutside(c, view, time) {
  if (view.x0 < 1500) {
    tree(c, 300, G, 1.25);
    tree(c, 1010, G, 0.95, C.darkgreen);
    // lamp post
    line(c, 1120, G, 1120, 520, INK, 9);
    line(c, 1120, 520, 1160, 506, INK, 7);
    rr(c, 1146, 496, 44, 18, 8, C.yellow);
    // bench
    rr(c, 1196, 742, 110, 12, 4, C.wood);
    line(c, 1210, 754, 1210, G, INK, 6);
    line(c, 1292, 754, 1292, G, INK, 6);
  }
  if (view.x1 > 6500) {
    // bunting from the door to a pole
    line(c, 7010, G, 7010, 470, INK, 8);
    circ(c, 7010, 466, 9, C.yellow);
    for (let i = 0; i < 9; i++) {
      const u = (i + 0.5) / 9;
      const x = lerp(X.door + 26, 7010, u);
      const y = lerp(470, 476, u) + Math.sin(u * Math.PI) * 44;
      const sway = Math.sin(time * 2 + i) * 3;
      poly(c, [[x - 13, y], [x + 13, y], [x + sway, y + 30]], [C.red, C.yellow, C.teal, C.violet][i % 4], INK, 3.5);
    }
    c.beginPath();
    c.moveTo(X.door + 26, 470);
    c.quadraticCurveTo((X.door + 7036) / 2, 560, 7010, 476);
    shape(c, null, INK, 3);
    tree(c, 7230, G, 1.1);
    tree(c, 7620, G, 0.9, C.darkgreen);
    tree(c, 8300, G, 1.2);
    // road sign
    line(c, 6860, G, 6860, 640, INK, 7);
    rr(c, 6800, 600, 150, 46, 8, C.green);
    text(c, 'THE ROAD', 6866, 624, 16, C.white);
    poly(c, [[6950, 610], [6968, 623], [6950, 636]], C.green, INK, 4);
  }
}

/** Lane plates and the station signs: the grid that explains the hall. */
export function drawHallSigns(c, units, active) {
  const names = ['DOMAIN DESIGN', 'LOGICAL DESIGN', 'CODE', 'TESTS'];
  const fills = ['#2f6fb0', C.orange, C.green, C.violet];
  SX.forEach((sx, j) => {
    const on = active[j];
    const y = 46 - on * 4;
    line(c, sx - 80, 30, sx - 80, y, INK, 3.5);
    line(c, sx + 80, 30, sx + 80, y, INK, 3.5);
    rr(c, sx - 124, y, 248, 50, 10, on ? fills[j] : C.cream);
    circ(c, sx - 96, y + 25, 17, on ? C.cream : fills[j], INK, 3.5);
    text(c, String(j + 1), sx - 96, y + 26, 18, on ? fills[j] : C.cream);
    text(c, names[j], sx + 18, y + 26, names[j].length > 12 ? 15.5 : 18, on ? C.white : INK);
  });
  for (let l = 0; l < 5; l++) {
    const y = LANE_Y[l] - 62;
    rr(c, X.lift + 56, y, 124, 28, 7, C.cream, INK, 3.5);
    rr(c, X.lift + 56, y, 15, 28, 6, units[l].color, INK, 3.5);
    text(c, units[l].name.toUpperCase(), X.lift + 125, y + 15, 12, INK);
  }
}
