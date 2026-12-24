// Works out how fingers close round a thing. Hand space: +X thumb side, +Y fingers, +Z out of the palm, metres, wrist at 0.
import * as THREE from 'three';
const D = Math.PI / 180, V = (...a) => new THREE.Vector3(...a);
const FING = ['index', 'middle', 'ring', 'little'], LIM = [92, 108, 72], _q = new THREE.Quaternion(), _p = V(), _r = V(), _ab = V();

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
  // world (hand space) matrices of one finger for the given joint rotations
  fk(f, qs) { const out = []; let M = null; for (let i = 0; i < 4; i++) { const n = f + '_' + i, b = this.b[n]; if (!b) break; const q = qs[i] || b.q; const l = new THREE.Matrix4().compose(b.p, q, V(1, 1, 1)); M = M ? M.clone().multiply(l) : l; out.push(M); } return out; }
  flex(n, a, abd = 0, roll = 0) { return this.b[n].q.clone().multiply(_q.setFromEuler(new THREE.Euler(a * D, roll * D, abd * D, 'ZYX')).clone()); }
  // distance from a point to the handle (capsules, hand space)
  sdf(p, caps) { let d = 9; for (const c of caps) { _ab.subVectors(c.b, c.a); const t = Math.min(1, Math.max(0, _r.subVectors(p, c.a).dot(_ab) / (_ab.lengthSq() || 1))); d = Math.min(d, _r.copy(c.a).addScaledVector(_ab, t).distanceTo(p) - c.r); } return d; }
  wrap(f, caps, o = {}) {
    const a = [...(o.from || [0, 0, 0])], ratio = o.ratio || [1, 1.15, .7], lim = o.lim || LIM, stop = [0, 0, 0], abd = o.abd || 0, sq = o.squash ?? .0015; let guard = 0;
    const build = () => [this.b[f + '_0'].q, this.flex(f + '_1', a[0], abd, o.roll || 0), this.flex(f + '_2', a[1]), this.flex(f + '_3', a[2])];
    while (guard++ < 140 && !(stop[0] && stop[1] && stop[2])) {
      for (let j = 0; j < 3; j++) if (!stop[j]) { a[j] += 1.2 * ratio[j]; if (a[j] >= lim[j]) { a[j] = lim[j]; stop[j] = 1; } }
      const M = this.fk(f, build());
      for (let j = 0; j < 3; j++) { const b = this.b[f + '_' + (j + 1)]; for (const t of [.25, .55, .85]) { _p.set(0, b.L * t, 0).applyMatrix4(M[j + 1]); if (this.sdf(_p, caps) < b.r - sq) { for (let k = 0; k <= j; k++) stop[k] = 1; break; } } }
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
    this.last = { f, x: x.map(v => Math.round(v)), c }; return build(x);
  }
}
