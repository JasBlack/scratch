// Peeling: a sheet of paint that lifts, folds over the hand and tears along its sides as you pull.
import * as THREE from 'three';
import { MM_W, MM_H, toWorld, rnd, clamp, GROUND } from './space.js';

const NX = 14, NL = 72, TAU = Math.PI * 2;
const h1 = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const noise = (x, s) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i + s * 57.3) * (1 - u) + h1(i + 1 + s * 57.3) * u; };

export class Peel {
  constructor(scene, layers) {
    this.scene = scene; this.layers = layers; this.fallen = []; this.cur = null; this._v = new THREE.Vector3();
  }
  material(slot, back) {
    const mat = new THREE.MeshPhysicalMaterial({ roughness: .55, side: THREE.DoubleSide });
    mat.onBeforeCompile = sh => {
      sh.uniforms.uPhotos = { value: this.layers.photo }; sh.uniforms.uSmall = this.layers.small; sh.uniforms.uSlot = { value: slot }; sh.uniforms.uBack = { value: new THREE.Vector3(...back) };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uPhotos,uSmall; uniform float uSlot; uniform vec3 uBack; varying vec2 vP;\nvec3 snap(vec3 c,vec2 uv,float slot){ return c.r+c.g+c.b<.004? texture(uSmall,vec3(uv,slot)).rgb : c; }')
        .replace('#include <map_fragment>', 'vec3 ph=snap(texture(uPhotos,vec3(vP,uSlot)).rgb,vP,uSlot); float g=fract(sin(dot(floor(vP*900.),vec2(12.99,78.2)))*43758.5); vec3 cc=gl_FrontFacing? ph : mix(uBack,ph,.10)*(.93+.1*g); diffuseColor.rgb=pow(cc,vec3(2.2));');
    };
    return mat;
  }
  start(p, width, slot, back) {
    const g = new THREE.BufferGeometry(), n = (NX + 1) * (NL + 1), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    for (let j = 0; j < NL; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    g.setIndex(idx); const m = new THREE.Mesh(g, this.material(slot, back)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m);
    this.cur = { m, w: width, path: [[...p]], len: [0], f: [...p], dir: [1, 0], seed: rnd(50), L: 0, hand: [...p], z: 26, breakAt: rnd(520, 1100) };
  }
  // move the hand to p (mm); returns how far the tear front moved, as a segment, or null
  pull(p, dt) {
    const c = this.cur; if (!c) return null; c.hand = [...p]; const R = c.R = clamp(c.w * .32, 9, 24);
    const dx = p[0] - c.f[0], dy = p[1] - c.f[1], D = Math.hypot(dx, dy); if (D < 1) return null;
    const free = Math.max(6, c.L - R * 2.4), pull = D - free; if (pull <= .6) return null;
    const step = Math.min(pull * .55, 1400 * dt), tx = dx / D, ty = dy / D, k = clamp(step / 24, .05, .6);
    let ux = c.dir[0] * (1 - k) + tx * k, uy = c.dir[1] * (1 - k) + ty * k; if (c.L < 14) { ux = tx; uy = ty; } const l = Math.hypot(ux, uy) || 1; c.dir = [ux / l, uy / l];
    const a = [...c.f], b = [a[0] + c.dir[0] * step, a[1] + c.dir[1] * step]; c.f = b; c.L += step; c.path.push(b); c.len.push(c.L);
    return { a, b, dir: c.dir, w: c.w, seed: c.seed, done: c.L > c.breakAt || !c.put && (b[0] < -20 || b[1] < -20 || b[0] > MM_W + 20 || b[1] > MM_H + 20) };
  }
  at(s) { const c = this.cur, L = c.len; let i = c.hintI || 0; if (L[i] > s) i = 0; while (i < L.length - 2 && L[i + 1] < s) i++; c.hintI = i; const t = L.length > 1 ? clamp((s - L[i]) / (L[i + 1] - L[i] || 1), 0, 1) : 0, a = c.path[i], b = c.path[Math.min(i + 1, L.length - 1)]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  shape(depthMM, time) {
    const c = this.cur; if (!c || c.L < 2) return; const g = c.m.geometry, P = g.attributes.position.array, UV = g.attributes.uv.array;
    const R = c.R || 14, L = Math.min(c.L, 900), f = c.dir, n = [-f[1], f[0]], arc = Math.min(L, R * 2.5), H = c.hand;
    // where the curl ends, and the straight part that runs to the fingers
    const th0 = arc / R, ex = c.f[0] - f[0] * R * Math.sin(th0), ey = c.f[1] - f[1] * R * Math.sin(th0), ez = depthMM + R * (1 - Math.cos(th0)), rest = L - arc;
    const hx = H[0] - ex, hy = H[1] - ey, hz = depthMM + c.z + 22 - ez, hd = Math.hypot(hx, hy, hz) || 1, slack = Math.max(0, rest - hd);
    c.hintI = 0;
    for (let j = 0; j <= NL; j++) {
      const v = j / NL, d = v * L, src = this.at(Math.max(0, c.L - d)); let x, y, z;
      if (d <= arc) { const th = d / R; x = c.f[0] - f[0] * R * Math.sin(th); y = c.f[1] - f[1] * R * Math.sin(th); z = depthMM + R * (1 - Math.cos(th)); }
      else { const t = (d - arc) / (rest || 1), sag = Math.sin(t * Math.PI); x = ex + hx * t; y = ey + hy * t - sag * slack * .22; z = ez + hz * t + sag * (Math.min(slack, 130) * .55 + Math.sin(time * 9 + t * 7) * 1.5); }
      const taper = Math.min(1, .25 + (c.L - d) / 26);                                // the first bit you got a nail under is narrow
      for (let i = 0; i <= NX; i++) {
        const u = i / NX * 2 - 1, sg = u < 0 ? 0 : 1, s = c.L - d, ww = c.w * taper * (1 + .22 * (noise(s * .05 + c.seed, sg + 1) - .5) * 2 + .1 * (noise(s * .31, sg + 3) - .5)), o = (j * (NX + 1) + i), e = u * ww, cup = u * u * Math.min(6, c.w * .1) * Math.min(1, d / arc);
        const wx = x + n[0] * e, wy = y + n[1] * e, wz = z + cup + (noise(s * .1 + u * 3, 9) - .5) * 1.6;
        if (c.put) c.put(this._v, wx, wy, wz); else toWorld(this._v, wx, wy, wz); P[o * 3] = this._v.x; P[o * 3 + 1] = this._v.y; P[o * 3 + 2] = this._v.z;
        const U = src[0] + n[0] * e, W = src[1] + n[1] * e; if (c.uv) { const q = c.uv([U, W]); UV[o * 2] = q[0]; UV[o * 2 + 1] = q[1]; } else { UV[o * 2] = U / MM_W; UV[o * 2 + 1] = W / MM_H; }
      }
    }
    g.attributes.position.needsUpdate = g.attributes.uv.needsUpdate = true; g.computeVertexNormals();
  }
  release() {
    const c = this.cur; this.cur = null; if (!c) return; if (c.L < 12) { this.scene.remove(c.m); c.m.geometry.dispose(); c.m.material.dispose(); return; }
    // hand the sheet over to gravity: recentre it so it can tumble
    const g = c.m.geometry; g.computeBoundingBox(); const m = g.boundingBox.getCenter(new THREE.Vector3()); g.translate(-m.x, -m.y, -m.z); c.m.position.copy(m); g.computeBoundingSphere();
    this.fallen.push({ m: c.m, v: new THREE.Vector3(rnd(-.1, .1), .1, rnd(.25, .5)), w: new THREE.Vector3(rnd(-2, 2), rnd(-1.5, 1.5), rnd(-1.5, 1.5)), r: g.boundingSphere.radius, rest: false, t: 0 });
    if (this.fallen.length > 14) { const o = this.fallen.shift(); this.scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); }
  }
  update(dt) {
    for (const f of this.fallen) { if (f.rest) continue; f.t += dt; f.v.y -= 9.81 * dt * .55; f.v.multiplyScalar(Math.exp(-dt * 1.5)); f.v.x += Math.sin(f.t * 5) * dt * .7; f.m.position.addScaledVector(f.v, dt); f.m.rotation.x += f.w.x * dt; f.m.rotation.y += f.w.y * dt; f.m.rotation.z += f.w.z * dt;
      if (f.m.position.z < f.r * .35 + .01) f.m.position.z = f.r * .35 + .01;
      if (f.m.position.y < GROUND + f.r * .32) { f.m.position.y = GROUND + .012; f.m.rotation.x = -Math.PI / 2 + rnd(-.12, .12); f.m.rotation.y = rnd(-.1, .1); f.m.scale.z = .35; f.rest = true; } }
  }
  // the sheets that came off, for a take (nothing is being pulled when one begins). three brings a disposed mesh back when it is drawn again
  snapshot() { return this.fallen.map(f => ({ ...f, v: f.v.clone(), w: f.w.clone(), pos: f.m.position.clone(), rot: f.m.rotation.clone(), sc: f.m.scale.clone() })); }
  restore(S) { this.clear(); this.fallen = S.map(({ pos, rot, sc, ...f }) => { f.m.position.copy(pos); f.m.rotation.copy(rot); f.m.scale.copy(sc); this.scene.add(f.m); return f; }); }
  clear() { if (this.cur) { this.scene.remove(this.cur.m); this.cur = null; } for (const f of this.fallen) { this.scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); } this.fallen = []; }
}
