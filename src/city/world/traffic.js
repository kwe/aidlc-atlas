// The rest of the city, going about its night: head and tail lights on the
// avenues either side of the story and up on the orbital road. Lights only,
// placed as a pure function of timeline time.

import { ST, GRID_X, hash } from '../layout.js';
import { ORBITAL } from '../choreo.js';

const Z0 = -1180;
const Z1 = 1640;
const SPAN = Z1 - Z0;

export function createTraffic(count = 84, orbital = 16) {
  const cars = [];
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const k = 3 + Math.floor(hash(i * 3.1 + 1) * 7);
    const dir = hash(i * 5.7 + 2) > 0.5 ? 1 : -1;
    cars.push({ x: side * k * GRID_X + dir * 1.9, dir, speed: 11 + hash(i * 7.3 + 3) * 9, z0: hash(i * 9.1 + 4) * SPAN });
  }
  const ring = [];
  for (let i = 0; i < orbital; i++) {
    const dir = i % 2 ? 1 : -1;
    ring.push({ dir, speed: 19 + hash(i * 4.3 + 8) * 8, z0: hash(i * 6.1 + 9) * (ORBITAL.z1 - ORBITAL.z0) });
  }

  const lamps = (glows, x, y, z, dir, cam) => {
    const dz = cam.z - z;
    const dx = cam.x - x;
    if (dz * dz + dx * dx > 1100 * 1100) return;
    const facing = dz * dir > 0;
    for (const s of [-0.62, 0.62]) {
      if (facing) glows.add(x + s, y, z, 1.5, 1.4, 1.2, 0.5, 0.26, 0.5);
      else glows.add(x + s, y, z, 1.5, 0.07, 0.05, 0.4, 0.2, 0.25);
    }
  };

  return {
    update(t, glows, cam) {
      for (const c of cars) {
        const z = Z0 + ((((c.z0 + c.dir * c.speed * t) % SPAN) + SPAN) % SPAN);
        if (z > ST.bridge0 - 30 && z < ST.bridge1 + 30) continue; // no avenue crosses the river
        lamps(glows, c.x, 0.62, z, c.dir, cam);
      }
      const len = ORBITAL.z1 - ORBITAL.z0;
      for (const c of ring) {
        const z = ORBITAL.z0 + ((((c.z0 + c.dir * c.speed * t) % len) + len) % len);
        lamps(glows, ORBITAL.x(z) + c.dir * 2.2, ORBITAL.y + 0.7, z, c.dir, cam);
      }
    },
  };
}
