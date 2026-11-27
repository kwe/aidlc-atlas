import * as THREE from 'three';
import { U, GLSL_COMMON, LANE_GAP } from './common.js';

/** One sheet of still water: crater lake, river and the Operations bay. */
export function createWater() {
  const geo = new THREE.PlaneGeometry(2700, 3300, 1, 1);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() {
        vW = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      varying vec3 vW;

      void main() {
        vec3 toCam = cameraPosition - vW;
        float dist = length(toCam);
        vec3 V = toCam / dist;
        vec2 p = vW.xz;
        float t = uTime;
        float u = -vW.z;

        // Ripples, calmed with distance so they do not shimmer.
        vec2 g = vec2(0.0);
        g += 0.50 * vec2(cos(p.x * 0.21 + t * 0.9 + sin(p.y * 0.13)), cos(p.y * 0.19 - t * 0.7 + sin(p.x * 0.11)));
        g += 0.28 * vec2(cos(p.x * 0.63 - t * 1.3 + p.y * 0.2), cos(p.y * 0.57 + t * 1.1 - p.x * 0.25));
        g += 0.22 * (vec2(vnoise(p * 0.9 + t * 0.4), vnoise(p * 0.9 - t * 0.35 + 7.0)) - 0.5) * 2.0;
        float amp = 0.075 / (1.0 + dist * 0.006);
        vec3 N = normalize(vec3(-g.x * amp, 1.0, -g.y * amp));

        float fres = 0.02 + 0.98 * pow(clamp(1.0 - dot(V, N), 0.0, 1.0), 5.0);
        vec3 R = reflect(-V, N);
        R.y = abs(R.y);

        vec3 col = vec3(0.0025, 0.005, 0.010);
        col += skyColor(R) * fres * 1.15;

        // Reflected aurora over the bay
        float az = pow(max(-R.z, 0.0), 2.0);
        float band = smoothstep(0.03, 0.22, R.y) * (1.0 - smoothstep(0.3, 0.75, R.y));
        float rays = 0.55 + 0.45 * sin(p.x * 0.045 + sin(p.y * 0.021 + t * 0.2) * 3.0);
        col += mix(uMint, uCC, clamp(R.y * 2.2, 0.0, 1.0)) * az * band * rays * fres * 0.55 * uAurora;

        // Glow of the light river on the water
        vec3 pc = phaseColor(u);
        float c = cxf(u);
        float d = abs(vW.x - c);
        float river = smoothstep(-790.0, -740.0, u) * (1.0 - smoothstep(380.0, 440.0, u));
        float wob = 0.7 + 0.3 * sin(p.y * 0.4 - t * 2.0 + g.x * 3.0);
        col += pc * 0.06 * exp(-d / 16.0) * river * wob;

        // Bolts leave streaks of light on the surface as they pass.
        float bz = boltZone(u);
        if (bz > 0.001) {
          float acc = 0.0;
          for (int k = -2; k <= 2; k++) {
            float lane = float(k);
            float lx = abs(vW.x - (c + lane * ${LANE_GAP.toFixed(1)}));
            acc += exp(-lx / 2.6) * boltPulse(u, lane);
          }
          col += mix(pc, vec3(1.0), 0.4) * acc * bz * 0.9;
        }

        // Crater lake: rings of thought spreading from the Intent.
        float rb = length(p - uBeacon.xz);
        float ring = pow(max(sin(rb * 0.11 - t * 1.5), 0.0), 18.0) * exp(-rb / 95.0);
        col += uCA * ring * 0.22;
        col += uCA * 0.05 * exp(-rb / 22.0);

        // Operations bay: a polar chart around the spire, a radar sweep, pulses.
        vec2 q = p - uSpire.xz;
        float rs = length(q);
        float live = smoothstep(380.0, 640.0, uHead);
        float rq = rs / 42.0;
        float rl = (1.0 - smoothstep(0.0, 1.6, abs(fract(rq - 0.5) - 0.5) / fwidth(rq))) * (1.0 - smoothstep(0.25, 0.7, fwidth(rq)));
        float ang = atan(q.y, q.x);
        float aq = ang / 6.2831853 * 24.0;
        float spoke = (1.0 - smoothstep(0.0, 1.6, abs(fract(aq - 0.5) - 0.5) / fwidth(aq))) * smoothstep(30.0, 60.0, rs);
        float chart = (rl * 0.22 + spoke * 0.09) * exp(-rs / 330.0);
        float sweep = pow(fract(ang / 6.2831853 - t * 0.065), 9.0) * exp(-rs / 300.0);
        float pulse = pow(max(sin(rs * 0.05 - t * 1.6), 0.0), 26.0) * exp(-rs / 360.0);
        col += uCC * (chart + sweep * 0.30 + pulse * 0.45) * live;
        col += uMint * sweep * 0.10 * live;

        col = mix(col, uFog, fogAmt(dist, 0.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}
