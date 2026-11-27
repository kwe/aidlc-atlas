// The action. Each act draws its people, robots and props for timeline time t.

import { C, INK, rr, circ, poly, line, shape, text, limb, bubble, burst, robotArm, seg, ease, lerp, clamp01, rnd } from './draw.js';
import { person, robot, clipboard, napkin, paperPlane } from './characters.js';
import { car, antennaTip, drawItem, drawPart, UNITS } from './cars.js';
import { G, X, LANE_Y, SX, BELT_Y, WORK, TUBE, FIT, itemState, stationWork, stationStart, carState, customerState, napkinInTube, planeState, boltsDone, factoryHours, hillRoadY } from './script.js';

const CUSTOMER = { shirt: C.violet, hat: '#6b4226', hatType: 'hair' };

// ---------------------------------------------------------------------------
// Act 1: the street and the order hatch
// ---------------------------------------------------------------------------
export function actStreet(c, st) {
  const { t, time } = st;
  // The last one-off, parked outside until this job's car replaces it
  if (t < 60) car(c, X.park, G, st.prev, { lights: false });

  const cu = customerState(t);
  if (!cu) return;
  const idle = Math.sin(time * 2.2) * 1.5;
  let armF = 0.2;
  let hold = null;
  const sketch = t >= 90 ? st.next : st.type;
  if (cu.hasNapkin) {
    if (cu.pose === 'carry') {
      armF = 1.0;
      hold = (cc, hx, hy) => napkin(cc, hx + 10, hy - 10, 0.85, -0.15, sketch.id);
    } else if (cu.pose === 'show') {
      armF = lerp(1.0, 2.75, cu.lift);
      hold = (cc, hx, hy) => napkin(cc, hx + 6, hy - 22, lerp(0.85, 1.5, cu.lift), -0.1 + Math.sin(time * 3) * 0.05, sketch.id);
    } else if (cu.pose === 'give') {
      armF = lerp(2.75, 1.55, cu.give);
      if (cu.give < 0.45) hold = (cc, hx, hy) => napkin(cc, hx + 8, hy - 14, lerp(1.5, 1.0, cu.give / 0.45), -0.1, sketch.id);
    }
  } else if (cu.catching) armF = lerp(0.2, 2.6, cu.catching);
  person(c, cu.x, G, { ...CUSTOMER, walk: cu.walking ? cu.x * 0.075 : null, bob: cu.walking ? 0 : idle, armF, armB: cu.walking ? -0.3 : -0.15, hold, mood: cu.pose === 'show' ? 'wow' : 'smile' });

  // The napkin on its way from hand to hatch
  if (cu.pose === 'give' && cu.give >= 0.45) {
    const u = (cu.give - 0.45) / 0.55;
    const nx = lerp(1362, 1404, u);
    const ny = lerp(662, 650, u) - Math.sin(u * Math.PI) * 14;
    napkin(c, nx, ny, 1.0, u * 0.6, sketch.id);
    st.A.intent.x = nx;
    st.A.intent.y = ny - 26;
  } else if (cu.hasNapkin) {
    st.A.intent.x = cu.x + 44;
    st.A.intent.y = cu.pose === 'show' ? 610 : 700;
  }
  if (t > 11 && t < 13.5 && cu.pose === 'wait') bubble(c, cu.x - 6, 632, 'heart', seg(t, 11, 11.4) * (1 - seg(t, 13, 13.5)), -1);
}

// ---------------------------------------------------------------------------
// Act 2: the design studio (Mob Elaboration)
// ---------------------------------------------------------------------------
const NOTES = [];
{
  let kept = 0;
  let rej = 0;
  for (let n = 0; n < 15; n++) {
    const reject = n % 3 === 1;
    const note = { n, reject, sx: 1830 + rnd(n) * 650, sy: 392 + rnd(n + 50) * 150, rot: (rnd(n + 9) - 0.5) * 0.3, appear: 16.2 + n * 0.36 };
    if (reject) note.r = rej++;
    else {
      note.col = kept % 5;
      note.row = Math.floor(kept / 5);
      kept++;
    }
    NOTES.push(note);
  }
}
const colX = (col) => 1856 + col * 152;
const crateSlot = (col) => 2760 + col * 135;
const PASTEL = ['#ffe680', '#ffd0e0', '#c9f0d0', '#cfe6ff'];

function drawNote(c, x, y, s, rot, fill, cross = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(s, s);
  rr(c, -19, -17, 38, 34, 3, fill, INK, 3);
  c.strokeStyle = 'rgba(42,36,51,0.5)';
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(-11, -6);
  c.lineTo(11, -6);
  c.moveTo(-11, 2);
  c.lineTo(5, 2);
  c.stroke();
  if (cross > 0) {
    c.strokeStyle = C.red;
    c.lineWidth = 5.5;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-13, -12);
    c.lineTo(lerp(-13, 13, clamp01(cross * 2)), lerp(-12, 12, clamp01(cross * 2)));
    if (cross > 0.5) {
      c.moveTo(13, -12);
      c.lineTo(lerp(13, -13, cross * 2 - 1), lerp(-12, 12, cross * 2 - 1));
    }
    c.stroke();
  }
  c.restore();
}

