// Works out how fingers close round a thing. Hand space: +X thumb side, +Y fingers, +Z out of the palm, metres, wrist at 0.
import * as THREE from 'three';
const D = Math.PI / 180, V = (...a) => new THREE.Vector3(...a);
const FING = ['index', 'middle', 'ring', 'little'], LIM = [92, 108, 72], _q = new THREE.Quaternion(), _p = V(), _r = V(), _ab = V();

// The real surface of a tool as points with normals (hand space), and the distance to it
export class Cloud {
  constructor(P) { this.P = P; this.h = new Map(); this.g = new Map(); for (let i = 0; i < P.length; i += 6) { const k = this.key(Math.floor(P[i] / .01), Math.floor(P[i + 1] / .01), Math.floor(P[i + 2] / .01)); let a = this.h.get(k); if (!a) this.h.set(k, a = []); a.push(i); } }
  key(x, y, z) { return (x + 64) * 16384 + (y + 64) * 128 + z + 64; }
  near(x, y, z) { const P = this.P, a = Math.floor(x / .01), b = Math.floor(y / .01), c = Math.floor(z / .01); let d = 1, n = -1; for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) for (let k = -2; k < 3; k++) { const l = this.h.get(this.key(a + i, b + j, c + k)); if (l) for (const q of l) { const e = (P[q] - x) ** 2 + (P[q + 1] - y) ** 2 + (P[q + 2] - z) ** 2; if (e < d) { d = e; n = q; } } } return n < 0 ? null : { i: n, d: Math.sqrt(d) }; }
  node(i, j, k) { const key = (i + 512) * 1048576 + (j + 512) * 1024 + k + 512; let v = this.g.get(key); if (v === undefined) { const x = i * .003, y = j * .003, z = k * .003, n = this.near(x, y, z), P = this.P; if (!n) v = .022; else { const q = n.i, s = (x - P[q]) * P[q + 3] + (y - P[q + 1]) * P[q + 4] + (z - P[q + 2]) * P[q + 5]; v = s < 0 ? -n.d : n.d; } this.g.set(key, v); } return v; }
  at(x, y, z) { x /= .003; y /= .003; z /= .003; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k; let s = 0; for (let n = 0; n < 8; n++) { const a = n & 1, b = n >> 1 & 1, c = n >> 2; s += (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w) * this.node(i + a, j + b, k + c); } return s; }
  // the surface point closest to p, and the way out of it
  snap(p) { const n = this.near(p.x, p.y, p.z); if (!n) return null; const P = this.P, q = n.i; return { p: V(P[q], P[q + 1], P[q + 2]), n: V(P[q + 3], P[q + 4], P[q + 5]) }; }
}
// points on the surface of everything in a group, in the group's own space
export function sample(g, c, R, gap = .0024) {
  const out = [], a = V(), b = V(), d = V(), n = V(), e = V(), p = V(), inv = (g.updateMatrixWorld(true), g.matrixWorld.clone().invert()), M = new THREE.Matrix4(); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.traverse(m => { if (!m.isMesh || m.userData.noShadow || m.userData.soft || !m.geometry.attributes.position) return; M.multiplyMatrices(inv, m.matrixWorld); const P = m.geometry.attributes.position, I = m.geometry.index, N = I ? I.count : P.count, flip = M.determinant() < 0 ? -1 : 1; let left = 0;
    for (let t = 0; t < N; t += 3) { const i = I ? I.getX(t) : t, j = I ? I.getX(t + 1) : t + 1, k = I ? I.getX(t + 2) : t + 2; a.fromBufferAttribute(P, i).applyMatrix4(M); if (a.distanceTo(c) > R + .05) continue; b.fromBufferAttribute(P, j).applyMatrix4(M); d.fromBufferAttribute(P, k).applyMatrix4(M); n.subVectors(b, a).cross(e.subVectors(d, a)); const A = n.length() / 2; if (A < 1e-12) continue; n.multiplyScalar(flip / A / 2); left += A / gap / gap; while (left > 0) { left -= 1; let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } p.copy(a).addScaledVector(e.subVectors(b, a), u).addScaledVector(e.subVectors(d, a), v); if (p.distanceTo(c) < R) out.push(p.x, p.y, p.z, n.x, n.y, n.z); } } });
  return out;
}

