import * as THREE from 'three';
import { CARS } from '../choreo.js';
import { ST, LANE, SPREAD, TOLL, DEPLOY, UNIT_COLORS, COLORS, LAMP_Z0, LAMP_Z1 } from '../layout.js';

export const MAX_CARS = CARS;

// A number as a GLSL float literal: 3 becomes 3.0
export const f = (n) => (Number.isInteger(n) ? `${n}.0` : String(n));
const vec4s = (n, fill) => Array.from({ length: n }, () => new THREE.Vector4(...fill));

/** Uniforms shared by every material. Spread `...U` into a material's uniforms. */
export const U = {
  uTime: { value: 0 }, // wall clock: rain, shimmer, nothing that tells the story
  uT: { value: 0 }, // timeline time
  uFog: { value: new THREE.Color(0.012, 0.016, 0.03) },
  uGlow: { value: new THREE.Color(0.07, 0.05, 0.08) },
  uFogDensity: { value: 0.0012 },
  // Per car: (x, z, forward x, forward z) and (underglow rgb, headlights 0..1)
  uCarPos: { value: vec4s(MAX_CARS, [0, -1e5, 0, 1]) },
  uCarLight: { value: vec4s(MAX_CARS, [0, 0, 0, 0]) },
  uUnitColor: { value: UNIT_COLORS.map((c) => new THREE.Color(c)) },
  uMint: { value: new THREE.Color(COLORS.mint) },
  uIntent: { value: 1 }, // how brightly the Intent's map board is lit
  uInk: { value: 1 }, // the routes drawn on it, wiped for the next job
  uRouteHead: { value: -1e5 }, // station the route lines have been drawn to
  uProposal: { value: 0 }, // the AI's proposals fanning out across the lot
  uPrune: { value: 0 }, // people cutting them back to five
  uDeploy: { value: [0, 0, 0, 0, 0] }, // each Unit's tower coming alive
  uLive: { value: 0 }, // downtown after deployment
};

/** GLSL shared by every shader: noise, the road layout, lamps and fog. */
export const SHARED = /* glsl */ `
  // pow() is undefined for a negative base, so squares are written out
  float sq(float v) { return v * v; }
  #define MAX_CARS ${MAX_CARS}
  uniform float uTime;
  uniform float uT;
  uniform vec3 uFog;
  uniform vec3 uGlow;
  uniform float uFogDensity;

  float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
  float hash21(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float a = 0.5, s = 0.0;
    for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.7; a *= 0.5; }
    return s;
  }

  // Spacing between neighbouring Unit lanes. Mirrors laneW() in layout.js.
  float laneW(float z) {
    float a = smoothstep(${f(ST.fan0)}, ${f(ST.fan1)}, z);
    float b = smoothstep(${f(ST.merge0)}, ${f(ST.merge1)}, z);
    float c = smoothstep(${f(ST.lanes0)}, ${f(ST.lanes1)}, z);
    float d = smoothstep(${f(ST.deploy0)}, ${f(ST.deploy1)}, z);
    return ${f(LANE)} + ${f(SPREAD - LANE)} * a * (1.0 - b) + ${f(TOLL - LANE)} * b * (1.0 - c) + ${f(DEPLOY - LANE)} * d;
  }

  // Lamp colour along the route follows the phases: cool, sodium, violet.
  vec3 lampTint(float z) {
    vec3 cool = vec3(0.62, 0.86, 1.0);
    vec3 sodium = vec3(1.0, 0.56, 0.2);
    vec3 violet = vec3(0.74, 0.66, 1.0);
    vec3 c = mix(cool, sodium, smoothstep(${f(ST.gate1 - 40)}, ${f(ST.gate1 + 60)}, z));
    return mix(c, violet, smoothstep(${f(ST.gate2 - 40)}, ${f(ST.gate2 + 60)}, z));
  }

  float lampFalloff(vec3 wp, vec3 n, vec3 lp) {
    vec3 l = lp - wp;
    float d2 = dot(l, l);
    return max(dot(n, l) * inversesqrt(d2), 0.0) * 300.0 / (d2 + 30.0);
  }

  // Street lamps are placed by arithmetic, so their light needs no light objects.
  // Mirrors lampPosts() in layout.js, including the 40 m spacing and the gap at gate 2.
  vec3 lamps(vec3 wp, vec3 n) {
    vec3 sum = vec3(0.0);
    float z = wp.z;
    if (z > ${f(LAMP_Z0 - 60)} && z < ${f(LAMP_Z1 + 60)} && abs(wp.x) < 60.0) {
      float zl = floor(z / 40.0 + 0.5) * 40.0;
      for (int k = -1; k <= 1; k++) {
        float lz = zl + float(k) * 40.0;
        float on = step(${f(LAMP_Z0 - 5)}, lz) * step(lz, ${f(LAMP_Z1 + 5)}) * step(30.0, abs(lz - ${f(ST.gate2)}));
        vec3 tint = lampTint(lz);
        sum += tint * on * (lampFalloff(wp, n, vec3(-10.2, 9.5, lz)) + lampFalloff(wp, n, vec3(10.2, 9.5, lz)));
      }
    }
    if (z > -840.0 && z < -520.0 && abs(wp.x) < 130.0) {
      float xi = floor(wp.x / ${f(SPREAD)} + 0.5) * ${f(SPREAD)};
      float zl = floor(z / 40.0 + 0.5) * 40.0;
      for (int k = -1; k <= 1; k++) {
        float lz = zl + float(k) * 40.0;
        float on = step(-785.0, lz) * step(lz, -575.0);
        float side = mod(floor(lz / 40.0 + 0.5), 2.0) < 0.5 ? 1.0 : -1.0;
        sum += vec3(0.62, 0.86, 1.0) * on * lampFalloff(wp, n, vec3(xi + side * 3.2, 7.5, lz));
      }
    }
    return sum;
  }

  // One function for the sky and for fog, so distance fades into the sky exactly.
  vec3 atmosphere(vec3 dir) {
    float h = clamp(dir.y, 0.0, 1.0);
    vec3 c = mix(uGlow, uFog, 1.0 - exp(-h * 5.0));
    return c + uGlow * 0.6 * exp(-abs(dir.y) * 22.0);
  }

  vec3 applyFog(vec3 col, vec3 wp) {
    vec3 v = wp - cameraPosition;
    float d = length(v);
    float thin = exp(-max(0.0, 0.5 * (wp.y + cameraPosition.y)) * 0.0035);
    float fogged = 1.0 - exp(-d * uFogDensity * thin);
    return mix(col, atmosphere(v / max(d, 1e-3)), fogged);
  }
`;