export function actStudio(c, st) {
  const { t, time } = st;
  const A = st.A;

  // Pneumatic tube from the hatch to the table
  const tube = (lw, col) => {
    c.beginPath();
    c.moveTo(TUBE[0][0], TUBE[0][1]);
    for (let i = 1; i < TUBE.length; i++) c.lineTo(TUBE[i][0], TUBE[i][1]);
    c.lineJoin = 'round';
    c.lineCap = 'butt';
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.stroke();
  };
  tube(40, INK);
  tube(30, 'rgba(206, 238, 248, 0.92)');
  for (const [bx, by, v] of [[1540, 470, 1], [1800, 330, 0], [2150, 500, 1]]) {
    if (v) rr(c, bx - 24, by - 7, 48, 14, 4, C.steel, INK, 3.5);
    else rr(c, bx - 7, by - 24, 14, 48, 4, C.steel, INK, 3.5);
  }
  poly(c, [[2124, 640], [2176, 640], [2190, 664], [2110, 664]], C.steel, INK, 4);

  // The board
  rr(c, 1766, 336, 788, 268, 10, C.woodDark);
  rr(c, 1780, 350, 760, 240, 4, '#fffdf4', INK, 3.5);

  const sorting = ease.io(seg(t, 24.2, 25.6));
  const heads = seg(t, 25.2, 25.9);
  if (heads > 0) {
    for (let col = 0; col < 5; col++) {
      const k = ease.back(seg(t, 25.2 + col * 0.1, 25.7 + col * 0.1));
      const fade = 1 - seg(t, 29.2, 29.8);
      if (k <= 0 || fade <= 0) continue;
      c.save();
      c.globalAlpha = fade;
      c.translate(colX(col), 380);
      c.scale(k, k);
      rr(c, -62, -15, 124, 30, 7, UNITS[col].color, INK, 3.5);
      text(c, UNITS[col].name.toUpperCase(), 0, 1, 12.5, INK);
      c.restore();
    }
  }

  // Sticky notes: fired out by the robot, sorted by the people
  const robotHead = { x: 2408, y: 668 };
  let latest = -1;
  for (const nt of NOTES) {
    const born = seg(t, nt.appear, nt.appear + 0.45);
    if (born <= 0) continue;
    if (born < 1) latest = nt.n;
    let x = lerp(robotHead.x, nt.sx, ease.out(born));
    let y = lerp(robotHead.y, nt.sy, ease.out(born)) - Math.sin(born * Math.PI) * 40;
    let s = ease.back(born);
    let rot = nt.rot + (1 - born) * 2;
    let fill = PASTEL[nt.n % 4];
    let cross = 0;
    if (nt.reject) {
      cross = seg(t, 22 + nt.r * 0.25, 22.5 + nt.r * 0.25);
      const fall = seg(t, 23.1 + nt.r * 0.18, 24.2 + nt.r * 0.18);
      if (fall >= 1) continue;
      if (fall > 0) {
        x = lerp(nt.sx, 2646, ease.io(fall));
        y = lerp(nt.sy, 742, ease.in(fall)) - Math.sin(fall * Math.PI) * 30;
        rot += fall * 5;
        s *= 1 - fall * 0.3;
      }
    } else {
      const tx = colX(nt.col) + (nt.row ? 18 : -18);
      const ty = 440 + nt.row * 66;
      x = lerp(x, tx, sorting);
      y = lerp(y, ty, sorting);
      rot *= 1 - sorting * 0.7;
      if (sorting > 0.5) fill = UNITS[nt.col].color;
      // off the board and into its crate
      const go = seg(t, 27 + nt.col * 0.22 + nt.row * 0.18, 28.1 + nt.col * 0.22 + nt.row * 0.18);
      if (go >= 1) continue;
      if (go > 0) {
        const e = ease.io(go);
        x = lerp(tx, crateSlot(nt.col), e);
        y = lerp(ty, 730, e) - Math.sin(go * Math.PI) * 120;
        rot += go * 4;
        s *= 1 - go * 0.45;
      }
    }
    drawNote(c, x, y, s, rot, fill, cross);
  }

  // The bin for ideas that did not make it
  rr(c, 2616, 730, 62, 70, 8, C.steel);
  line(c, 2632, 746, 2632, 788, INK, 3);
  line(c, 2647, 746, 2647, 788, INK, 3);
  line(c, 2662, 746, 2662, 788, INK, 3);
  rr(c, 2610, 722, 74, 12, 5, C.steelLight);

  // The clerk at the hatch feeds the napkin into the tube
  const clerkArm = t > 9.8 && t < 11.4 ? lerp(-1.6, -0.6, Math.abs(Math.sin((t - 9.8) * 2.4))) : -0.25;
  robot(c, 1476, G, { color: C.orange, f: -1, armF: -clerkArm, bob: Math.sin(time * 2.4) * 1.5, time, eye: t > 9.8 && t < 12 ? 'happy' : 'normal' });

  // The mob round the table
  const talking = t > 15 && t < 26.5;
  const nod = (ph) => (talking ? Math.sin(time * 5 + ph) * 2.5 : Math.sin(time * 2 + ph) * 1.2);
  const projecting = t > 16 && t < 21.8;
  const lookUp = seg(t, 15.6, 16.4);

  person(c, 2075, G, { shirt: C.green, hat: '#3b2f2f', hatType: 'hair', bob: nod(1), armF: t > 18 && t < 19.6 ? 2.4 : 0.9, armB: 0.6, mood: t > 18 && t < 19.6 ? 'wow' : 'smile' });
  person(c, 2232, G, { shirt: C.blue, hat: C.yellow, hatType: 'hard', bob: nod(2.4), armF: t > 21.9 && t < 24 ? 2.5 + Math.sin(time * 6) * 0.15 : 1.0, armB: 0.5, mood: t > 21.9 && t < 24 ? 'flat' : 'smile', f: -1 });

  // table over their legs
  rr(c, 1990, 692, 330, 20, 7, C.wood);
  line(c, 2014, 712, 2004, G, INK, 9);
  line(c, 2296, 712, 2306, G, INK, 9);
  rr(c, 2190, 672, 28, 20, 4, C.cream, INK, 3.5);
  rr(c, 2218, 677, 9, 10, 4, null, INK, 3);

  person(c, 1925, G, { shirt: C.red, hat: C.navy, hatType: 'beret', bob: nod(0), armF: t > 24.5 && t < 26.4 ? 2.7 : lerp(0.3, 1.3, lookUp), armB: -0.2, mood: t > 24.5 ? 'smile' : 'smile' });

  // the projection from the robot to the newest note
  if (projecting && latest >= 0) {
    const nt = NOTES[latest];
    c.fillStyle = 'rgba(127, 245, 225, 0.28)';
    c.beginPath();
    c.moveTo(robotHead.x, robotHead.y + 4);
    c.lineTo(nt.sx - 26, nt.sy - 22);
    c.lineTo(nt.sx + 26, nt.sy + 22);
    c.closePath();
    c.fill();
  }
  robot(c, 2424, G, { color: C.teal, f: -1, armF: projecting ? -(1.9 + Math.sin(time * 9) * 0.25) : -0.7, armB: 0.4, bob: Math.sin(time * 3) * 2, lit: projecting && Math.sin(time * 14) > 0, time, eye: t > 24.5 && t < 27 ? 'happy' : 'normal' });

  bubble(c, 2452, 630, 'idea', seg(t, 16, 16.4) * (1 - seg(t, 21.4, 21.9)));
  bubble(c, 2046, 632, 'q', seg(t, 18, 18.3) * (1 - seg(t, 19.4, 19.8)), -1);
  bubble(c, 2262, 632, 'no', seg(t, 21.9, 22.2) * (1 - seg(t, 23.8, 24.2)));
  bubble(c, 1896, 624, 'yes', seg(t, 24.6, 24.9) * (1 - seg(t, 26.4, 26.9)), -1);

  // the napkin itself
  const np = napkinInTube(t);
  if (np) {
    if (np.inTube) napkin(c, np.x, np.y, 0.62, np.a, st.type.id);
    else {
      const land = ease.bounce(seg(t, 14.4, 15.1));
      napkin(c, np.x, lerp(650, 678, land), 1.0, 0.12, st.type.id);
    }
    A.intent.x = np.x + 4;
    A.intent.y = np.y - 24;
  }
  A.ai.x = 2424;
  A.ai.y = 640;
  A.team.x = 1925;
  A.team.y = 640;
}