export class GripSolver {
  constructor(bones, mesh) {
    this.bones = bones; const h = bones.hand; h.parent.updateMatrixWorld(true); const inv = h.matrixWorld.clone().invert();
    // a light copy of the skeleton, relative to the wrist
    this.b = {}; for (const [n, b] of Object.entries(bones)) this.b[n] = { p: b.position.clone(), q: b.quaternion.clone(), par: b.parent?.name in bones ? b.parent.name : null, rel: inv.clone().multiply(b.matrixWorld) };
    // measure each finger bone from the skin: how long, how thick on the palm side
    const pos = mesh.geometry.attributes.position, si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, names = mesh.skeleton.bones.map(b => b.name), m = V(), li = {}, acc = {};
    for (const n in this.b) { li[n] = this.b[n].rel.clone().invert(); acc[n] = { y: 0, z: [], x: [] }; }
    mesh.skeleton.update(); this.skin = []; const toHand = inv.clone().multiply(mesh.matrixWorld);
    for (let i = 0; i < pos.count; i++) { mesh.getVertexPosition(i, m).applyMatrix4(toHand); let best = 0, w = 0; for (let k = 0; k < 4; k++) { const x = sw.getComponent(i, k); if (x > w) { w = x; best = si.getComponent(i, k); } } const n = names[best]; this.skin.push([m.x, m.y, m.z, n]); if (w < .6) continue; const q = m.clone().applyMatrix4(li[n]), a = acc[n]; a.y = Math.max(a.y, q.y); a.z.push([q.y, q.z]); a.x.push(Math.abs(q.x)); }
    for (const n in this.b) { const a = acc[n], k = Object.keys(this.b).find(k => this.b[k].par === n && k !== 'hand'), L = k ? this.b[k].p.length() : a.y; const mid = a.z.filter(p => p[0] > L * .25 && p[0] < L * .8 && p[1] > 0).map(p => p[1]).sort((x, y) => x - y); this.b[n].L = L; this.b[n].r = mid[Math.floor(mid.length * .9)] || .008; }
  }
  palmZ(x, y) { let z = -1; for (const p of this.skin) if (Math.hypot(p[0] - x, p[1] - y) < .009 && p[2] > z && (p[3] === 'hand' || p[3].endsWith('_0') || p[3].endsWith('_1'))) z = p[2]; return z; }
  // the palm as a height map: what a handle comes to rest on
  palm() { if (this.pal) return this.pal; const m = this.pal = new Map(); for (const p of this.skin) if (p[3] === 'hand' || p[3].endsWith('_0')) { const k = Math.round(p[0] / .004) + ',' + Math.round(p[1] / .004); if (!(m.get(k) >= p[2])) m.set(k, p[2]); } return m; }
  // push a tool out of the palm until it just rests on it (sink: how far flesh gives way)
  rest(cloud, sink = .003) { const m = this.palm(); let z = -1; const P = cloud.P; for (let i = 0; i < P.length; i += 6) { const h = m.get(Math.round(P[i] / .004) + ',' + Math.round(P[i + 1] / .004)); if (h !== undefined) z = Math.max(z, h - P[i + 2]); } return z < -.5 ? 0 : z - sink; }
  // world (hand space) matrices of one finger for the given joint rotations
  fk(f, qs) { const out = []; let M = null; for (let i = 0; i < 4; i++) { const n = f + '_' + i, b = this.b[n]; if (!b) break; const q = qs[i] || b.q; const l = new THREE.Matrix4().compose(b.p, q, V(1, 1, 1)); M = M ? M.clone().multiply(l) : l; out.push(M); } return out; }
  flex(n, a, abd = 0, roll = 0) { return this.b[n].q.clone().multiply(_q.setFromEuler(new THREE.Euler(a * D, roll * D, abd * D, 'ZYX')).clone()); }
  // distance from a point to the thing held, negative inside it
  sdf(p, C) { return C ? C.at(p.x, p.y, p.z) : 9; }
  wrap(f, caps, o = {}) {
    const a = [...(o.from || [0, 0, 0])], ratio = o.ratio || [1, 1.15, .7], lim = o.lim || LIM, stop = [0, 0, 0], abd = o.abd || 0, sq = o.squash ?? .0015; let guard = 0;
    const build = () => [this.b[f + '_0'].q, this.flex(f + '_1', a[0], abd, o.roll || 0), this.flex(f + '_2', a[1]), this.flex(f + '_3', a[2])];
    while (guard++ < 140 && !(stop[0] && stop[1] && stop[2])) {
      for (let j = 0; j < 3; j++) if (!stop[j]) { a[j] += 1.2 * ratio[j]; if (a[j] >= lim[j]) { a[j] = lim[j]; stop[j] = 1; } }
      const M = this.fk(f, build());
      for (let j = 0; j < 3; j++) { const b = this.b[f + '_' + (j + 1)]; for (const t of [.25, .55, .85]) { _p.set(0, b.L * t, 0).applyMatrix4(M[j + 1]); if (this.sdf(_p, caps) < (t > .8 && j < 2 ? b.r * .92 : b.r) - sq) { for (let k = 0; k <= j; k++) stop[k] = 1; break; } } }
    }
    return build();
  }
  // move a finger so its pad sits on a point; n = which way the pad should press
  reach(f, target, n, caps, o = {}) {
    const th = f === 'thumb', last = th ? 'thumb_2' : f + '_3', B = this.b[last], mids = th ? [[-38, 38], [-45, 45], [-40, 40], [-10, 62], [-18, 75]] : [[-12, 92], [-14, 14], [0, 100], [0, 62]];
    const build = x => th ? [this.b.thumb_0.q.clone().multiply(_q.setFromEuler(new THREE.Euler(x[0] * D, x[1] * D, x[2] * D)).clone()), this.flex('thumb_1', x[3]), this.flex('thumb_2', x[4])] : [this.b[f + '_0'].q, this.flex(f + '_1', x[0], x[1]), this.flex(f + '_2', x[2]), this.flex(f + '_3', x[3])];
    const pad = V(0, B.L * (o.along ?? .58), B.r * .93), nz = V(), rest = o.rest || (th ? [0, 0, 0, 12, 12] : [35, 0, 40, 25]);
    const cost = x => { const M = this.fk(f, build(x)), T = M[M.length - 1]; _p.copy(pad).applyMatrix4(T); let c = _p.distanceToSquared(target) * 4e5; nz.set(0, 0, 1).transformDirection(T); if (n) c += (1 - nz.dot(n)) * (o.face ?? 6); for (let i = 0; i < x.length; i++) c += ((x[i] - rest[i]) / 60) ** 2 * (o.stiff ?? .35);
      if (caps) for (let j = th ? 1 : 1; j < M.length; j++) { const b = this.b[f + '_' + j]; for (const t of [.15, .5, .85]) { _p.set(0, b.L * t, 0).applyMatrix4(M[j]); const d = this.sdf(_p, caps) - b.r + .0015; if (d < 0) c += d * d * 3e5; } } return c; };
    let x = [...rest], c = cost(x), st = 24; while (st > .4) { let imp = false; for (let i = 0; i < x.length; i++) for (const s of [st, -st]) { const y = [...x]; y[i] = Math.min(mids[i][1], Math.max(mids[i][0], y[i] + s)); const k = cost(y); if (k < c - 1e-7) { c = k; x = y; imp = true; } } if (!imp) st *= .55; }
    this.last = { f, x: x.map(v => Math.round(v)), c }; (this.log ||= {})[f] = this.last; const M = this.fk(f, build(x)); this.last.miss = _p.copy(pad).applyMatrix4(M[M.length - 1]).distanceTo(target) * 1000; return build(x);
  }
}
