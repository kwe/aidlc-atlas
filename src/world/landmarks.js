import * as THREE from 'three';
import { cx, rel, sstep, BEACON, SPIRE, FORGE, STATION, LANES, LANE_GAP, PALETTE, U, GLSL_COMMON } from './common.js';
import { heightAt } from './terrain.js';
import { BlockBuilder } from './blocks.js';
import { mulberry32 } from './noise.js';
import { UNITS, UNIT_RADIUS, UNIT_TOP } from './streams.js';

const C = (hex) => new THREE.Color(hex);

// Soft additive beam: bright along its axis, fading at the silhouette.
function beamMaterial(color, strength) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uColor: { value: color }, uStrength: { value: strength } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vW;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform vec3 uColor;
      uniform float uStrength;
      varying vec3 vN;
      varying vec3 vW;
      varying vec2 vUv;
      void main() {
        vec3 V = normalize(cameraPosition - vW);
        float core = pow(abs(dot(V, normalize(vN))), 2.5);
        float fade = (1.0 - smoothstep(0.25, 1.0, vUv.y)) * smoothstep(0.0, 0.03, vUv.y);
        float flick = 0.8 + 0.2 * sin(uTime * 3.0 + vUv.y * 40.0) * sin(uTime * 1.3 - vUv.y * 9.0);
        float dist = length(cameraPosition - vW);
        float a = core * fade * flick * uStrength * (1.0 - 0.7 * fogAmt(dist, vW.y));
        gl_FragColor = vec4(uColor * a, 1.0);
      }
    `,
  });
}

function addBeam(group, at, height, radius, color, strength) {
  for (const [r, s] of [
    [radius, strength],
    [radius * 4.5, strength * 0.07],
  ]) {
    const g = new THREE.CylinderGeometry(r * 0.55, r, height, 20, 1, true);
    g.translate(0, height / 2, 0);
    const m = new THREE.Mesh(g, beamMaterial(color, s));
    m.position.copy(at);
    m.frustumCulled = false;
    group.add(m);
  }
}

// Ring drawn with a dashed, additive shader. Used for gates, forge, telemetry.
function ringMaterial(color, { dashes = 0, speed = 0, strength = 1.6 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uColor: { value: color }, uDash: { value: dashes }, uSpeed: { value: speed }, uStrength: { value: strength }, uFlash: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vW;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform vec3 uColor;
      uniform float uDash;
      uniform float uSpeed;
      uniform float uStrength;
      uniform float uFlash;
      varying vec2 vUv;
      varying vec3 vW;
      void main() {
        float a = 1.0;
        if (uDash > 0.5) {
          float q = fract(vUv.x * uDash + uTime * uSpeed);
          a = smoothstep(0.0, 0.06, q) * (1.0 - smoothstep(0.56, 0.62, q));
          a = 0.12 + 0.88 * a;
        }
        float dist = length(cameraPosition - vW);
        a *= (uStrength + uFlash) * (1.0 - 0.8 * fogAmt(dist, vW.y));
        gl_FragColor = vec4(uColor * a, 1.0);
      }
    `,
  });
}