// ---------------------------------------------------------------------------
// Act 3: first checkpoint
// ---------------------------------------------------------------------------
function trafficLight(c, x, y, green, time) {
  rr(c, x - 19, y, 38, 86, 12, C.dark);
  const blink = green ? 1 : 0.75 + 0.25 * Math.sin(time * 6);
  circ(c, x, y + 24, 12, green ? '#6b3a3a' : C.red, INK, 3.5);
  circ(c, x, y + 60, 12, green ? '#5ff08a' : '#3d5a45', INK, 3.5);
  if (green) {
    c.fillStyle = 'rgba(95, 240, 138, 0.3)';
    c.beginPath();
    c.arc(x, y + 60, 24, 0, 7);
    c.fill();
  } else {
    c.fillStyle = `rgba(232, 80, 58, ${0.28 * blink})`;
    c.beginPath();
    c.arc(x, y + 24, 24, 0, 7);
    c.fill();
  }
}

function stampMark(c, x, y, k, label = 'OK') {
  if (k <= 0) return;
  const s = lerp(2.4, 1, ease.out(clamp01(k)));
  c.save();
  c.translate(x, y);
  c.rotate(-0.22);
  c.scale(s, s);
  c.globalAlpha = clamp01(k * 3);
  rr(c, -34, -19, 68, 38, 7, 'rgba(255,255,255,0.4)', C.red, 5);
  text(c, label, 0, 1, 24, C.red);
  c.restore();
}

