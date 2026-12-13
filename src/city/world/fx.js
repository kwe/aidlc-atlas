// Light with no surface of its own: lens glows, beams in the rain, the Intent
// marker, the helicopters and their searchlights.

import * as THREE from 'three';
import { U } from './shared.js';
import { ST } from '../layout.js';

/** A pool of camera-facing glows, refilled every frame. */
export function createGlows(max = 900) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 2, 1, 3]);
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const col = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const size = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aPos', pos);
  geo.setAttribute('aColor', col);
  geo.setAttribute('aSize', size);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aPos;
        attribute vec4 aColor;
        attribute vec2 aSize;
        varying vec2 vUv;
        varying vec4 vColor;
        varying vec2 vSize;
        void main() {
          vUv = position.xy;
          vColor = aColor;
          vSize = aSize;
          vec4 mv = viewMatrix * vec4(aPos, 1.0);
          // Far lights hold a minimum size on screen, the way a real lens blooms them
          float grow = max(1.0, -mv.z * 0.0022 / max(aSize.y, 0.05));
          mv.xy += position.xy * aSize * grow;
          vColor.rgb /= grow;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        varying vec4 vColor;
        varying vec2 vSize;
        void main() {
          // A round core, plus the wide thin streak an anamorphic lens draws across a light
          vec2 p = vUv * vSize / vSize.y;
          float r2 = dot(p, p);
          float core = exp(-r2 * 30.0) * 1.7 + exp(-r2 * 5.0) * 0.2;
          float streak = exp(-abs(vUv.y) * 30.0) * pow(max(1.0 - abs(vUv.x), 0.0), 2.6) * 0.5;
          float edge = 1.0 - smoothstep(0.8, 1.0, max(abs(vUv.x), abs(vUv.y)));
          gl_FragColor = vec4(vColor.rgb * (core + streak * vColor.a) * edge, 1.0);
        }
      `,
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  let n = 0;
  return {
    mesh,
    begin() {
      n = 0;
    },
    /** streak 0..1 is how much anamorphic flare the light throws. w, h are half-sizes in metres. */
    add(x, y, z, r, g, b, w = 1, h = 0.5, streak = 0) {
      if (n >= max) return;
      pos.setXYZ(n, x, y, z);
      col.setXYZW(n, r, g, b, streak);
      size.setXY(n, w, h);
      n++;
    },
    end() {
      geo.instanceCount = n;
      pos.needsUpdate = col.needsUpdate = size.needsUpdate = true;
    },
  };
}

/**
 * Additive cone: a beam of light made visible by the rain falling through it.
 * A mesh using this must have setColorAt called before its first render: three
 * only declares instanceColor once the mesh has instance colours.
 */
export function coneMaterial(strength = 0.06) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uStrength: { value: strength } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vLocal;
      varying vec3 vWorld;
      varying vec3 vN;
      varying vec3 vColor;
      void main() {
        vLocal = position;
        vColor = instanceColor;
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStrength;
      varying vec3 vLocal;
      varying vec3 vWorld;
      varying vec3 vN;
      varying vec3 vColor;
      float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      void main() {
        vec3 V = normalize(cameraPosition - vWorld);
        float facing = pow(abs(dot(normalize(vN), V)), 1.5);
        float along = vLocal.z;
        float fade = smoothstep(0.0, 0.05, along) * pow(1.0 - along, 2.0);
        float streaks = 0.7 + 0.6 * hash(floor(vec2(vWorld.x * 7.0 + vWorld.z * 5.0, vWorld.y * 1.2 + uTime * 16.0)));
        gl_FragColor = vec4(vColor * facing * fade * streaks * uStrength * step(0.0, vWorld.y), 1.0);
      }
    `,
  });
}

/** A unit cone along +Z: narrow end at the origin, length 1, far radius 1. */
export const coneGeometry = () => new THREE.CylinderGeometry(0.04, 1, 1, 20, 6, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5);