export function createLandmarks(streamSamples) {
  const group = new THREE.Group();
  const blocks = new BlockBuilder();
  const rand = mulberry32(77);
  const anchors = {}; // named world points the HUD pins labels to
  const spin = []; // { obj, axis, speed }
  const gates = [];

  // === INTENT ==============================================================
  // A single beam on an island in a crater lake.
  addBeam(group, new THREE.Vector3(BEACON.x, 2, BEACON.z), 330, 1.5, PALETTE.inception, 1.3);
  anchors.intent = new THREE.Vector3(BEACON.x, 30, BEACON.z);

  const crystal = new THREE.Group();
  crystal.position.set(BEACON.x, 17, BEACON.z);
  const crystalCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(5.2, 0),
    new THREE.ShaderMaterial({
      uniforms: { ...U, uColor: { value: PALETTE.inception } },
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vW;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * w;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uTime;
        varying vec3 vN; varying vec3 vW;
        void main() {
          vec3 V = normalize(cameraPosition - vW);
          float f = pow(clamp(1.0 - abs(dot(V, normalize(vN))), 0.0, 1.0), 1.6);
          float p = 0.75 + 0.25 * sin(uTime * 2.2);
          gl_FragColor = vec4(uColor * (0.3 + 1.5 * f) * p + vec3(0.4) * f * f, 1.0);
        }
      `,
    })
  );
  crystalCore.scale.set(1, 1.7, 1);
  const crystalCage = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.OctahedronGeometry(7.4, 0)),
    new THREE.LineBasicMaterial({ color: PALETTE.inception.clone().multiplyScalar(1.3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  crystalCage.scale.set(1, 1.7, 1);
  crystal.add(crystalCore, crystalCage);
  group.add(crystal);
  spin.push({ obj: crystalCore, axis: 'y', speed: 0.5 }, { obj: crystalCage, axis: 'y', speed: -0.22 });

  // === MOB ELABORATION ====================================================
  // Nine standing stones around the intent: the whole team in one room.
  // One of them glows differently: the AI in the circle.
  const MOB = 9;
  const MOB_R = 46;
  const linkPts = [];
  for (let i = 0; i < MOB; i++) {
    const a = (i / MOB) * Math.PI * 2 + 0.35;
    const x = BEACON.x + Math.cos(a) * MOB_R;
    const z = BEACON.z + Math.sin(a) * MOB_R;
    const h = 24 + rand() * 9;
    const isAI = i === 4;
    blocks.addBox({ x, y: -6, z, sx: 6.5, sy: h + 6, sz: 2.4, rot: -a + Math.PI / 2, color: isAI ? PALETTE.mint : C('#7fe9ff'), kind: 2 });
    linkPts.push(x, h - 0.5, z, BEACON.x, 17, BEACON.z);
    if (i === 1) anchors.mob = new THREE.Vector3(x, h + 2, z);
  }
  const linkGeo = new THREE.BufferGeometry();
  linkGeo.setAttribute('position', new THREE.Float32BufferAttribute(linkPts, 3));
  const links = new THREE.LineSegments(
    linkGeo,
    new THREE.LineBasicMaterial({ color: PALETTE.inception.clone().multiplyScalar(0.55), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  group.add(links);

  // === UNITS ==============================================================
  // Five hexagonal mesas, each ringed by the smaller stories it contains.
  anchors.units = [];
  for (const h of UNITS) {
    const lead = h.u - 190 - (2 - Math.abs(h.k)) * 12;
    blocks.addPrism({ x: h.x, y: -6, z: h.z, r: UNIT_RADIUS, sy: UNIT_TOP + 6, sides: 6, rot: Math.PI / 6, taper: 0.92, color: C('#63e6ff'), buildU: lead });
    blocks.addPrism({ x: h.x, y: UNIT_TOP - 0.2, z: h.z, r: UNIT_RADIUS * 0.5, sy: 1.6, sides: 6, rot: Math.PI / 6, color: C('#b4f4ff'), buildU: lead + 26 });
    anchors.units.push(new THREE.Vector3(h.x, UNIT_TOP + 5, h.z));
    const n = 7 + Math.floor(rand() * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand() * 0.5;
      const rr = UNIT_RADIUS + 9 + rand() * 9;
      const x = h.x + Math.cos(a) * rr;
      const z = h.z + Math.sin(a) * rr;
      const g = heightAt(x, z);
      if (g < 1.5) continue; // keep the river clear
      blocks.addPrism({ x, y: g - 2, z, r: 3 + rand() * 1.6, sy: 4 + rand() * 6, sides: 6, rot: rand() * 3, color: C('#2fb8dc'), buildU: h.u - 150 + i * 7 });
    }
  }

  // === VALIDATION GATES ===================================================
  // Nothing crosses a phase boundary without a human saying yes.
  const makeGate = (u, name) => {
    const g = new THREE.Group();
    g.position.set(cx(u), 22, -u);
    // Face the direction of travel along the valley.
    const ahead = rel(0, 22, u + 20);
    g.lookAt(ahead);
    const outer = new THREE.Mesh(new THREE.TorusGeometry(32, 0.6, 8, 6), ringMaterial(PALETTE.human, { strength: 0.8 }));
    outer.rotation.z = Math.PI / 6;
    const inner = new THREE.Mesh(new THREE.TorusGeometry(27.8, 0.24, 6, 96), ringMaterial(PALETTE.human, { dashes: 36, speed: 0.12, strength: 0.8 }));
    const outerDash = new THREE.Mesh(new THREE.TorusGeometry(36.5, 0.2, 6, 96), ringMaterial(PALETTE.human, { dashes: 12, speed: -0.05, strength: 0.5 }));
    const veil = new THREE.Mesh(
      new THREE.CircleGeometry(31.3, 6),
      new THREE.ShaderMaterial({
        uniforms: { ...U, uColor: { value: PALETTE.human }, uFlash: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor; uniform float uTime; uniform float uFlash;
          varying vec2 vUv;
          void main() {
            vec2 c = vUv - 0.5;
            float r = length(c) * 2.0;
            float scan = 0.5 + 0.5 * sin(vUv.y * 120.0 - uTime * 2.5);
            float a = (0.018 + 0.03 * scan * r * r) * (1.0 + uFlash * 3.0);
            gl_FragColor = vec4(uColor * a, 1.0);
          }
        `,
      })
    );
    veil.rotation.z = Math.PI / 6;
    g.add(outer, inner, outerDash, veil);
    group.add(g);
    spin.push({ obj: inner, axis: 'z', speed: 0.15 }, { obj: outerDash, axis: 'z', speed: -0.06 });
    gates.push({ u, mats: [outer.material, inner.material, veil.material] });
    anchors[name] = new THREE.Vector3(cx(u) + 27.7, 38, -u);
  };
  makeGate(STATION.gate1, 'gate1');
  makeGate(STATION.gate2, 'gate2');

  // === CONSTRUCTION: towers rising on the canyon banks ====================
  // Each is a stack of the four things a Bolt produces, in order.
  const LAYERS = [
    { name: 'domain', w: 18, h: 7, color: C('#ff6a2a'), kind: 0 },
    { name: 'logical', w: 13.5, h: 11, color: C('#ff9438'), kind: 0 },
    { name: 'code', w: 9.5, h: 24, color: C('#ffc061'), kind: 1 },
    { name: 'tests', w: 5.5, h: 7, color: C('#fff0d6'), kind: 0 },
  ];
  const tower = (x, z, u, s, rot, featured) => {
    let y = heightAt(x, z) - 1.5;
    const lead = u - 172;
    LAYERS.forEach((L, i) => {
      const h = L.h * s * (featured ? 1 : 0.75 + rand() * 0.6);
      blocks.addBox({ x, y, z, sx: L.w * s, sy: h, sz: L.w * s, rot, color: L.color, kind: L.kind, buildU: lead + i * 24 });
      if (featured) anchors[L.name] = new THREE.Vector3(x + (L.w * s) / 2 + 0.5, y + h * 0.55, z + (L.w * s) / 2);
      y += h;
    });
    blocks.addBox({ x, y, z, sx: 0.5, sy: 9 * s, sz: 0.5, rot, color: C('#fff0d6'), buildU: lead + 100 });
  };
  const fu = STATION.featuredTower;
  tower(cx(fu) + 72, -fu, fu, 1.3, -0.2, true); // right bank: clear of the caption
  for (let u = -246; u <= 352; u += 37) {
    for (const side of [-1, 1]) {
      const uu = u + (rand() - 0.5) * 16 + (side > 0 ? 18 : 0);
      const off = side * (66 + rand() * 18);
      if (side > 0 && Math.abs(uu - fu) < 36) continue;
      if (Math.abs(uu - STATION.gate1) < 30 || Math.abs(uu - STATION.gate2) < 34) continue;
      tower(cx(uu) + off, -uu, uu, 0.7 + rand() * 0.55, rand() * 0.6 - 0.3, false);
    }
  }

  // === MOB CONSTRUCTION: the forge ========================================
  // A gyroscope of rings hovering over the lanes, tethered to every one.
  const forge = new THREE.Group();
  forge.position.copy(FORGE);
  const forgeCore = new THREE.Mesh(
    new THREE.IcosahedronGeometry(4.2, 0),
    new THREE.MeshBasicMaterial({ color: C('#ffd9a0').multiplyScalar(2.6), wireframe: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  const forgeHeart = new THREE.Mesh(new THREE.IcosahedronGeometry(2.1, 1), new THREE.MeshBasicMaterial({ color: C('#ffe9c8').multiplyScalar(3.0) }));
  forge.add(forgeCore, forgeHeart);
  spin.push({ obj: forgeCore, axis: 'y', speed: 0.9 });
  [
    [9.5, 'x', 0.7, 10],
    [13.5, 'y', -0.5, 16],
    [17.5, 'z', 0.36, 22],
  ].forEach(([r, axis, speed, dashes], i) => {
    const holder = new THREE.Group();
    holder.rotation.set(i * 0.9, i * 0.5, i * 1.3);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.3, 6, 120), ringMaterial(PALETTE.construction, { dashes, speed: 0.2, strength: 1.4 }));
    holder.add(ring);
    forge.add(holder);
    spin.push({ obj: holder, axis, speed });
  });
  group.add(forge);
  anchors.forge = FORGE.clone().add(new THREE.Vector3(0, 20, 0));
  const tetherPts = [];
  for (const k of LANES) tetherPts.push(FORGE.x, FORGE.y, FORGE.z, FORGE.x + k * LANE_GAP, 1.4, FORGE.z);
  const tetherGeo = new THREE.BufferGeometry();
  tetherGeo.setAttribute('position', new THREE.Float32BufferAttribute(tetherPts, 3));
  group.add(new THREE.LineSegments(tetherGeo, new THREE.LineBasicMaterial({ color: PALETTE.construction.clone().multiplyScalar(1.3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));

  // === OPERATIONS: the running estate =====================================
  // Deployed units stand in the bay around a spire that watches them.
  const violet = C('#9a7dff');
  const blue = C('#6f8bff');
  const gateX = cx(STATION.gate2);
  const gateZ = -STATION.gate2;
  let placed = 0;
  anchors.deploy = null;
  for (let i = 0; i < 2600 && placed < 300; i++) {
    const a = rand() * Math.PI * 2;
    const r = 34 + Math.pow(rand(), 0.7) * 300;
    const x = SPIRE.x + Math.cos(a) * r;
    const z = SPIRE.z + Math.sin(a) * r;
    if (heightAt(x, z) > -3.5) continue;
    let clear = true;
    for (let s = 0; s < streamSamples.length; s += 3) {
      const p = streamSamples[s];
      if (Math.abs(p.x - x) < 9 && Math.abs(p.z - z) < 9) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    const near = Math.exp(-r / 120);
    const w = 4 + rand() * 6;
    const h = 5 + rand() * 12 + near * (20 + rand() * 60);
    const pick = rand();
    const color = pick < 0.14 ? PALETTE.mint : pick < 0.5 ? blue : violet;
    const wave = STATION.gate2 + 20 + Math.hypot(x - gateX, z - gateZ) * 0.3 + rand() * 30;
    blocks.addBox({ x, y: -6, z, sx: w, sy: h + 6, sz: w * (0.7 + rand() * 0.6), rot: a, color, kind: rand() < 0.45 ? 1 : 0, buildU: wave });
    if (!anchors.deploy && r > 90 && r < 130 && -z < STATION.spire - 40 && x < SPIRE.x) anchors.deploy = new THREE.Vector3(x, h + 3, z);
    placed++;
  }
  if (!anchors.deploy) anchors.deploy = new THREE.Vector3(SPIRE.x - 100, 30, SPIRE.z + 60);

  // The spire
  let sy = -6;
  [
    [17, 34, 0.86],
    [12, 40, 0.84],
    [7.5, 44, 0.8],
    [3.6, 46, 0.6],
  ].forEach(([r, h, taper], i) => {
    blocks.addPrism({ x: SPIRE.x, y: sy, z: SPIRE.z, r, sy: h, sides: 6, rot: i * 0.26, taper, color: i % 2 ? blue : violet, buildU: STATION.gate2 + 60 + i * 30 });
    sy += h;
  });
  addBeam(group, new THREE.Vector3(SPIRE.x, 150, SPIRE.z), 190, 1.3, PALETTE.operations, 1.2);
  anchors.feedback = new THREE.Vector3(SPIRE.x, 250, SPIRE.z);

  // Telemetry: rings that never stop circling the estate.
  const telemetry = new THREE.Group();
  telemetry.position.copy(SPIRE);
  [
    [52, 46, 0.1, 48, PALETTE.operations],
    [84, 78, -0.07, 72, PALETTE.mint],
    [124, 112, 0.045, 120, PALETTE.operations],
  ].forEach(([r, y, speed, dashes, color], i) => {
    const holder = new THREE.Group();
    holder.position.y = y;
    holder.rotation.x = Math.PI / 2 + (i - 1) * 0.07;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.4, 6, 200), ringMaterial(color, { dashes, speed: 0, strength: 1.0 }));
    const sat = new THREE.Mesh(new THREE.SphereGeometry(1.7, 12, 8), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(2.5) }));
    sat.position.set(r, 0, 0);
    const sat2 = sat.clone();
    sat2.position.set(-r * 0.5, r * 0.866, 0);
    holder.add(ring, sat, sat2);
    telemetry.add(holder);
    spin.push({ obj: holder, axis: 'z', speed });
    if (i === 1) anchors.observe = new THREE.Vector3(SPIRE.x - r, y + 4, SPIRE.z);
  });
  group.add(telemetry);

  group.add(blocks.build_());

  const update = (time, dt, head) => {
    for (const s of spin) s.obj.rotation[s.axis] += s.speed * dt;
    crystal.position.y = 17 + Math.sin(time * 0.8) * 1.2;
    forgeHeart.scale.setScalar(1 + 0.18 * Math.sin(time * 5.0));
    for (const g of gates) {
      const flash = Math.exp(-Math.abs(head - g.u) / 22) * 2.4;
      for (const m of g.mats) m.uniforms.uFlash.value = flash;
    }
  };

  return { group, anchors, update };
}