export function actGate1(c, st) {
  const { t, time } = st;
  const green = t >= 38.6;
  // post and light behind the belt
  line(c, X.gate1 + 14, G, X.gate1 + 14, 610, INK, 9);
  trafficLight(c, X.gate1 + 14, 528, green, time);

  // the work order on its stand
  line(c, 3856, G, 3856, 600, INK, 7);
  rr(c, 3806, 520, 100, 124, 6, C.cream, INK, 4);
  rr(c, 3838, 510, 36, 16, 5, C.steel, INK, 3.5);
  text(c, `JOB ${st.jobNo}`, 3856, 546, 13, INK);
  napkin(c, 3856, 584, 0.7, 0, st.type.id);
  line(c, 3822, 620, 3890, 620, C.grey, 3);
  stampMark(c, 3862, 596, seg(t, 38.15, 38.5));

  // inspector on a podium, checking the plan
  rr(c, 3742, 720, 92, 80, 6, C.wood);
  line(c, 3742, 742, 3834, 742, INK, 3);
  const reading = t > 35.6 && t < 38;
  const ticks = Math.floor(seg(t, 36.2, 37.9) * 3.01);
  const stamping = seg(t, 37.9, 38.2) * (1 - seg(t, 38.25, 38.6));
  person(c, 3786, 720, {
    shirt: C.cream,
    hat: C.orange,
    hatType: 'hard',
    f: t > 37.8 ? 1 : -1,
    bob: reading ? Math.sin(time * 6) * 1.2 : 0,
    armF: t > 37.8 ? lerp(1.2, 1.9, stamping) : 1.25,
    armB: 0.3,
    hold: t > 37.8 ? null : (cc, hx, hy) => clipboard(cc, hx, hy, ticks),
    mood: green ? 'smile' : 'flat',
  });
  bubble(c, 3760, 554, 'yes', seg(t, 38.5, 38.8) * (1 - seg(t, 40.4, 40.9)), -1);
  st.A.gate1.x = X.gate1 + 14;
  st.A.gate1.y = 530;
}

export function actGate1Front(c, st) {
  const up = ease.back(seg(st.t, 38.8, 39.7));
  rr(c, X.gate1 - 12, 690, 26, 110, 6, C.yellow);
  c.save();
  c.translate(X.gate1, 704);
  c.rotate(lerp(0, 1.35, up));
  rr(c, -150, -9, 160, 18, 9, C.cream);
  c.save();
  c.beginPath();
  c.roundRect(-150, -9, 160, 18, 9);
  c.clip();
  c.fillStyle = C.red;
  for (let x = -150; x < 10; x += 40) c.fillRect(x, -9, 20, 18);
  c.restore();
  rr(c, -150, -9, 160, 18, 9, null);
  c.restore();
  circ(c, X.gate1, 704, 11, C.dark);
}

// ---------------------------------------------------------------------------
// Act 4: the hall. Five lanes, four stations each, worked in Bolts.
// ---------------------------------------------------------------------------
function station(c, lane, j, w, time) {
  const sx = SX[j];
  const ly = LANE_Y[lane];
  const top = ly - 104;
  const busy = w >= 0;
  const wob = busy ? Math.sin(time * 13 + lane * 2 + j) : 0;
  // the fixture behind the item
  if (j === 0) {
    poly(c, [[sx + 62, ly - 2], [sx + 72, ly - 74], [sx + 80, ly - 74], [sx + 90, ly - 2]], C.wood, INK, 3.5);
  } else if (j === 1) {
    line(c, sx - 60, ly, sx - 60, ly - 78, INK, 6);
    line(c, sx + 60, ly, sx + 60, ly - 78, INK, 6);
    line(c, sx - 60, ly - 76, sx + 60, ly - 76, INK, 4);
  } else if (j === 3) {
    rr(c, sx + 54, ly - 82, 42, 60, 6, C.cream, INK, 3.5);
    c.beginPath();
    c.arc(sx + 75, ly - 50, 14, Math.PI, 0);
    shape(c, null, INK, 3);
    const ang = busy ? lerp(-2.6, -0.5, w) + Math.sin(time * 30) * 0.2 * (1 - w) : -2.6;
    line(c, sx + 75, ly - 50, sx + 75 + Math.cos(ang) * 12, ly - 50 + Math.sin(ang) * 12, C.red, 3);
    circ(c, sx + 75, ly - 34, 5, busy && w > 0.86 ? '#5ff08a' : busy ? C.yellow : C.grey, INK, 2.5);
  }
  // the arm working on it
  const tool = ['pencil', 'wrench', 'weld', 'claw'][j];
  const tx = busy ? sx + lerp(-34, 34, w) + wob * 6 : sx + 46;
  const ty = busy ? ly - 30 + wob * 9 - (j === 3 ? 26 : 0) : ly - 84;
  const jn = robotArm(c, sx + 40, top + 10, tx, ty, 50, 48, { color: [C.blue, C.orange, C.yellow, C.violet][j], w: 8, bend: -1, tool });
  if (busy && j === 2) {
    const k = (time * 9 + lane) % 1;
    burst(c, jn.x + 4, jn.y + 8, 7 + k * 9, 6, k < 0.5 ? C.yellow : C.white, time * 7);
  }
}

