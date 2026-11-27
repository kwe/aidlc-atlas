import * as THREE from 'three';
import { BEACON, SPIRE, FORGE, PALETTE, U, GLSL_COMMON } from './common.js';
import { mulberry32 } from './noise.js';

/** Drifting motes that wrap around the camera: depth, scale and speed cues. */
export function createMotes(pixelRatio) {
  const rand = mulberry32(5);
  const N = 9000;
  const seed = new Float32Array(N * 3);
  const extra = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    seed[i * 3] = rand();
    seed[i * 3 + 1] = rand();
    seed[i * 3 + 2] = rand();
    extra[i] = rand();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(seed, 3));
  geo.setAttribute('aExtra', new THREE.BufferAttribute(extra, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uPx: { value: pixelRatio }, uBox: { value: new THREE.Vector3(620, 190, 620) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform float uPx;
      uniform vec3 uBox;
      attribute float aExtra;
      varying vec3 vCol;
      varying float vA;
      void main() {
        vec3 p = position * uBox;
        p.x += sin(uTime * 0.21 + aExtra * 40.0) * 6.0;
        p.y += uTime * (0.8 + aExtra * 2.2);
        p.z += uTime * (aExtra - 0.5) * 5.0;
        // Wrap horizontally around the camera, vertically above the ground.
        p.xz = mod(p.xz - cameraPosition.xz, uBox.xz) - 0.5 * uBox.xz + cameraPosition.xz;
        p.y = mod(p.y, uBox.y) + 1.0;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float dist = -mv.z;
        float tw = 0.5 + 0.5 * sin(uTime * (1.0 + aExtra * 3.0) + aExtra * 90.0);
        vA = (0.25 + 0.75 * tw) * smoothstep(2.0, 14.0, dist) * (1.0 - smoothstep(180.0, 310.0, dist));
        vA *= 1.0 - smoothstep(60.0, 190.0, p.y) * 0.8;
        vCol = mix(phaseColor(-p.z), vec3(1.0), 0.25 + 0.3 * aExtra);
        gl_PointSize = clamp((0.8 + aExtra * 1.6) * uPx * 150.0 / max(dist, 1.0), 1.0, 9.0 * uPx);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vCol;
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = 1.0 - smoothstep(0.0, 0.5, d);
        gl_FragColor = vec4(vCol * a * a * vA * 0.5, 1.0);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}

/** Sparks rising in the beams and around the forge. */
export function createSparks(pixelRatio) {
  const rand = mulberry32(31);
  const sources = [
    { at: new THREE.Vector3(BEACON.x, 4, BEACON.z), n: 520, radius: 5, rise: 300, color: PALETTE.inception, speed: 0.07 },
    { at: new THREE.Vector3(FORGE.x, 4, FORGE.z), n: 520, radius: 26, rise: 90, color: PALETTE.construction, speed: 0.16 },
    { at: new THREE.Vector3(SPIRE.x, 20, SPIRE.z), n: 620, radius: 12, rise: 330, color: PALETTE.operations, speed: 0.06 },
  ];
  const total = sources.reduce((s, x) => s + x.n, 0);
  const origin = new Float32Array(total * 3);
  const params = new Float32Array(total * 4); // seed, radius, rise, speed
  const color = new Float32Array(total * 3);
  let i = 0;
  for (const s of sources) {
    for (let j = 0; j < s.n; j++, i++) {
      origin.set([s.at.x, s.at.y, s.at.z], i * 3);
      params.set([rand(), s.radius * Math.sqrt(rand()), s.rise * (0.5 + 0.5 * rand()), s.speed * (0.6 + 0.8 * rand())], i * 4);
      color.set([s.color.r, s.color.g, s.color.b], i * 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(origin, 3));
  geo.setAttribute('aParams', new THREE.BufferAttribute(params, 4));
  geo.setAttribute('aColor', new THREE.BufferAttribute(color, 3));

  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uPx: { value: pixelRatio } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPx;
      attribute vec4 aParams;
      attribute vec3 aColor;
      varying vec3 vCol;
      varying float vA;
      void main() {
        float life = fract(aParams.x + uTime * aParams.w);
        float ang = aParams.x * 61.0 + life * 2.4;
        float rad = aParams.y * (0.35 + 0.65 * (1.0 - life));
        vec3 p = position + vec3(cos(ang) * rad, life * aParams.z, sin(ang) * rad);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float dist = -mv.z;
        vA = sin(life * 3.14159) * (1.0 - smoothstep(500.0, 1100.0, dist));
        vCol = aColor;
        gl_PointSize = clamp(uPx * 260.0 / max(dist, 1.0), 1.0, 7.0 * uPx);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vCol;
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = 1.0 - smoothstep(0.0, 0.5, d);
        gl_FragColor = vec4(mix(vCol, vec3(1.0), 0.25) * a * a * vA * 1.0, 1.0);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}
