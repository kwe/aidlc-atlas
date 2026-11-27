import * as THREE from 'three';
import { U, GLSL_COMMON } from './common.js';
import { mulberry32 } from './noise.js';

/** Sky dome + stars. The returned group should follow the camera. */
export function createSky(pixelRatio) {
  const group = new THREE.Group();

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(3600, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: { ...U },
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 col = skyColor(d);
          // A faint band of dust across the sky
          float band = exp(-pow((d.y - 0.35 - d.x * 0.35) * 3.2, 2.0));
          float dust = vnoise(d.xz * 5.0 + d.y * 3.0) * vnoise(d.zy * 11.0 + 4.0);
          col += vec3(0.010, 0.014, 0.030) * band * (0.4 + 1.6 * dust) * smoothstep(0.0, 0.25, d.y);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  group.add(dome);

  // Stars
  const rand = mulberry32(2024);
  const N = 3200;
  const pos = new Float32Array(N * 3);
  const seed = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    const y = rand() * 0.98 + 0.02;
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(1 - y * y);
    pos[i * 3] = Math.cos(a) * r * 3300;
    pos[i * 3 + 1] = y * 3300;
    pos[i * 3 + 2] = Math.sin(a) * r * 3300;
    seed[i * 2] = rand();
    seed[i * 2 + 1] = Math.pow(rand(), 5.0);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
  const stars = new THREE.Points(
    sg,
    new THREE.ShaderMaterial({
      uniforms: { ...U, uPx: { value: pixelRatio } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uPx;
        attribute vec2 aSeed;
        varying float vA;
        void main() {
          float tw = 0.7 + 0.3 * sin(uTime * (0.8 + aSeed.x * 2.5) + aSeed.x * 60.0);
          vA = (0.25 + 1.6 * aSeed.y) * tw * smoothstep(0.0, 0.12, normalize(position).y);
          gl_PointSize = (1.1 + 2.6 * aSeed.y) * uPx;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = 1.0 - smoothstep(0.0, 0.5, d);
          gl_FragColor = vec4(vec3(0.75, 0.86, 1.0) * vA * a, 1.0);
        }
      `,
    })
  );
  stars.renderOrder = -9;
  stars.frustumCulled = false;
  group.add(stars);

  return group;
}

/** Aurora curtains hanging over the Operations bay. Fixed in the world. */
export function createAurora() {
  const group = new THREE.Group();
  const ribbons = [
    { u: 1250, y: 300, h: 520, len: 2600, bend: 260, phase: 0.0 },
    { u: 1520, y: 380, h: 640, len: 3000, bend: -320, phase: 2.1 },
    { u: 1020, y: 260, h: 380, len: 1700, bend: 180, phase: 4.4 },
  ];

  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aPhase;
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        vUv = uv;
        vPhase = aPhase;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        float x = vUv.x * 46.0 + vPhase * 9.0;
        float rays = vnoise(vec2(x + uTime * 0.06, uTime * 0.05 + vPhase));
        rays *= 0.5 + vnoise(vec2(x * 3.7 - uTime * 0.11, 3.0 + vPhase));
        float fold = vnoise(vec2(vUv.x * 6.0 - uTime * 0.03, vPhase * 3.0));
        float lower = smoothstep(0.0, 0.05 + 0.08 * fold, vUv.y);
        float vy = clamp(vUv.y, 0.0, 1.0);
        float a = rays * lower * pow(1.0 - vy, 2.4);
        a *= smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
        vec3 col = mix(uMint, uCC, pow(vy, 0.55));
        gl_FragColor = vec4(col * a * 0.85 * uAurora, 1.0);
      }
    `,
  });

  for (const r of ribbons) {
    const SEG = 160;
    const pos = new Float32Array((SEG + 1) * 2 * 3);
    const uv = new Float32Array((SEG + 1) * 2 * 2);
    const ph = new Float32Array((SEG + 1) * 2);
    const idx = [];
    for (let i = 0; i <= SEG; i++) {
      const s = i / SEG;
      const x = (s - 0.5) * r.len;
      const wav = Math.sin(s * 9.0 + r.phase) * 70 + Math.sin(s * 23.0 + r.phase * 2.0) * 22;
      const z = -(r.u + r.bend * Math.cos((s - 0.5) * Math.PI) + wav);
      for (let j = 0; j < 2; j++) {
        const k = i * 2 + j;
        pos[k * 3] = x;
        pos[k * 3 + 1] = r.y + j * r.h;
        pos[k * 3 + 2] = z;
        uv[k * 2] = s;
        uv[k * 2 + 1] = j;
        ph[k] = r.phase;
      }
      if (i < SEG) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    m.renderOrder = -5;
    group.add(m);
  }
  return group;
}