export function actHall(c, st) {
  const { t, time } = st;
  // wall clock: hours tick by, not weeks
  const h = factoryHours(t);
  circ(c, 4710, 70, 32, C.cream);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    line(c, 4710 + Math.cos(a) * 24, 70 + Math.sin(a) * 24, 4710 + Math.cos(a) * 28, 70 + Math.sin(a) * 28, INK, 2.5);
  }
  const ha = (h / 12) * Math.PI * 2 - Math.PI / 2;
  const ma = h * Math.PI * 2 - Math.PI / 2;
  line(c, 4710, 70, 4710 + Math.cos(ha) * 14, 70 + Math.sin(ha) * 14, INK, 5);
  line(c, 4710, 70, 4710 + Math.cos(ma) * 22, 70 + Math.sin(ma) * 22, C.red, 3.5);
  circ(c, 4710, 70, 4, INK, null);

  // the Bolt counter
  const done = boltsDone(t);
  const flash = done > 0 && done < 20 ? 1 - seg((t - 41.4) % 1, 0, 0.35) : 0;
  rr(c, 5396, 44, 250, 54, 10, C.dark);
  text(c, 'BOLTS', 5452, 72, 17, C.cream);
  rr(c, 5506, 52, 128, 38, 6, '#1d1a26', INK, 3);
  text(c, `${String(done).padStart(2, '0')} / 20`, 5570, 72, 20, flash > 0.5 ? C.white : C.yellow);

  for (let lane = 0; lane < 5; lane++) {
    const k = 4 - lane;
    for (let j = 0; j < 4; j++) station(c, lane, j, stationWork(k, j, t), time);
  }
}

/** Every Unit, wherever it is between crate and finished part. */
export function drawItems(c, st) {
  const { t, time } = st;
  for (let k = 0; k < 5; k++) {
    const it = itemState(k, t);
    if (!it) continue;
    const unit = UNITS[it.lane];
    if (it.lifting) rr(c, it.x - 56, it.y, 112, 10, 4, C.yellow, INK, 3.5);
    c.save();
    c.translate(it.x, it.y);
    c.scale(it.pop, it.pop);
    c.translate(-it.x, -it.y);
    drawItem(c, { ...unit, color: it.lane === 2 ? st.type.color : unit.color }, st.type, it.x, it.y, it.from, it.to, it.p, time);
    c.restore();
    if (k === 2) {
      st.A.bolt.x = it.x;
      st.A.bolt.y = it.y - 70;
    }
  }
}

export function actHallFront(c, st) {
  const { t, time } = st;
  // two people on the floor, keeping an eye on things
  const wx = 4350 + Math.sin(time * 0.35) * 110;
  const dir = Math.cos(time * 0.35) >= 0 ? 1 : -1;
  person(c, wx, G, { shirt: C.orange, hat: C.cream, hatType: 'hard', f: dir, walk: wx * 0.08, armF: 1.1, armB: -0.3, hold: (cc, hx, hy) => clipboard(cc, hx, hy, 1 + (Math.floor(time) % 3)) });
  person(c, 5070, G, { shirt: C.teal, hat: C.yellow, hatType: 'hard', f: -1, bob: Math.sin(time * 2.5) * 1.5, armF: t > 49 && t < 57 ? 2.3 + Math.sin(time * 4) * 0.2 : 0.4, armB: -0.2 });

  // the checker rides a lift up the lane ends, signing off each Unit's tests
  let ly = BELT_Y;
  for (let k = 0; k < 5; k++) {
    const at = stationStart(k, 3) + WORK;
    ly = lerp(ly, LANE_Y[4 - k], ease.io(seg(t, at - 0.9, at - 0.1)));
  }
  ly = lerp(ly, BELT_Y, ease.io(seg(t, 58.8, 60.4)));
  const py = ly + 22;
  rr(c, 5676, py, 26, G - py, 0, C.steel, INK, 3.5);
  rr(c, 5640, py - 4, 110, 14, 5, C.yellow);
  line(c, 5644, py - 4, 5644, py - 70, INK, 4);
  line(c, 5746, py - 4, 5746, py - 70, INK, 4);
  line(c, 5644, py - 70, 5746, py - 70, INK, 4);
  let stampK = 0;
  for (let k = 0; k < 5; k++) stampK = Math.max(stampK, seg(t, stationStart(k, 3) + WORK - 0.1, stationStart(k, 3) + WORK + 0.15) * (1 - seg(t, stationStart(k, 3) + WORK + 0.5, stationStart(k, 3) + WORK + 0.9)));
  person(c, 5700, py - 4, { s: 0.86, shirt: C.cream, hat: C.orange, hatType: 'hard', f: -1, armF: lerp(1.2, 2.0, stampK), armB: 0.2, hold: (cc, hx, hy) => clipboard(cc, hx, hy, 3), mood: 'smile' });
  bubble(c, 5668, py - 138, 'yes', stampK, -1);
}

