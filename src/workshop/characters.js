import { C, INK, rr, circ, limb, line, poly, shape } from './draw.js';

/**
 * A person. (x, y) is where the feet are.
 * Arm angles are measured from hanging straight down: PI/2 points forward,
 * PI points straight up.
 */
export function person(c, x, y, o = {}) {
  const {
    s = 1,
    f = 1,
    shirt = C.blue,
    hat = C.yellow,
    skin = C.skin,
    walk = null,
    bob = 0,
    armF = 0.25,
    armB = -0.25,
    hold = null,
    mood = 'smile',
    hatType = 'hard',
    blink = false,
  } = o;
  c.save();
  c.translate(x, y);
  c.scale(s * f, s);
  const sw = walk === null ? 0 : Math.sin(walk) * 11;
  const by = (walk === null ? 0 : -Math.abs(Math.sin(walk)) * 4) + bob;

  // legs and shoes
  limb(c, -9, -46 + by, -9 - sw, -4, C.dark, 9);
  limb(c, 9, -46 + by, 9 + sw, -4, C.dark, 9);
  rr(c, -9 - sw - 7, -9, 19, 9, 4, INK, null);
  rr(c, 9 + sw - 7, -9, 19, 9, 4, INK, null);

  const arm = (sx, a, front) => {
    const L = 38;
    const hx = sx + Math.sin(a) * L;
    const hy = -90 + by + Math.cos(a) * L;
    limb(c, sx, -90 + by, hx, hy, shirt, 9);
    circ(c, hx, hy, 6.5, skin, INK, 3);
    if (front && hold) hold(c, hx, hy);
  };

  arm(-6, armB, false);
  rr(c, -22, -102 + by, 44, 60, 16, shirt);
  // head
  circ(c, 2, -124 + by, 22, skin);
  // face
  if (blink) {
    line(c, 6, -126 + by, 12, -126 + by, INK, 3);
  } else {
    circ(c, 9, -127 + by, 2.8, INK, null);
    circ(c, -3, -127 + by, 2.8, INK, null);
  }
  c.beginPath();
  if (mood === 'wow') c.arc(5, -114 + by, 4.5, 0, Math.PI * 2);
  else if (mood === 'flat') {
    c.moveTo(-1, -114 + by);
    c.lineTo(10, -114 + by);
  } else c.arc(4, -118 + by, 8, 0.25, Math.PI - 0.45);
  shape(c, mood === 'wow' ? INK : null, INK, 3);

  // hat
  if (hatType === 'hard') {
    c.beginPath();
    c.arc(2, -132 + by, 23, Math.PI, 0);
    c.closePath();
    shape(c, hat);
    rr(c, -24, -135 + by, 58, 8, 4, hat);
  } else if (hatType === 'cap') {
    c.beginPath();
    c.arc(2, -133 + by, 22, Math.PI, 0);
    c.closePath();
    shape(c, hat);
    rr(c, 8, -137 + by, 30, 7, 3.5, hat);
  } else if (hatType === 'beret') {
    c.beginPath();
    c.ellipse(-2, -144 + by, 27, 11, -0.15, 0, Math.PI * 2);
    shape(c, hat);
    line(c, -2, -155 + by, 1, -161 + by, INK, 3.5);
  } else if (hatType === 'hair') {
    c.beginPath();
    c.arc(2, -130 + by, 23, Math.PI * 0.95, Math.PI * 2.05);
    c.closePath();
    shape(c, hat);
  }
  arm(8, armF, true);
  c.restore();
}

