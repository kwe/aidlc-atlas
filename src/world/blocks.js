import * as THREE from 'three';
import { U, GLSL_COMMON } from './common.js';

const ALWAYS = -1e6;

/**
 * Collects boxes and prisms into one mesh. Every face carries enough data for
 * the shader to draw crisp glowing edges without line geometry, and every
 * block can "build" itself upward once the camera's station passes buildU.
 *
 * kind: 0 plain, 1 lit windows (code), 2 inscribed dashes (monoliths)
 */
export class BlockBuilder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.edge = [];
    this.size = [];
    this.col = [];
    this.build = [];
    this.kind = [];
    this._m = new THREE.Matrix4();
    this._v = new THREE.Vector3();
    this._n = new THREE.Vector3();
  }

  _vert(p, n, e0, e1, w, h, color, baseY, buildU, kind) {
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.edge.push(e0, e1);
    this.size.push(w, h);
    this.col.push(color.r, color.g, color.b);
    this.build.push(baseY, buildU);
    this.kind.push(kind);
  }

  _quad(pts, n, w, h, o) {
    const uv = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    const nn = this._n.copy(n).transformDirection(this._m).clone();
    const world = pts.map((p) => this._v.set(p[0], p[1], p[2]).applyMatrix4(this._m).clone());
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this._vert(world[i], nn, uv[i][0], uv[i][1], w, h, o.color, o.y, o.buildU, o.kind);
    }
  }

  addBox({ x, y, z, sx, sy, sz, rot = 0, color, buildU = ALWAYS, kind = 0, topKind = 0 }) {
    this._m.makeRotationY(rot).setPosition(x, y, z);
    const hx = sx / 2;
    const hz = sz / 2;
    const o = { color, y, buildU, kind };
    const V = THREE.Vector3;
    this._quad([[-hx, 0, hz], [hx, 0, hz], [hx, sy, hz], [-hx, sy, hz]], new V(0, 0, 1), sx, sy, o);
    this._quad([[hx, 0, -hz], [-hx, 0, -hz], [-hx, sy, -hz], [hx, sy, -hz]], new V(0, 0, -1), sx, sy, o);
    this._quad([[hx, 0, hz], [hx, 0, -hz], [hx, sy, -hz], [hx, sy, hz]], new V(1, 0, 0), sz, sy, o);
    this._quad([[-hx, 0, -hz], [-hx, 0, hz], [-hx, sy, hz], [-hx, sy, -hz]], new V(-1, 0, 0), sz, sy, o);
    this._quad([[-hx, sy, hz], [hx, sy, hz], [hx, sy, -hz], [-hx, sy, -hz]], new V(0, 1, 0), sx, sz, { ...o, kind: topKind });
  }

  addPrism({ x, y, z, r, sy, sides = 6, rot = 0, taper = 1, color, buildU = ALWAYS, kind = 0 }) {
    this._m.makeRotationY(rot).setPosition(x, y, z);
    const o = { color, y, buildU, kind };
    const rt = r * taper;
    const P = (a, rad, yy) => [Math.cos(a) * rad, yy, Math.sin(a) * rad];
    const up = new THREE.Vector3(0, 1, 0).transformDirection(this._m).clone();
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const am = (a0 + a1) / 2;
      const w = 2 * r * Math.sin(Math.PI / sides);
      this._quad([P(a1, r, 0), P(a0, r, 0), P(a0, rt, sy), P(a1, rt, sy)], new THREE.Vector3(Math.cos(am), 0, Math.sin(am)), w, sy, o);

      // Cap: fan triangle whose edge coordinate measures distance to the rim.
      const ap = rt * Math.cos(Math.PI / sides);
      const c = this._v.set(0, sy, 0).applyMatrix4(this._m).clone();
      const b = this._v.set(...P(a1, rt, sy)).applyMatrix4(this._m).clone();
      const a = this._v.set(...P(a0, rt, sy)).applyMatrix4(this._m).clone();
      this._vert(c, up, 0.5, 0.5, 1e4, 2 * ap, o.color, o.y, o.buildU, 0);
      this._vert(b, up, 0.5, 1.0, 1e4, 2 * ap, o.color, o.y, o.buildU, 0);
      this._vert(a, up, 0.5, 1.0, 1e4, 2 * ap, o.color, o.y, o.buildU, 0);
    }
  }

  build_() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aEdge', new THREE.Float32BufferAttribute(this.edge, 2));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(this.size, 2));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aBuild', new THREE.Float32BufferAttribute(this.build, 2));
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(this.kind, 1));
    const mesh = new THREE.Mesh(g, blockMaterial());
    mesh.frustumCulled = false;
    return mesh;
  }
}

function blockMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...U },
    vertexShader: /* glsl */ `
      uniform float uHead;
      attribute vec2 aEdge;
      attribute vec2 aSize;
      attribute vec3 aColor;
      attribute vec2 aBuild;
      attribute float aKind;
      varying vec3 vW;
      varying vec3 vN;
      varying vec2 vEdge;
      varying vec2 vSize;
      varying vec3 vColor;
      varying float vGrow;
      varying float vKind;
      void main() {
        float g = smoothstep(aBuild.y, aBuild.y + 36.0, uHead);
        g = 1.0 - pow(1.0 - g, 3.0);
        vec3 p = position;
        p.y = aBuild.x + (p.y - aBuild.x) * g;
        vW = p;
        vN = normal;
        vEdge = aEdge;
        vSize = aSize;
        vColor = aColor;
        vGrow = g;
        vKind = aKind;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      varying vec3 vW;
      varying vec3 vN;
      varying vec2 vEdge;
      varying vec2 vSize;
      varying vec3 vColor;
      varying float vGrow;
      varying float vKind;

      void main() {
        if (vGrow < 0.004) discard;
        vec3 N = normalize(vN);
        vec3 toCam = cameraPosition - vW;
        float dist = length(toCam);
        vec3 V = toCam / dist;

        // Distance (world units) from this fragment to the nearest face edge.
        vec2 dd = (0.5 - abs(vEdge - 0.5)) * vSize;
        float de = min(dd.x, dd.y);
        float aa = fwidth(de);
        float line = 1.0 - smoothstep(0.10, 0.10 + max(aa * 1.6, 0.06), de);
        float halo = exp(-de * 1.1) * 0.22;

        float fres = pow(clamp(1.0 - abs(dot(V, N)), 0.0, 1.0), 3.0);
        float side = 1.0 - abs(N.y);
        vec2 cellUV = vEdge * vSize;

        vec3 col = vec3(0.007, 0.010, 0.017) + vColor * 0.03;
        col += vColor * (line * 1.15 + halo * 0.5 + fres * 0.14);
        col += vColor * side * 0.05 * (0.5 + 0.5 * sin(vW.y * 1.4 - uTime * 1.3));
        col += vColor * (1.0 - side) * 0.06;

        if (vKind > 0.5 && vKind < 1.5) {
          // Lit windows: code coming alive
          vec2 q = cellUV / 1.35;
          vec2 id = floor(q);
          vec2 f = fract(q);
          float r = hash21(id + floor(vW.xz * 0.05));
          float on = step(0.66, r);
          float blink = 0.55 + 0.45 * sin(uTime * (0.6 + r * 3.0) + r * 50.0);
          float box = step(0.22, f.x) * step(f.x, 0.78) * step(0.25, f.y) * step(f.y, 0.75);
          col += vColor * on * blink * box * 0.6 * (1.0 - smoothstep(60.0, 260.0, dist));
        } else if (vKind > 1.5) {
          // Inscribed dashes: requirements written into stone
          float row = floor(cellUV.y / 1.25);
          float fy = fract(cellUV.y / 1.25);
          float len = 0.25 + 0.6 * hash11(row * 7.3 + floor(vW.x * 0.3));
          float xx = vEdge.x;
          float dash = step(0.16, xx) * step(xx, 0.16 + len * 0.68) * step(0.35, fy) * step(fy, 0.6);
          float wave = 0.45 + 0.55 * sin(uTime * 1.2 - row * 0.5);
          col += vColor * dash * wave * 0.55;
        }

        // Flash while a block is still rising
        col += vColor * vGrow * (1.0 - vGrow) * 1.6;

        col = mix(col, uFog, fogAmt(dist, vW.y));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