// ---------------------------------------------------------------------------
// Act 5: final assembly (Mob Construction) and the second checkpoint
// ---------------------------------------------------------------------------
const SLOT = [
  { x: 60, y: -70 }, // electrics
  { x: -20, y: -60 }, // interior
  { x: 0, y: -40 }, // body
  { x: 80, y: -50 }, // engine
  { x: 0, y: -4 }, // chassis
];

export function actBayBack(c, st) {
  const { t, time } = st;
  const cheer = seg(t, 62.3, 62.6) * (1 - seg(t, 64.3, 64.8));
  const gather = ease.io(seg(t, 57.6, 59.2));
  const jump = cheer * Math.abs(Math.sin(time * 9)) * 16;
  const up = lerp(0.4, 2.8, cheer);
  const busy = t > 58 && t < 62.2 ? Math.sin(time * 8) * 0.4 : 0;
  // the crew, behind the car
  robot(c, lerp(5790, 5868, gather), G - jump * 0.6, { color: C.teal, armF: 1.3 + busy + cheer, armB: 0.3, bob: Math.sin(time * 3) * 1.5, time, eye: cheer ? 'happy' : 'normal', lit: cheer > 0.5 });
  person(c, lerp(5830, 5946, gather), G - jump, { shirt: C.orange, hat: C.yellow, hatType: 'hard', armF: up + busy, armB: cheer ? -up : -0.3, mood: cheer ? 'wow' : 'smile' });
  person(c, lerp(6420, 6262, gather), G - jump * 0.8, { shirt: C.blue, hat: C.cream, hatType: 'hard', f: -1, armF: up - busy, armB: cheer ? -up : -0.3, mood: cheer ? 'wow' : 'smile' });
  robot(c, lerp(6500, 6338, gather), G - jump * 0.5, { color: C.violet, f: -1, armF: 1.2 - busy + cheer, armB: 0.3, bob: Math.sin(time * 3 + 1) * 1.5, time, eye: cheer ? 'happy' : 'normal', lit: cheer > 0.5 });

  // crane trolley carries the body shell across
  const b = FIT[2];
  const bu = seg(t, b.from, b.to);
  const tx = lerp(5760, X.car, ease.io(seg(bu, 0.1, 0.62)));
  rr(c, tx - 26, 292, 52, 24, 6, C.yellow);
  if (bu > 0 && bu < 1) {
    const by = lerp(lerp(LANE_Y[2] - 30, 400, ease.io(seg(bu, 0, 0.2))), G - 40, ease.in(seg(bu, 0.62, 1)));
    line(c, tx, 316, tx, Math.max(320, by - 56), INK, 3.5);
  }
  st.A.mobc.x = X.car;
  st.A.mobc.y = 590;
}

function flyingParts(c, st) {
  const { t } = st;
  for (let lane = 0; lane < 5; lane++) {
    const f = FIT[lane];
    const u = seg(t, f.from, f.to);
    if (u <= 0 || u >= 1) continue;
    const from = { x: X.laneEnd, y: LANE_Y[lane] };
    const to = { x: X.car + SLOT[lane].x, y: G + SLOT[lane].y };
    let x;
    let y;
    if (lane === 2) {
      x = lerp(from.x, to.x, ease.io(seg(u, 0.1, 0.62))) + lerp(0, 148, seg(u, 0, 0.1)) * (1 - seg(u, 0.1, 0.62));
      y = lerp(lerp(from.y, 400, ease.io(seg(u, 0, 0.2))), to.y, ease.in(seg(u, 0.62, 1)));
      x = lerp(5760, to.x, ease.io(seg(u, 0.1, 0.62)));
      if (u < 0.1) x = lerp(from.x, 5760, u / 0.1);
    } else {
      const e = ease.io(u);
      x = lerp(from.x, to.x, e);
      y = lerp(from.y, to.y, e) - Math.sin(u * Math.PI) * (lane === 4 ? 0 : 150);
    }
    const unit = { ...UNITS[lane], color: lane === 2 ? st.type.color : UNITS[lane].color };
    drawPart(c, unit, st.type, x, y, lerp(1, lane === 2 ? 2.4 : 1.7, ease.io(u)), lane === 2 ? 0 : (1 - u) * 0.5);
  }
}