/** A friendly workshop robot: the AI. (x, y) is where the wheel touches. */
export function robot(c, x, y, o = {}) {
  const { s = 1, f = 1, color = C.teal, bob = 0, armF = 0.5, armB = -0.2, eye = 'normal', lit = false, hold = null, time = 0 } = o;
  c.save();
  c.translate(x, y);
  c.scale(s * f, s);
  const by = bob;
  circ(c, 0, -15, 15, C.dark);
  circ(c, 0, -15, 5, C.steelLight, INK, 3);
  line(c, 0, -30, 0, -42 + by, INK, 9);

  const arm = (sx, a, front) => {
    const L = 36;
    const hx = sx + Math.sin(a) * L;
    const hy = -78 + by + Math.cos(a) * L;
    limb(c, sx, -78 + by, hx, hy, C.steelLight, 8);
    c.save();
    c.translate(hx, hy);
    c.rotate(-a + Math.PI / 2);
    c.beginPath();
    c.arc(6, 0, 7, -2.1, 2.1);
    shape(c, null, INK, 4.5);
    c.restore();
    if (front && hold) hold(c, hx, hy);
  };

  arm(-8, armB, false);
  rr(c, -29, -96 + by, 58, 56, 13, color);
  rr(c, -15, -84 + by, 30, 18, 5, C.cream, INK, 3);
  circ(c, -7, -75 + by, 3, lit ? C.yellow : C.red, null);
  circ(c, 3, -75 + by, 3, C.green, null);
  line(c, 0, -96 + by, 0, -104 + by, INK, 8);
  // head
  rr(c, -26, -138 + by, 52, 36, 11, C.steelLight);
  rr(c, -19, -131 + by, 38, 21, 9, INK, null);
  const eyeC = eye === 'alert' ? C.orange : '#7ff5e1';
  if (eye === 'happy') {
    c.beginPath();
    c.arc(-8, -118 + by, 5, Math.PI, 0);
    c.moveTo(13, -118 + by);
    c.arc(8, -118 + by, 5, 0, Math.PI, true);
    c.strokeStyle = eyeC;
    c.lineWidth = 3.5;
    c.stroke();
  } else {
    const blink = Math.sin(time * 1.3 + x) > 0.985 ? 0.15 : 1;
    c.fillStyle = eyeC;
    c.beginPath();
    c.ellipse(-8, -120.5 + by, 4.5, 5.5 * blink, 0, 0, Math.PI * 2);
    c.ellipse(8, -120.5 + by, 4.5, 5.5 * blink, 0, 0, Math.PI * 2);
    c.fill();
  }
  // antenna
  line(c, 0, -138 + by, 0, -152 + by, INK, 4);
  circ(c, 0, -156 + by, 6, lit ? C.yellow : C.red, INK, 3);
  if (lit) {
    c.strokeStyle = C.yellow;
    c.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.62;
      c.beginPath();
      c.moveTo(Math.cos(a) * 11, -156 + by + Math.sin(a) * 11);
      c.lineTo(Math.cos(a) * 18, -156 + by + Math.sin(a) * 18);
      c.stroke();
    }
  }
  arm(10, armF, true);
  c.restore();
}

/** A clipboard to hold. */
export function clipboard(c, hx, hy, ticks = 0) {
  c.save();
  c.translate(hx + 4, hy - 6);
  c.rotate(-0.12);
  rr(c, -13, -19, 27, 36, 4, C.wood, INK, 3.5);
  rr(c, -9, -14, 19, 28, 2, C.white, INK, 2);
  rr(c, -6, -22, 13, 7, 2, C.steel, INK, 2.5);
  c.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    if (i < ticks) {
      c.moveTo(-6, -7 + i * 8);
      c.lineTo(-3, -4 + i * 8);
      c.lineTo(3, -10 + i * 8);
      c.strokeStyle = C.green;
      c.lineWidth = 3;
    } else {
      c.moveTo(-5, -6 + i * 8);
      c.lineTo(6, -6 + i * 8);
      c.strokeStyle = C.grey;
      c.lineWidth = 2;
    }
    c.stroke();
  }
  c.restore();
}

/** The napkin: a scribbled sketch of the car somebody wants. */
export function napkin(c, x, y, s = 1, rot = 0, car = 'camper') {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(s, s);
  poly(c, [[-26, -19], [24, -21], [27, 18], [-24, 20]], C.white, INK, 3.5);
  c.strokeStyle = C.navy;
  c.lineWidth = 2.6;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  if (car === 'racer') {
    c.moveTo(-18, 7);
    c.lineTo(-18, 0);
    c.lineTo(-7, -2);
    c.quadraticCurveTo(-1, -11, 6, -2);
    c.lineTo(18, 2);
    c.lineTo(18, 7);
  } else if (car === 'icecream') {
    c.moveTo(-18, 7);
    c.lineTo(-18, -11);
    c.lineTo(6, -11);
    c.lineTo(6, -5);
    c.lineTo(14, -5);
    c.lineTo(18, 1);
    c.lineTo(18, 7);
  } else {
    c.moveTo(-18, 7);
    c.lineTo(-18, -8);
    c.quadraticCurveTo(-18, -11, -14, -11);
    c.lineTo(8, -11);
    c.lineTo(15, -1);
    c.lineTo(19, 0);
    c.lineTo(19, 7);
  }
  c.closePath();
  c.stroke();
  c.beginPath();
  c.arc(-10, 8, 4.5, 0, Math.PI * 2);
  c.moveTo(15.5, 8);
  c.arc(11, 8, 4.5, 0, Math.PI * 2);
  c.stroke();
  c.restore();
}

/** A folded paper plane pointing left. */
export function paperPlane(c, x, y, rot = 0, s = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(s, s);
  poly(c, [[-30, 0], [26, -15], [12, 1], [26, 13]], C.white, INK, 3.5);
  poly(c, [[-30, 0], [12, 1], [16, 12]], C.steelLight, INK, 3);
  c.restore();
}