/** The Intent: a column of light in an empty lot. */
export function createBeam() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vN;
      varying float vY;
      void main() {
        vY = position.y;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uBeam;
      varying vec3 vWorld;
      varying vec3 vN;
      varying float vY;
      void main() {
        vec3 V = normalize(cameraPosition - vWorld);
        float facing = pow(abs(dot(normalize(vN), V)), 2.2);
        float rise = exp(-vY * 0.022) * 0.85 + 0.15;
        float rings = 0.82 + 0.18 * sin(vY * 1.6 - uTime * 3.2);
        float base = 1.0 + 1.2 * exp(-vY * 0.6);
        gl_FragColor = vec4(vec3(0.16, 0.74, 1.0) * facing * rise * rings * base * uBeam * 0.5, 1.0);
      }
    `,
  });
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 180, 40, 1, true).translate(0, 90, 0), mat);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 180, 16, 1, true).translate(0, 90, 0), mat);
  g.add(shaft, core);
  g.position.set(0, 0, ST.lot);
  return g;
}

/** Two helicopters: dark shapes, running lights, and a searchlight each. */
export function createHelis() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshBasicMaterial({ color: 0x06070a });
  const rotorMat = new THREE.MeshBasicMaterial({ color: 0x1a2030, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  const cones = new THREE.InstancedMesh(coneGeometry(), coneMaterial(0.5), 2);
  for (let k = 0; k < 2; k++) cones.setColorAt(k, new THREE.Color(0));
  cones.frustumCulled = false;
  cones.layers.set(1);
  group.add(cones);
  const helis = [0, 1].map(() => {
    const h = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10).scale(1.5, 1.4, 3.2), bodyMat);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 6).translate(0, 0.4, -5.2), bodyMat);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2, 1.1).translate(0, 1.2, -7.9), bodyMat);
    const skid = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 4).translate(0, -1.8, 0), bodyMat);
    const rotor = new THREE.Mesh(new THREE.CircleGeometry(6.4, 28).rotateX(-Math.PI / 2).translate(0, 1.9, 0), rotorMat);
    h.add(body, boom, fin, skid, rotor);
    group.add(h);
    return h;
  });
  const m = new THREE.Matrix4();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const col = new THREE.Color();
  const Zp = new THREE.Vector3(0, 0, 1);

  /** @param poses from choreo.heliPose; @param glows the shared glow pool; @param wall for the strobes */
  function update(poses, glows, wall) {
    poses.forEach((p, k) => {
      const h = helis[k];
      h.position.set(p.x, p.y, p.z);
      h.rotation.set(0.1, p.heading, 0, 'YXZ');
      from.set(p.x, p.y - 1.6, p.z);
      to.set(p.aim[0], p.aim[1], p.aim[2]);
      const len = from.distanceTo(to);
      q.setFromUnitVectors(Zp, to.clone().sub(from).normalize());
      const spread = len * 0.07;
      m.compose(from, q, s.set(spread, spread, len));
      cones.setMatrixAt(k, m);
      cones.setColorAt(k, col.setRGB(0.8, 0.9, 1.0).multiplyScalar(p.on));
      const fx = Math.sin(p.heading);
      const fz = Math.cos(p.heading);
      glows.add(p.x, p.y - 1.6, p.z, 3 * p.on, 3.3 * p.on, 3.6 * p.on, 7, 2.4, 1);
      glows.add(p.x + fz * 1.6, p.y, p.z - fx * 1.6, 0.1, 1.6, 0.2, 2.2, 1.1, 0);
      glows.add(p.x - fz * 1.6, p.y, p.z + fx * 1.6, 1.8, 0.08, 0.05, 2.2, 1.1, 0);
      const strobe = (wall * 1.1 + k * 0.4) % 1 < 0.08 ? 5 : 0;
      glows.add(p.x - fx * 7.8, p.y + 2.2, p.z - fz * 7.8, strobe, strobe, strobe, 3, 1.5, 0.6);
    });
    cones.instanceMatrix.needsUpdate = true;
    if (cones.instanceColor) cones.instanceColor.needsUpdate = true;
  }
  return { group, update };
}
