// The radar in the corner: the route, the checkpoints and everyone on the job,
// drawn from the same functions that place them in the world.

import { ST, UNIT_COLORS, COLORS, GRID_X, GRID_Z, RING_R, laneX, clamp } from './layout.js';
import { carPose, CARS, AI, ORBITAL, T, world } from './choreo.js';

const TAU = Math.PI * 2;
const SCALE = 0.4; // pixels per metre

export function createMinimap(canvas) {
  const S = 176; // CSS pixels; matches #radar canvas in style.css
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = canvas.height = S * dpr;
  const ctx = canvas.getContext('2d');
  const R = S / 2;

  /** @param focus world point at the centre of the map; @param phase the phase colour */
  function draw(t, focus, phase) {
    const w = world(t);
    // +Z is up the map, so +X runs to the left: the city seen from above, not mirrored
    const X = (wx) => R - (wx - focus.x) * SCALE;
    const Y = (wz) => R - (wz - focus.z) * SCALE;
    const span = R / SCALE + 20;
    const z0 = focus.z - span;
    const z1 = focus.z + span;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath();
    ctx.arc(R, R, R - 2, 0, TAU);
    ctx.clip();
    ctx.fillStyle = 'rgba(6, 9, 16, 0.78)';
    ctx.fillRect(0, 0, S, S);

    // The river
    ctx.fillStyle = 'rgba(40, 70, 120, 0.42)';
    ctx.fillRect(0, Y(ST.bridge1), S, (ST.bridge1 - ST.bridge0) * SCALE);

    // The grid
    ctx.strokeStyle = 'rgba(190, 205, 230, 0.13)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = Math.ceil((focus.x - span) / GRID_X) * GRID_X; gx < focus.x + span; gx += GRID_X) {
      ctx.moveTo(X(gx), 0);
      ctx.lineTo(X(gx), S);
    }
    for (let gz = Math.ceil(z0 / GRID_Z) * GRID_Z; gz < z1; gz += GRID_Z) {
      if (gz > ST.bridge0 && gz < ST.bridge1) continue;
      ctx.moveTo(0, Y(gz));
      ctx.lineTo(S, Y(gz));
    }
    ctx.stroke();

    // The orbital road and the interchange
    ctx.strokeStyle = 'rgba(190, 205, 230, 0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let z = Math.max(z0, ORBITAL.z0); z <= Math.min(z1, ORBITAL.z1); z += 12) ctx.lineTo(X(ORBITAL.x(z)), Y(z));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(X(0), Y(ST.ring), RING_R * SCALE, 0, TAU);
    ctx.stroke();

    // The five routes: grey until they are agreed, then each in its Unit's colour
    const a = clamp(z0, ST.lot + 13, ST.stop);
    const b = clamp(z1, ST.lot + 13, ST.stop);
    for (let i = 0; i < 5; i++) {
      for (const lit of [false, true]) {
        const end = lit ? Math.min(b, w.routeHead) : b;
        if (end <= a) continue;
        ctx.strokeStyle = lit ? UNIT_COLORS[i] : 'rgba(210, 220, 240, 0.28)';
        ctx.lineWidth = lit ? 2 : 1.4;
        ctx.beginPath();
        for (let z = a; z < end; z += 8) ctx.lineTo(X(laneX(i, z)), Y(z));
        ctx.lineTo(X(laneX(i, end)), Y(end));
        ctx.stroke();
      }
    }

    // Checkpoints and gantries
    const bar = (z, half, color, width = 3) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(X(-half), Y(z));
      ctx.lineTo(X(half), Y(z));
      ctx.stroke();
    };
    bar(ST.gate1, 24, w.gate1 > 0.5 ? '#38ff8e' : '#ff3a2c');
    bar(ST.gate2, 16, w.gate2 > 0.5 ? '#38ff8e' : '#ff3a2c');
    ST.gantry.forEach((z, k) => bar(z, 13, w.gantry[k] > 0.5 ? COLORS.mint : 'rgba(255, 165, 58, 0.9)', 2));

    // The Intent
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    ctx.strokeStyle = COLORS.inception;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(X(0), Y(ST.lot), 4 + pulse * 3 * w.intent, 0, TAU);
    ctx.stroke();

    // Everyone on the job
    for (let j = 0; j < CARS; j++) {
      const p = carPose(j, t);
      if (!p) continue;
      ctx.save();
      ctx.translate(X(p.x), Y(p.z));
      ctx.rotate(-p.heading);
      ctx.fillStyle = j < 5 ? UNIT_COLORS[j] : j === AI ? COLORS.mint : '#f4f6fa';
      ctx.beginPath();
      ctx.moveTo(0, -5.2);
      ctx.lineTo(3.4, 3.6);
      ctx.lineTo(0, 1.8);
      ctx.lineTo(-3.4, 3.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // What came back from Operations
    if (w.pulse >= 0) {
      const z = ORBITAL.z1 + (ORBITAL.z0 - ORBITAL.z1) * w.pulse;
      ctx.fillStyle = COLORS.mint;
      ctx.beginPath();
      ctx.arc(X(ORBITAL.x(z)), Y(z), 3.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Where to next: a diamond, held on the rim until it is on the map
    // Back to the lot from 96.6, the cut to the pulse on the orbital road
    const next = t < T.depart || t > 96.6 ? [0, ST.lot] : w.gate1 < 0.5 ? [0, ST.gate1] : w.gate2 < 0.5 ? [0, ST.gate2] : [0, ST.towers - 20];
    let dx = -(next[0] - focus.x) * SCALE;
    let dy = -(next[1] - focus.z) * SCALE;
    const d = Math.hypot(dx, dy);
    const lim = R - 9;
    if (d > lim) {
      dx *= lim / d;
      dy *= lim / d;
    }
    ctx.save();
    ctx.translate(R + dx, R + dy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffd84a';
    ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();

    // Rim
    ctx.strokeStyle = phase;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(R, R, R - 2, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(240, 246, 255, 0.9)';
    ctx.font = '600 9px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', R, 13);
  }

  return { draw };
}
