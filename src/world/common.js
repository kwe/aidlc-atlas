import * as THREE from 'three';

// ---------------------------------------------------------------------------
// World conventions
//   The journey runs along -Z. We call u = -z the "station": it grows as the
//   lifecycle progresses. Inception sits at low u, Operations at high u.
// ---------------------------------------------------------------------------

export const PALETTE = {
  inception: new THREE.Color('#3fdcff'),
  construction: new THREE.Color('#ff9438'),
  operations: new THREE.Color('#9a7dff'),
  mint: new THREE.Color('#5cffc0'),
  human: new THREE.Color('#fff0d6'),
};

/** Centre line of the valley the whole story follows. Mirrored in GLSL (cxf). */
export function cx(u) {
  return 90 * Math.sin(u * 0.004) + 50 * Math.sin(u * 0.0093 + 1.3);
}

export const STATION = {
  beacon: -780,
  units: -400,
  gate1: -292,
  featuredTower: 20,
  forge: 150,
  gate2: 394,
  spire: 690,
};

export const BEACON = new THREE.Vector3(cx(STATION.beacon), 0, -STATION.beacon);
export const SPIRE = new THREE.Vector3(cx(STATION.spire), 0, -STATION.spire);
export const FORGE = new THREE.Vector3(cx(STATION.forge), 44, -STATION.forge);

export const LANES = [-2, -1, 0, 1, 2];
export const LANE_GAP = 15;

/** World-space point from (offset from valley centre, height, station). */
export function rel(off, y, u) {
  return new THREE.Vector3(cx(u) + off, y, -u);
}

export const sstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const lerp = (a, b, t) => a + (b - a) * t;

// Uniforms shared by every material. Spread `...U` into a material's uniforms:
// the {value} holders stay shared, so one update per frame reaches everything.
export const U = {
  uTime: { value: 0 },
  uHead: { value: -1500 }, // station of the camera: drives reveal + build-up
  uFog: { value: new THREE.Color(0.012, 0.03, 0.05) },
  uPhase: { value: PALETTE.inception.clone() }, // colour of the current phase
  uCA: { value: PALETTE.inception },
  uCB: { value: PALETTE.construction },
  uCC: { value: PALETTE.operations },
  uMint: { value: PALETTE.mint },
  uBeacon: { value: BEACON },
  uSpire: { value: SPIRE },
  uAurora: { value: 0 },
};

export const GLSL_COMMON = /* glsl */ `
  uniform float uTime;
  uniform float uHead;
  uniform vec3 uFog;
  uniform vec3 uPhase;
  uniform vec3 uCA;
  uniform vec3 uCB;
  uniform vec3 uCC;
  uniform vec3 uMint;
  uniform vec3 uBeacon;
  uniform vec3 uSpire;
  uniform float uAurora;

  float cxf(float u) {
    return 90.0 * sin(u * 0.004) + 50.0 * sin(u * 0.0093 + 1.3);
  }

  vec3 phaseColor(float u) {
    float p1 = smoothstep(-350.0, -250.0, u);
    float p2 = smoothstep(350.0, 470.0, u);
    return mix(mix(uCA, uCB, p1), uCC, p2);
  }

  float fogAmt(float dist, float y) {
    float f = 1.0 - exp(-pow(dist * 0.00070, 2.0));
    f *= 1.0 + 0.55 * exp(-max(y, 0.0) / 70.0);
    return clamp(f, 0.0, 1.0);
  }

  float hash11(float p) {
    p = fract(p * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
  }

  float hash21(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  // A Bolt: a hard bright head racing down a lane with a short decaying tail.
  float boltPulse(float u, float lane) {
    float ph = fract((uTime * 92.0 - u) / 310.0 + lane * 0.37);
    return exp(-ph * 15.0);
  }

  float boltZone(float u) {
    return smoothstep(-330.0, -285.0, u) * (1.0 - smoothstep(385.0, 430.0, u));
  }

  // Sky gradient, reused by the water for its reflection.
  vec3 skyColor(vec3 d) {
    float h = d.y;
    vec3 zen = vec3(0.0035, 0.006, 0.017);
    vec3 hor = uFog * 1.75 + uPhase * 0.012;
    vec3 col = mix(hor, zen, pow(clamp(h, 0.0, 1.0), 0.40));
    col = mix(col, uFog, 1.0 - smoothstep(-0.07, 0.0, h));
    float az = max(dot(normalize(d.xz + vec2(1e-5)), vec2(0.0, -1.0)), 0.0);
    col += uPhase * 0.085 * pow(az, 3.0) * exp(-abs(h) * 7.0);
    return col;
  }
`;
