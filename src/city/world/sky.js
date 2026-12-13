// Overcast night sky lit from below by the city, and the rain falling out of it.

import * as THREE from 'three';
import { U, SHARED } from './shared.js';

export function createSky() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U },
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position * 3000.0 + cameraPosition, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${SHARED}
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = atmosphere(d);
        // Low cloud, underlit by the streets
        float h = max(d.y, 0.02);
        vec2 uv = d.xz / h * 0.35 + vec2(uTime * 0.004, 0.0);
        float cl = fbm(uv * 1.6) * fbm(uv * 0.5 + 4.0);
        col += uGlow * 1.5 * smoothstep(0.12, 0.5, cl) * exp(-h * 2.2) * smoothstep(0.0, 0.12, d.y);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}

/**
 * Rain is a box of streaks that travels with the camera. Each streak's place
 * is a hash wrapped into the box, so there is no particle state to keep.
 */
export function createRain(count = 5200) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 2, 1, 3]);
  const seed = new Float32Array(count * 3);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 3));
  geo.instanceCount = count;

  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uSpeed: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSpeed;
      attribute vec3 aSeed;
      varying float vA;
      varying vec2 vUv;
      const vec3 BOX = vec3(46.0, 26.0, 46.0);
      void main() {
        vec3 wind = vec3(1.6, -23.0, 0.8);
        vec3 p = aSeed * BOX + wind * (uTime * (0.8 + 0.4 * aSeed.x));
        p = mod(p - cameraPosition + BOX * 0.5, BOX) - BOX * 0.5 + cameraPosition;
        vec3 dir = normalize(wind);
        vec3 toCam = normalize(cameraPosition - p);
        vec3 side = normalize(cross(dir, toCam));
        float len = 0.35 + 0.35 * aSeed.z;
        vec3 wp = p + side * position.x * 0.012 + dir * position.y * len;
        vec4 mv = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        vA = smoothstep(0.6, 3.0, d) * (1.0 - smoothstep(14.0, 23.0, d)) * step(0.0, p.y);
        vUv = position.xy;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uGlow;
      varying float vA;
      varying vec2 vUv;
      void main() {
        float a = (1.0 - abs(vUv.x)) * sin(vUv.y * 3.14159);
        gl_FragColor = vec4((vec3(0.5, 0.56, 0.66) + uGlow * 3.0) * a * vA * 0.2, 1.0);
      }
    `,
  });
  const rain = new THREE.Mesh(geo, mat);
  rain.frustumCulled = false;
  rain.layers.set(1);
  return rain;
}