export function drawCar(c, st, cs) {
  const { t, time } = st;
  const land = FIT.reduce((m, f) => Math.max(m, 1 - seg(t, f.to, f.to + 0.35)), 0);
  const squash = t < 63 ? 1 - Math.sin(land * Math.PI) * 0.1 * (land < 1 ? 1 : 0) : 1;
  const idle = cs.moving ? Math.abs(Math.sin(time * 16)) * 1.6 : 0;
  const done = t >= FIT[0].to;
  car(c, cs.x, cs.y, st.type, {
    s: cs.s * (cs.turn !== undefined ? 1 : 1),
    f: cs.f,
    parts: cs.parts,
    wheelRot: (cs.dist || 0) / 26,
    lights: done && (t < 62.9 ? Math.sin(time * 16) > 0 : t > 68.2 && t < 69.6),
    driver: cs.driver ? C.skin : null,
    bounce: idle,
    squash,
  });
  if (done && t < 62.8) {
    const k = seg(t, FIT[0].to, FIT[0].to + 0.25);
    burst(c, cs.x + 150, cs.y - 64, 18 * k, 8, C.yellow, time * 3);
  }
  // exhaust puffs when pulling away
  if (cs.moving && cs.s > 0.9 && t > 68.6 && t < 72) {
    for (let i = 0; i < 3; i++) {
      const k = (time * 2 + i / 3) % 1;
      c.globalAlpha = 0.7 * (1 - k);
      circ(c, cs.x - 150 * cs.f - k * 60 * cs.f, cs.y - 30 - k * 26, 8 + k * 14, C.white, INK, 3);
      c.globalAlpha = 1;
    }
  }
  st.A.car.x = cs.x - 20 * cs.s;
  st.A.car.y = cs.y - 150 * cs.s;
}

export function actBayFront(c, st) {
  const { t, time } = st;
  flyingParts(c, st);

  // confetti when the car is whole
  const cu = seg(t, 62.3, 64.6);
  if (cu > 0 && cu < 1) {
    const tt = (t - 62.3) * 1.25;
    for (let i = 0; i < 46; i++) {
      const a = -Math.PI / 2 + (rnd(i) - 0.5) * 2.6;
      const v = 360 + rnd(i + 40) * 420;
      const x = X.car + Math.cos(a) * v * tt * 0.7;
      const y = 600 + Math.sin(a) * v * tt + 420 * tt * tt;
      if (y > G) continue;
      c.save();
      c.translate(x, y);
      c.rotate(tt * (4 + rnd(i + 3) * 8) + i);
      rr(c, -6, -3.5, 12, 7, 2, [C.red, C.yellow, C.teal, C.violet, C.pink][i % 5], INK, 2);
      c.restore();
    }
  }

  // second checkpoint: one more signature before the doors open
  const green = t >= 67.5;
  line(c, 6600, 200, 6600, 300, INK, 6);
  trafficLight(c, 6600, 296, green, time);
  const walkIn = ease.io(seg(t, 65.0, 66.0));
  const ix = lerp(6610, 6530, walkIn);
  const ticks = Math.floor(seg(t, 66.0, 67.1) * 3.01);
  person(c, ix, G, { shirt: C.cream, hat: C.navy, hatType: 'cap', f: -1, walk: walkIn > 0 && walkIn < 1 ? ix * 0.09 : null, bob: t > 66 && t < 67.2 ? Math.sin(time * 6) * 1.3 : 0, armF: 1.25, armB: 0.2, hold: (cc, hx, hy) => clipboard(cc, hx, hy, ticks), mood: green ? 'smile' : 'flat' });
  bubble(c, ix - 30, 632, 'yes', seg(t, 67.15, 67.45) * (1 - seg(t, 68.6, 69)), -1);
  if (t > 67.1 && t < 69.4) stampMark(c, X.inspect + 10, 650, seg(t, 67.2, 67.5) * (1 - seg(t, 68.8, 69.4)), 'GO');
  st.A.gate2.x = 6580;
  st.A.gate2.y = 384;
}

// ---------------------------------------------------------------------------
// Act 6: the road, the tower, and the way home
// ---------------------------------------------------------------------------
function gauge(c, x, y, value, amber) {
  circ(c, x, y, 25, C.cream);
  c.lineWidth = 6;
  c.lineCap = 'butt';
  for (const [a0, a1, col] of [[Math.PI, Math.PI * 1.55, C.green], [Math.PI * 1.55, Math.PI * 1.8, C.yellow], [Math.PI * 1.8, Math.PI * 2, C.red]]) {
    c.beginPath();
    c.arc(x, y, 17, a0, a1);
    c.strokeStyle = col;
    c.stroke();
  }
  const a = Math.PI + clamp01(value) * Math.PI;
  line(c, x, y, x + Math.cos(a) * 17, y + Math.sin(a) * 17, INK, 4);
  circ(c, x, y, 4, INK, null);
  circ(c, x, y + 13, 4, amber ? C.orange : '#5ff08a', INK, 2.5);
}

