import * as THREE from 'three';
import { cx, lerp, sstep, BEACON, SPIRE, STATION, LANES, LANE_GAP, U, GLSL_COMMON } from './common.js';
import { heightAt } from './terrain.js';

// --- Units: five hexagonal mesas the intent is decomposed into ---------------
export const UNIT_RADIUS = 20;
export const UNIT_TOP = 16;
export const UNITS = LANES.map((k) => {
  const u = STATION.units + 8 * Math.abs(k);
  return { k, u, x: cx(u) + k * 52, z: -u };
});

/** Height a stream should ride at: ground, water, or the top of a Unit. */
function surfaceAt(x, z) {
  let y = Math.max(heightAt(x, z) + 1.5, 1.2);
  for (const h of UNITS) {
    const r = Math.hypot(x - h.x, z - h.z);
    if (r < UNIT_RADIUS + 10) {
      y = Math.max(y, lerp(y, UNIT_TOP + 1.2, 1 - sstep(UNIT_RADIUS - 3, UNIT_RADIUS + 8, r)));
    }
  }
  return y;
}

/** Plan-view control points for the stream that becomes lane k. */
function lanePlan(k) {
  const pts = [];
  const add = (x, u) => pts.push(new THREE.Vector3(x, 0, -u));
  add(BEACON.x + k * 0.5, STATION.beacon + 8);
  add(cx(-720) + k * 0.8, -720);
  add(cx(-640) + k * 0.8, -640);
  add(cx(-560) + k * 1.6, -560);
  add(cx(-490) + k * 24, -490);
  const unit = UNITS.find((h) => h.k === k);
  add(unit.x, unit.u);
  add(cx(-335) + k * 30, -335);
  add(cx(-295) + k * LANE_GAP, -295);
  for (let u = -250; u <= 370; u += 40) add(cx(u) + k * LANE_GAP, u);
  add(cx(400) + k * LANE_GAP, 400);
  // Delta: lanes spread across the bay then curl in to the spire.
  const x0 = cx(400);
  const fan = [
    [470, 0.18, 34],
    [540, 0.45, 48],
    [610, 0.75, 36],
    [655, 0.92, 14],
  ];
  for (const [u, q, wdt] of fan) add(lerp(x0, SPIRE.x, q) + k * wdt, u);
  add(SPIRE.x + k * 2.5, STATION.spire - 9);
  return pts;
}

export function createStreams() {
  const group = new THREE.Group();
  const samples = []; // world points along every lane, for other systems

  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aLane;
      varying vec3 vW;
      varying float vLane;
      void main() {
        vW = position;
        vLane = aLane;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      varying vec3 vW;
      varying float vLane;
      void main() {
        float u = -vW.z;
        vec3 pc = phaseColor(u);
        float dist = length(cameraPosition - vW);
        float flow = 0.55 + 0.45 * sin(u * 0.12 - uTime * 3.0 + vLane * 1.7);

        // Inception: slow pulses of elaboration
        float think = pow(0.5 + 0.5 * sin(u * 0.05 - uTime * 1.4 + vLane), 6.0) * (1.0 - smoothstep(-330.0, -285.0, u));
        // Construction: Bolts
        float bolt = boltPulse(u, vLane) * boltZone(u);
        // Operations: a steady heartbeat, all lanes in step
        float beat = exp(-fract((uTime * 70.0 - u) / 230.0) * 6.0) * smoothstep(385.0, 430.0, u);

        vec3 col = pc * (0.42 * flow + think * 0.9 + beat * 1.5);
        col += mix(pc, vec3(1.0), 0.5) * bolt * 6.0;
        col *= 1.0 - 0.92 * fogAmt(dist, vW.y);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  for (const k of LANES) {
    const plan = new THREE.CatmullRomCurve3(lanePlan(k), false, 'centripetal');
    const N = 520;
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const p = plan.getPoint(i / N);
      p.y = surfaceAt(p.x, p.z);
      pts.push(p);
    }
    // Soften the height profile so the tube does not kink at mesa edges.
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 1; i < N; i++) pts[i].y = Math.max(pts[i].y, (pts[i - 1].y + pts[i].y * 2 + pts[i + 1].y) / 4);
    }
    samples.push(...pts);

    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const geo = new THREE.TubeGeometry(curve, 1300, 0.7, 6, false);
    geo.setAttribute('aLane', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(k), 1));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  return { group, samples };
}

/** The feedback arc: what Operations learns returns to become the next Intent. */
export function createFeedbackArc() {
  const top = 330;
  const pts = [
    new THREE.Vector3(SPIRE.x, 150, SPIRE.z),
    new THREE.Vector3(SPIRE.x, top, SPIRE.z),
    new THREE.Vector3(lerp(SPIRE.x, BEACON.x, 0.22), 590, lerp(SPIRE.z, BEACON.z, 0.22)),
    new THREE.Vector3(lerp(SPIRE.x, BEACON.x, 0.5), 720, lerp(SPIRE.z, BEACON.z, 0.5)),
    new THREE.Vector3(lerp(SPIRE.x, BEACON.x, 0.78), 590, lerp(SPIRE.z, BEACON.z, 0.78)),
    new THREE.Vector3(BEACON.x, top, BEACON.z),
    new THREE.Vector3(BEACON.x, 30, BEACON.z),
  ];
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const geo = new THREE.TubeGeometry(curve, 600, 1.5, 8, false);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vW;
      void main() {
        vUv = uv;
        vW = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      varying vec2 vUv;
      varying vec3 vW;
      void main() {
        float s = vUv.x; // 0 at the spire, 1 at the beacon
        vec3 col = mix(uCC, uCA, smoothstep(0.15, 0.85, s));
        float pulse = exp(-fract(uTime * 0.11 - s * 3.0) * 7.0);
        float dashes = 0.6 + 0.4 * sin(s * 900.0 - uTime * 6.0);
        float awake = 0.16 + 0.84 * smoothstep(520.0, 760.0, uHead);
        float dist = length(cameraPosition - vW);
        float a = (0.4 * dashes + pulse * 2.4) * awake;
        a *= 1.0 - 0.75 * fogAmt(dist, vW.y);
        gl_FragColor = vec4(col * a, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}
