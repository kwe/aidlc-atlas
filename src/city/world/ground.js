// The whole ground is one mirror. A second, mirrored render of the city is
// sampled sharp in the puddles and blurred and smeared on wet tarmac. Roads,
// markings, puddles, lamp pools, headlight pools and the route lines are all
// worked out per pixel from the world position, so nothing here needs a texture.

import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { U, SHARED } from './shared.js';
import { ST, GRID_X, GRID_Z } from '../layout.js';

// A number as a GLSL float literal: 3 becomes 3.0
const f = (n) => (Number.isInteger(n) ? `${n}.0` : String(n));

const vertexShader = /* glsl */ `
  uniform mat4 textureMatrix;
  varying vec4 vRefl;
  varying vec3 vWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vRefl = textureMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec3 color;
  ${SHARED}
  uniform vec4 uCarPos[MAX_CARS];
  uniform vec4 uCarLight[MAX_CARS];
  uniform vec3 uUnitColor[5];
  uniform vec3 uMint;
  uniform float uBeam;
  uniform float uRouteHead;
  uniform float uProposal;
  uniform float uPrune;
  varying vec4 vRefl;
  varying vec3 vWorld;

  const float LOT = ${f(ST.lot)};

  // An antialiased line of half-width hw at distance d, fading out once it is thinner than a pixel.
  float stripe(float d, float hw) {
    float aa = fwidth(d) + 1e-4;
    return (1.0 - smoothstep(hw - aa, hw + aa, d)) * clamp(hw * 1.6 / aa, 0.0, 1.0);
  }

  // Wet roads smear lights towards the viewer, so the blur is taller than it is wide.
  vec3 reflection(vec2 uv, float rough, float stretch) {
    float lod = rough * 7.0;
    vec3 s = vec3(0.0);
    float wsum = 0.0;
    for (int k = -3; k <= 3; k++) {
      float fk = float(k);
      float w = 1.0 - abs(fk) / 4.0;
      s += textureLod(tDiffuse, uv + vec2(0.0, fk * stretch), lod).rgb * w;
      wsum += w;
    }
    return s / wsum;
  }

  void main() {
    float x = vWorld.x, z = vWorld.z;
    vec2 p = vWorld.xz;
    vec3 V = cameraPosition - vWorld;
    float dist = length(V);
    V /= dist;
    float near = 1.0 - smoothstep(40.0, 160.0, dist);

    // ---- Layout --------------------------------------------------------
    float lw = laneW(z);
    float dl = 1e4;
    float li = 0.0;
    for (int i = 0; i < 5; i++) {
      float d = abs(x - (float(i) - 2.0) * lw);
      if (d < dl) { dl = d; li = float(i); }
    }
    float onRoute = step(LOT + 12.0, z) * step(z, ${f(ST.stop + 16)});
    float merged = 1.0 - smoothstep(7.6, 9.5, lw);
    float halfW = 2.5 * lw + 2.2;
    float carriage = merged * step(abs(x), halfW) * onRoute;
    float street = step(dl, 3.6) * onRoute;

    float gx = abs(mod(x + ${f(GRID_X / 2)}, ${f(GRID_X)}) - ${f(GRID_X / 2)});
    float gz = abs(mod(z + ${f(GRID_Z / 2)}, ${f(GRID_Z)}) - ${f(GRID_Z / 2)});

    float lotR = length(vec2(x, z - LOT));
    float lot = 1.0 - smoothstep(80.0, 84.0, lotR);
    float apron = step(LOT, z) * step(z, ${f(ST.fan1 + 12)}) * step(abs(x), 2.5 * lw + 9.0);
    float plazaNear = max(1.0 - smoothstep(40.0, 90.0, abs(z - ${f(ST.gate1)})), 1.0 - smoothstep(40.0, 90.0, abs(z - ${f(ST.gate2)})));
    float corridor = step(${f(ST.merge1 - 40)}, z) * step(z, ${f(ST.deploy0)}) * step(abs(x), mix(17.0, 32.0, plazaNear));
    float water = step(${f(ST.bridge0)}, z) * step(z, ${f(ST.bridge1)}) * step(13.5, abs(x));
    float plaza = step(${f(ST.deploy0 - 6)}, z) * step(z, ${f(ST.spire + 70)}) * step(abs(x), 96.0);
    float slip = step(365.0, z) * step(z, 615.0) * step(11.0, x) * step(x, 17.0 + 17.0 * (1.0 - smoothstep(395.0, 455.0, z)));
    float open = max(max(max(lot, slip), apron), max(corridor, max(carriage, street)));
    float block = step(5.5, gx) * step(6.5, gz) * (1.0 - open) * (1.0 - water) * (1.0 - plaza);

    // ---- Paint ---------------------------------------------------------
    float mark = 0.0;
    // Lane dashes and edge lines where the lanes run together
    float db = abs(fract(x / lw) - 0.5) * lw;
    float inner = step(abs(x), 2.5 * lw - 0.4);
    mark += carriage * inner * stripe(db, 0.075) * step(mod(z, 12.0), 4.2);
    mark += carriage * stripe(abs(abs(x) - 2.5 * lw), 0.09);
    // Edge lines on the separate Unit streets
    mark += street * (1.0 - merged) * stripe(abs(dl - 3.25), 0.07);
    // Stop lines at the two checkpoints
    mark += carriage * (stripe(abs(z - ${f(ST.gate1 - 7)}), 0.22) + stripe(abs(z - ${f(ST.gate2 - 7)}), 0.22));
    // The ordinary grid: centre dashes and zebra crossings
    float grid = (1.0 - open) * (1.0 - water) * (1.0 - plaza);
    mark += grid * stripe(gx, 0.07) * step(mod(z, 9.0), 3.6) * step(11.0, gz) * 0.7;
    mark += grid * stripe(gz, 0.07) * step(mod(x, 9.0), 3.6) * step(10.0, gx) * 0.7;
    mark += grid * step(gx, 3.6) * step(7.2, gz) * step(gz, 10.0) * step(fract(x * 0.9), 0.5) * near;
    mark += grid * step(gz, 4.4) * step(6.2, gx) * step(gx, 9.0) * step(fract(z * 0.9), 0.5) * near;
    // The lot: old parking bays, half worn away
    float bz = mod(z - LOT, 17.0);
    float bays = (step(2.0, bz) * step(bz, 7.6) + step(9.4, bz) * step(bz, 15.0)) * stripe(abs(fract(x / 2.7) - 0.5) * 2.7, 0.06);
    bays += stripe(abs(bz - 8.5), 0.06);
    mark += lot * (1.0 - apron) * step(30.0, lotR) * bays * smoothstep(0.35, 0.7, fbm(p * 0.21 + 9.0)) * 0.6;
    mark = clamp(mark, 0.0, 1.0) * (0.55 + 0.45 * vnoise(p * 1.7));

    // ---- Surface -------------------------------------------------------
    float grain = mix(0.5, vnoise(p * 9.0), near);
    float tarmac = 0.05 + 0.035 * fbm(p * 0.6) + 0.02 * grain;
    float joints = (1.0 - stripe(abs(fract(x * 0.5) - 0.5) * 2.0, 0.03) * near) * (1.0 - stripe(abs(fract(z * 0.5) - 0.5) * 2.0, 0.03) * near);
    float paving = (0.15 + 0.05 * vnoise(p * 0.9)) * mix(0.72, 1.0, joints);
    float tiles = (0.07 + 0.025 * vnoise(p * 0.4)) * mix(0.6, 1.0, (1.0 - stripe(abs(fract(x / 3.0) - 0.5) * 3.0, 0.04) * near) * (1.0 - stripe(abs(fract(z / 3.0) - 0.5) * 3.0, 0.04) * near));
    float albedo = mix(tarmac, paving, block);
    albedo = mix(albedo, tiles, plaza * (1.0 - open));
    albedo = mix(albedo, 0.62, mark);
    albedo = mix(albedo, 0.012, water);

    // Standing water gathers in the low patches
    float pud = smoothstep(0.5 - 0.05 * lot, 0.62, fbm(p * 0.085 + 3.0));
    pud = max(pud * (1.0 - 0.6 * block), smoothstep(0.62, 0.7, fbm(p * 0.31 + 40.0)) * 0.7);
    pud = mix(pud, 1.0, water);
    float rough = mix(mix(0.46, 0.6, block), 0.03, pud);
    rough = mix(rough, 0.1, water);

    // ---- Light ---------------------------------------------------------
    vec3 N = vec3(0.0, 1.0, 0.0);
    vec3 L = uGlow * 1.1 + lamps(vWorld, N);
    L += vec3(0.2, 0.8, 1.0) * uBeam * 9.0 / (lotR * lotR * 0.3 + 16.0);
    // Shop windows spill onto the pavement
    L += vec3(0.9, 0.75, 0.6) * 0.5 * block * exp(-min(gx - 5.5, gz - 6.5) * 0.45);

    float ao = 1.0;
    float head = 0.0;
    for (int i = 0; i < MAX_CARS; i++) {
      vec4 c = uCarPos[i];
      vec4 cl = uCarLight[i];
      vec2 r = p - c.xy;
      if (dot(r, r) > 6400.0) continue;
      vec2 fwd = c.zw;
      float fd = dot(r, fwd);
      float sd = dot(r, vec2(fwd.y, -fwd.x));
      float a = max(fd - 1.7, 0.0);
      float cone = exp(-pow(sd / (0.9 + 0.26 * a), 2.0)) * smoothstep(0.0, 5.0, a) * exp(-a * 0.035) / (1.0 + a * a * 0.002);
      head += cone * cl.a;
      float bk = max(-fd - 2.0, 0.0);
      L += vec3(1.0, 0.04, 0.02) * exp(-pow(sd / 1.5, 2.0)) * exp(-bk * 0.4) * step(fd, -1.9) * 4.5 * cl.a;
      float dbox = length(max(abs(vec2(sd, fd)) - vec2(0.82, 2.05), 0.0));
      ao *= 1.0 - 0.8 * exp(-dbox * 2.6);
      L += cl.rgb * exp(-dbox * 1.05) * 24.0;
    }

    // Where many beams cross, the road is lit once, not nine times over
    L += vec3(1.0, 0.95, 0.86) * 8.0 * head / (1.0 + 1.3 * head);

    vec3 col = vec3(albedo) * L * mix(1.0, ao, 0.9);

    // ---- Things drawn in light on the ground ---------------------------
    vec3 glow = vec3(0.0);
    // The Intent marker
    glow += vec3(0.25, 0.85, 1.0) * uBeam * (stripe(abs(lotR - 3.4), 0.1) * 3.0 + stripe(abs(lotR - 4.6), 0.035) * 1.2 + 0.9 * exp(-lotR * 0.55));

    // The AI's proposals fan out from the Intent; people cut them back
    if (lotR < 110.0 && uProposal > 0.001) {
      float ang = atan(x, z - LOT);
      for (int k = 0; k < 22; k++) {
        float fk = float(k);
        float th = (hash11(fk * 7.31 + 0.7) - 0.5) * 3.4;
        float grow = clamp((uProposal - fk / 22.0 * 0.7) / 0.3, 0.0, 1.0);
        float len = 15.0 + grow * (26.0 + 48.0 * hash11(fk * 3.7 + 1.0));
        float line = stripe(abs(ang - th) * lotR, 0.11) * step(6.0, lotR) * (1.0 - smoothstep(len - 5.0, len, lotR)) * step(0.001, grow);
        float cutAt = 0.1 + 0.75 * hash11(fk * 5.13 + 2.0);
        float alive = 1.0 - smoothstep(cutAt, cutAt + 0.05, uPrune);
        float cutFlash = exp(-pow((uPrune - cutAt - 0.02) / 0.035, 2.0));
        float tip = exp(-abs(lotR - len + 5.0) * 0.5) * (1.0 - grow) * 3.0;
        glow += (uMint * alive * (1.5 + tip) + vec3(1.0, 0.12, 0.06) * cutFlash * 3.0) * line;
      }
    }

    // The five routes that survive
    float routeOn = onRoute * step(z, uRouteHead);
    if (routeOn > 0.0) {
      vec3 rc = uUnitColor[int(li)];
      float core = stripe(dl, 0.16);
      float halo = exp(-dl * 0.9) * 0.16;
      float flow = 0.7 + 0.3 * sin(z * 0.55 - uTime * 7.0);
      float head = 1.0 + 2.5 * exp(-(uRouteHead - z) * 0.12);
      glow += rc * (core * 2.2 + halo) * flow * head * mix(1.0, 0.5, merged);
    }

    col += glow;

    // ---- Reflection ----------------------------------------------------
    vec2 ruv = vRefl.xy / vRefl.w;
    vec2 wob = vec2(vnoise(p * 2.3), vnoise(p * 2.3 + 31.0)) - 0.5;
    // Rain rings in the puddles
    if (dist < 70.0) {
      vec2 cell = floor(p * 1.1);
      vec2 cp = fract(p * 1.1) - 0.5;
      float ph = fract(uTime * 0.9 + hash21(cell));
      vec2 o = (vec2(hash21(cell + 3.0), hash21(cell + 7.0)) - 0.5) * 0.5;
      float rr = length(cp - o);
      wob += normalize(cp - o + 1e-4) * sin((rr - ph * 0.55) * 46.0) * exp(-pow((rr - ph * 0.55) * 9.0, 2.0)) * (1.0 - ph) * 2.2 * pud * (1.0 - water);
    }
    if (water > 0.5) {
      wob = vec2(fbm(p * 0.09 + vec2(uTime * 0.05, uTime * 0.11)), fbm(p * 0.13 - vec2(uTime * 0.08, 0.0) + 9.0)) - 0.5;
      wob *= 5.0;
    }
    float amp = mix(0.016, 0.0035, pud) / (1.0 + dist * 0.012);
    ruv += wob * amp;
    float cosv = max(V.y, 0.0);
    float fres = 0.07 + 0.93 * pow(1.0 - cosv, 4.0);
    vec3 R = reflection(ruv, rough, mix(0.004, 0.03, rough * 2.0) * mix(1.0, 2.4, water));
    // Damp tarmac only hints at a reflection; standing water and the river give it back whole
    float wet = mix(mix(0.3, 1.0, pud) * mix(1.0, 0.55, block * (1.0 - pud)), 1.0, water);
    col = col * (1.0 - fres * wet * 0.6) + R * fres * wet;

    gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
  }
`;

export function createGround(width, height) {
  const ground = new Reflector(new THREE.PlaneGeometry(7000, 7000), {
    textureWidth: width,
    textureHeight: height,
    multisample: 0,
    clipBias: 0.002,
    shader: {
      name: 'WetGround',
      // Reflector writes to these three by name; color is unused here but must exist
      uniforms: { tDiffuse: { value: null }, color: { value: null }, textureMatrix: { value: null } },
      vertexShader,
      fragmentShader,
    },
  });
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, 200);
  // After construction: Reflector clones the uniforms it is handed, which would cut these off from the shared U
  Object.assign(ground.material.uniforms, U);

  // Mip levels are what make a rough surface's reflection soft.
  const rt = ground.getRenderTarget();
  rt.texture.generateMipmaps = true;
  rt.texture.minFilter = THREE.LinearMipmapLinearFilter;

  return ground;
}