export function actTower(c, st) {
  const { t, time } = st;
  const tx = X.tower;
  // stem
  poly(c, [[tx - 34, G], [tx - 26, 380], [tx + 26, 380], [tx + 34, G]], C.cream);
  for (const y of [470, 590, 710]) poly(c, [[tx - 28.5, y], [tx + 28.5, y], [tx + 30.5, y + 44], [tx - 30.5, y + 44]], C.red, INK, 4);
  rr(c, tx - 18, G - 62, 36, 62, 6, C.navy);
  // cabin
  rr(c, tx - 112, 236, 224, 150, 14, C.violet);
  rr(c, tx - 96, 256, 192, 84, 8, C.glass, INK, 4);
  // dashboard
  rr(c, tx - 100, 350, 200, 64, 8, C.dark);
  const drift = seg(t, 81.3, 82) * (1 - seg(t, 83.8, 84.6));
  const live = t > 69 ? 1 : 0.2;
  gauge(c, tx - 62, 388, (0.3 + Math.sin(time * 2.1) * 0.06) * live, false);
  gauge(c, tx, 388, (0.36 + Math.sin(time * 2.8 + 1) * 0.05) * live + drift * 0.36, drift > 0.5);
  gauge(c, tx + 62, 388, (0.25 + Math.sin(time * 1.7 + 2) * 0.07) * live, false);
  // roof, dish and mast
  poly(c, [[tx - 126, 240], [tx - 96, 204], [tx + 96, 204], [tx + 126, 240]], '#3d4c8c');
  line(c, tx + 60, 204, tx + 60, 130, INK, 5);
  circ(c, tx + 60, 124, 7, Math.sin(time * 5) > 0 ? C.red : C.cream, INK, 3);
  c.save();
  c.translate(tx - 40, 186);
  c.rotate(-0.5 + Math.sin(time * 0.8) * 0.12);
  c.beginPath();
  c.arc(0, 0, 36, Math.PI * 0.15, Math.PI * 0.85, true);
  c.closePath();
  shape(c, C.steelLight);
  line(c, 0, -14, 0, -40, INK, 4);
  circ(c, 0, -42, 5, C.yellow, INK, 3);
  c.restore();

  // the watchers inside
  const alert = drift > 0.5;
  robot(c, tx - 44, 340, { s: 0.52, color: C.teal, armF: 1.4 + (alert ? Math.sin(time * 14) * 0.5 : 0), armB: 0.8, time, eye: alert ? 'alert' : 'normal', lit: alert && Math.sin(time * 12) > 0 });
  const writing = t > 83 && t < 84;
  person(c, tx + 46, 340, { s: 0.52, shirt: C.orange, hat: C.cream, hatType: 'cap', f: -1, armF: writing ? 1.5 + Math.sin(time * 20) * 0.2 : t > 84 && t < 84.6 ? 2.4 : 0.6, armB: 0.2 });
  bubble(c, tx - 70, 262, 'alert', seg(t, 81.6, 81.9) * (1 - seg(t, 83.1, 83.5)), -1);
  bubble(c, tx + 74, 262, 'yes', seg(t, 82.7, 83) * (1 - seg(t, 84.1, 84.5)));
  st.A.tower.x = tx - 40;
  st.A.tower.y = 160;
}

/** Signals from the car to the tower. */
export function drawTelemetry(c, st, cs) {
  const { t, time } = st;
  if (!cs || t < 69.6 || t > 84.6 || !cs.parts.electrics) return;
  const fade = seg(t, 69.6, 70.4) * (1 - seg(t, 83.8, 84.6));
  const tip = antennaTip(cs.x, cs.y, st.type, cs.s, cs.f);
  const dish = { x: X.tower - 40, y: 150 };
  c.save();
  c.globalAlpha = fade;
  for (let i = 0; i < 3; i++) {
    const k = (time * 0.9 + i / 3) % 1;
    c.globalAlpha = fade * (1 - k);
    c.beginPath();
    c.arc(tip.x, tip.y, 10 + k * 46, -Math.PI * 0.95, -Math.PI * 0.05);
    c.strokeStyle = C.violet;
    c.lineWidth = 5;
    c.lineCap = 'round';
    c.stroke();
  }
  c.globalAlpha = fade;
  for (let i = 0; i < 7; i++) {
    const k = (time * 0.55 + i / 7) % 1;
    const x = lerp(tip.x, dish.x, k);
    const y = lerp(tip.y, dish.y, k) - Math.sin(k * Math.PI) * 90;
    circ(c, x, y, 7, i % 2 ? C.violet : C.yellow, INK, 3);
  }
  c.restore();
}

/** Other one-offs out on the loop road, far away on the hill. */
export function drawTraffic(c, st) {
  const span = X.rampR1 - X.rampL0;
  for (let i = 0; i < 2; i++) {
    const x = X.rampR1 - ((st.time * 150 + i * span * 0.47 + 900) % span);
    car(c, x, hillRoadY(x) + 6, i ? st.prev : st.next, { s: 0.5, f: -1, wheelRot: -st.time * 6, driver: C.skin });
  }
}

export function drawPlane(c, st) {
  const p = planeState(st.t);
  if (!p) return;
  const q = planeState(Math.min(95.59, st.t + 0.05)) || p;
  const rot = Math.atan2(q.y - p.y, q.x - p.x) + Math.PI;
  // dotted trail
  for (let i = 1; i <= 6; i++) {
    const b = planeState(st.t - i * 0.07);
    if (b) circ(c, b.x, b.y, 4.5 - i * 0.5, 'rgba(255,255,255,0.85)', null);
  }
  paperPlane(c, p.x, p.y, rot, 1.25);
  st.A.plane.x = p.x;
  st.A.plane.y = p.y - 26;
}
