// The Intent: a road map on a board in an empty lot. The destination is marked
// and no route is drawn. The crew parks in a horseshoe round it, the routes go
// on in marker pen, and the middle three Units drive out underneath it.
import * as THREE from 'three';
import { ST, GRID_X, GRID_Z } from '../layout.js';
import { U, SHARED, f } from './shared.js';

// metres. The posts stand between the lines the Units leave on (x = 0, ±3.5
// and ±7.5 at the lot), and the board clears their roofs.
const W = 10.8;
const H = 4.5;
const CLEAR = 2.7;
const POST_X = 5.4;
const LAMPS = 5;
const LAMP_Y = CLEAR + H + 0.14; // the arms bolt to the top of the frame
const LAMP_OUT = 0.85;

// The stretch of city on the map. Along the route the scale is true; across
// it the map is stretched about twice, or the five streets would touch.
const Z0 = ST.lot - 150;
const Z1 = ST.spire + 130;
const X_SPAN = 560;

export function createIntent() {
  const group = new THREE.Group();
  group.position.set(0, 0, ST.lot);

  const steel = new THREE.MeshStandardMaterial({ color: 0x15181d, metalness: 0.6, roughness: 0.55 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const box = (w, h, d, x, y, z, mat = steel) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    group.add(m);
    return m;
  };
  for (const sx of [-1, 1]) {
    box(0.3, CLEAR + H + 0.25, 0.3, sx * POST_X, (CLEAR + H + 0.25) / 2, 0);
    box(0.9, 0.12, 0.9, sx * POST_X, 0.06, 0);
  }
  box(W + 0.24, H + 0.24, 0.1, 0, CLEAR + H / 2, 0);
  for (let i = 0; i < LAMPS; i++) {
    const x = ((i + 0.5) / LAMPS - 0.5) * W;
    for (const sz of [-1, 1]) {
      box(0.05, 0.05, LAMP_OUT, x, LAMP_Y, (sz * LAMP_OUT) / 2);
      box(0.34, 0.07, 0.2, x, LAMP_Y - 0.03, sz * LAMP_OUT, lampMat);
    }
  }

  const paper = new THREE.ShaderMaterial({
    uniforms: { ...U },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${SHARED}
      uniform float uIntent;
      uniform float uInk;
      uniform float uRouteHead;
      uniform float uProposal;
      uniform float uPrune;
      uniform vec3 uUnitColor[5];
      varying vec2 vUv;
      varying vec3 vWorld;
      const vec2 SIZE = vec2(${f(W)}, ${f(H)});

      // 1 inside half-width hw of a line, with a soft edge of e
      float ink(float d, float hw, float e) { return 1.0 - smoothstep(hw, hw + e, d); }

      void main() {
        // b: metres on the board. z, x: the place in the city under that point.
        vec2 b = vUv * SIZE;
        float z = mix(${f(Z0)}, ${f(Z1)}, vUv.x);
        float x = (vUv.y - 0.5) * ${f(X_SPAN)};
        vec2 perM = vec2(SIZE.x / ${f(Z1 - Z0)}, SIZE.y / ${f(X_SPAN)});

        // Printed map: pale blocks, white streets, a blue river, an orange expressway
        vec3 col = vec3(0.8, 0.76, 0.63);
        float gx = abs(mod(x + ${f(GRID_X / 2)}, ${f(GRID_X)}) - ${f(GRID_X / 2)}) * perM.y;
        float gz = abs(mod(z + ${f(GRID_Z / 2)}, ${f(GRID_Z)}) - ${f(GRID_Z / 2)}) * perM.x;
        float street = max(ink(gx, 0.022, 0.012), ink(gz, 0.02, 0.012));
        float river = step(${f(ST.bridge0)}, z) * step(z, ${f(ST.bridge1)});
        street *= 1.0 - river;
        col = mix(col, vec3(0.95, 0.93, 0.86), street);
        col = mix(col, vec3(0.46, 0.63, 0.74), river);
        float lotR = length((vec2(z, x) - vec2(${f(ST.lot)}, 0.0)) * perM);
        col = mix(col, vec3(0.7, 0.68, 0.6), ink(lotR, 0.36, 0.02));
        float road = ink(abs(x) * perM.y, 0.075, 0.012) * step(${f(ST.lanes0)}, z) * step(z, ${f(ST.deploy0)});
        col = mix(col, vec3(0.9, 0.66, 0.3), road);
        float gates = min(abs(z - ${f(ST.gate1)}), abs(z - ${f(ST.gate2)})) * perM.x;
        col = mix(col, vec3(0.7, 0.13, 0.1), ink(gates, 0.03, 0.01) * step(abs(x) * perM.y, 0.34));

        // Where the job starts and where it has to end up
        col = mix(col, vec3(0.72, 0.1, 0.08), ink(abs(lotR - 0.2), 0.035, 0.012) + ink(lotR, 0.07, 0.012));
        vec2 dt = (vec2(z, x) - vec2(${f(ST.towers)}, 0.0)) * perM;
        float mark = min(abs(dt.x - dt.y), abs(dt.x + dt.y)) * 0.707;
        col = mix(col, vec3(0.08, 0.08, 0.1), ink(mark, 0.03, 0.01) * step(max(abs(dt.x), abs(dt.y)), 0.26));
        col = mix(col, vec3(0.08, 0.08, 0.1), ink(abs(length(dt) - 0.44), 0.016, 0.01));

        // The AI's proposals, pencilled out from the lot, and the cuts people make.
        // Same order and timing as the lines on the tarmac in ground.js.
        vec3 glow = vec3(0.0);
        vec2 pl = (vec2(z, x) - vec2(${f(ST.lot)}, 0.0)) * perM;
        float pr = length(pl);
        if (uProposal > 0.001 && pr < 3.2) {
          float ang = atan(pl.y, pl.x);
          for (int k = 0; k < 22; k++) {
            float fk = float(k);
            float th = (hash11(fk * 7.31 + 0.7) - 0.5) * 3.4;
            float grow = clamp((uProposal - fk / 22.0 * 0.7) / 0.3, 0.0, 1.0);
            float len = 0.3 + grow * (0.9 + 1.7 * hash11(fk * 3.7 + 1.0));
            float line = ink(abs(ang - th) * pr, 0.012, 0.008) * step(0.26, pr) * step(pr, len) * step(0.001, grow);
            float cutAt = 0.1 + 0.75 * hash11(fk * 5.13 + 2.0);
            float alive = 1.0 - smoothstep(cutAt, cutAt + 0.05, uPrune);
            float cutFlash = exp(-sq((uPrune - cutAt - 0.02) / 0.035));
            col = mix(col, mix(vec3(0.62, 0.6, 0.52), vec3(0.05, 0.42, 0.32), alive), line * uProposal);
            glow += vec3(1.0, 0.12, 0.06) * cutFlash * line;
          }
        }

        // The five routes, in marker pen, as far as they have been agreed
        float lw = laneW(z);
        float on = step(${f(ST.lot)}, z) * step(z, uRouteHead) * uInk;
        for (int i = 0; i < 5; i++) {
          float d = abs(x - (float(i) - 2.0) * lw) * perM.y;
          float line = ink(d, 0.02, 0.01) * on;
          col = mix(col, uUnitColor[i] * 0.85, line);
          glow += uUnitColor[i] * line * 0.5;
        }

        // Paper that has been folded and unfolded, in a steel frame
        vec2 fold = abs(fract(vUv * vec2(8.0, 2.0)) - 0.5);
        col *= 1.0 - 0.16 * (smoothstep(0.46, 0.5, fold.x) + smoothstep(0.46, 0.5, fold.y));
        col *= 0.94 + 0.06 * step(0.5, fract(vUv.x * 4.0)) + 0.05 * (vnoise(b * 9.0) - 0.5);
        vec2 edge = min(b, SIZE - b);
        col = mix(vec3(0.03), col, smoothstep(0.05, 0.07, min(edge.x, edge.y)));

        // Lit from the row of lamps along the top edge
        float down = SIZE.y - b.y;
        float pool = 0.0;
        for (int i = 0; i < ${LAMPS}; i++) {
          float lx = (float(i) + 0.5) / ${f(LAMPS)} * SIZE.x;
          pool += exp(-sq((b.x - lx) / (0.7 + 0.42 * down)));
        }
        vec3 light = vec3(1.0, 0.88, 0.7) * min(uIntent, 1.5) * pool * (0.5 + 0.5 * exp(-down * 0.3)) * 0.82;
        light += uGlow * 1.4 + vec3(0.012, 0.014, 0.02);
        gl_FragColor = vec4(applyFog(col * light + glow * min(uIntent, 1.5), vWorld), 1.0);
      }
    `,
  });
  for (const sz of [-1, 1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), paper);
    face.position.set(0, CLEAR + H / 2, sz * 0.09); // clear of the backing, or the two fight for depth
    if (sz < 0) face.rotation.y = Math.PI;
    group.add(face);
  }

  /** @param level how brightly the board is lit, from world().intent; @param glows the shared glow pool */
  function update(level, glows) {
    const on = Math.min(level, 1.5);
    lampMat.color.setRGB(5.5 * on, 4.6 * on, 3.3 * on);
    for (let i = 0; i < LAMPS; i++) {
      const x = ((i + 0.5) / LAMPS - 0.5) * W;
      for (const sz of [-1, 1]) glows.add(x, LAMP_Y - 0.1, ST.lot + sz * LAMP_OUT, 1.1 * on, 0.9 * on, 0.62 * on, 1.5, 0.7, 0);
    }
  }
  return { group, update, top: CLEAR + H };
}
