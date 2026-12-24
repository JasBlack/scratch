// How the arm gets to where the tool works without going through anything. The hand may turn round the spot and lean, the
// elbow gives way, and of all the ways in the easiest one that is free is taken. What is in the way comes as a distance:
// sculptures know theirs exactly, things in the place by the depth map of their front or their box.
import * as THREE from 'three';
import { toMM, clamp, MM_W } from './space.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Z = V(0, 0, 1);
const FORE = .262, UPPER = .30; // wrist to elbow, elbow to shoulder, metres
// [how far it can turn round the spot, how dear that is, how far it can lean, how dear that is]: a sander has to lie flat, a spray can may come from anywhere
const FREE = { sander: [1.5, .25, .10, 60], scraper: [1.1, 1.1, .35, 7], chisel: [1.3, .7, .5, 4], grinder: [1.1, .9, .35, 6], brush: [1.3, .4, .25, 12], hammer: [1.4, .5, .35, 5], claws: [1.0, .8, .5, 4] }, EASY = [1.4, .45, .75, 1.6];
const HAND = [[0, .030, 0, .030], [0, .078, 0, .030], [.028, .100, .006, .014], [-.028, .100, .006, .014]]; // palm and knuckles, in the hand's own space
const WAYS = []; for (const p of [0, .45, -.45, .9, -.9, 1.4, -1.4]) { WAYS.push([p, 0, 0]); for (const t of [.35, .75]) for (let i = 0; i < 8; i++) WAYS.push([p, Math.cos(i * .7854) * t, Math.sin(i * .7854) * t]); }

export class Arm {
  constructor(A) { this.A = A; this.q = V(); this.g = V(); }
  // what could be in the way this frame
  look(at) {
    const A = this.A, L = this.near = []; for (const s of A.solids) if (s.root.position.distanceTo(at) < s.r / 1000 + 1.0) { s.root.updateMatrixWorld(true); L.push({ s, M: s.mesh.matrixWorld.clone().invert(), b: s.box.clone().multiplyScalar(.5) }); }
    const on = A.on?.(); this.wall = on && Math.abs(at.x) < MM_W / 2000; for (const b of A.street?.bodies || []) { if (b.flat !== undefined) continue; const B = b.box; if (b === on) L.push({ h: b, B }); else if (B.max.y - B.min.y > .3 && B.max.z > .25 && B.distanceToPoint(at) < .9 && !B.containsPoint(at)) L.push({ B }); }
  }
  // metres to the nearest thing, below 0 inside it
  d(p) {
    let m = this.wall ? Math.min(p.y - .02, p.z) : p.y - .02; const q = this.q; for (const o of this.near) {
      if (o.s) { q.copy(p).applyMatrix4(o.M); const x = Math.max(0, Math.abs(q.x) - o.b.x), y = Math.max(0, Math.abs(q.y) - o.b.y), z = Math.max(0, Math.abs(q.z) - o.b.z), out = Math.hypot(x, y, z); if (out / 1000 > m) continue; const f = out > 150 ? 0 : o.s.dist(q); m = Math.min(m, (out ? Math.hypot(out, Math.max(0, f)) : f) / 1000); }
      else { const B = o.B, x = Math.max(B.min.x - p.x, p.x - B.max.x), y = Math.max(B.min.y - p.y, p.y - B.max.y), z = p.z - B.max.z; if (o.h && x < 0 && y < 0 && z < 0) { const f = o.h.z(toMM(p).slice(0, 2)); if (f !== null) m = Math.min(m, (p.z - f / 1000) * .8); } else m = Math.min(m, Math.max(x, y, z) > 0 ? Math.hypot(Math.max(0, x), Math.max(0, y), Math.max(0, z)) : Math.max(x, y, z)); }
    } return m;
  }
  slope(p, e = .012) { const g = this.g, q = V(); for (const k of ['x', 'y', 'z']) { q.copy(p); q[k] += e; const a = this.d(q); q[k] -= 2 * e; g[k] = a - this.d(q); } return g.lengthSq() < 1e-12 ? g.set(0, 1, 0) : g.normalize(); }
  // the arm for a hand that is where it is: elbow and shoulder give way until nothing is touched
  chain(W, HQ, S0, wrist, turns) {
    const back = V(0, -1, 0).applyQuaternion(HQ), want = V().subVectors(S0, W).normalize(), ang = back.angleTo(want), dir = ang < 1e-3 ? want : back.clone().applyAxisAngle(V().crossVectors(back, want).normalize(), Math.min(ang * .82, wrist)), E = V().copy(W).addScaledVector(dir, FORE), S = S0.clone(), p = V(); let hurt = 0;
    for (let n = 0; n <= turns; n++) { hurt = 0;
      for (const f of [.25, .5, .75, 1]) { p.lerpVectors(W, E, f); const r = .044 + .016 * f, h = r + .012 - this.d(p); if (h > 0) { hurt += h * h; if (n < turns && f > .3) E.addScaledVector(this.slope(p), h / f * .9); } }
      for (const m of [.12, .26, .40, .55]) { const l = E.distanceTo(S), f = Math.min(.9, m / l); p.lerpVectors(E, S, f); const h = .078 - this.d(p); if (h > 0) { hurt += h * h * .7; if (n < turns) { const g = this.slope(p); E.addScaledVector(g, h * (1 - f) * .8); S.addScaledVector(g, h * (.4 + f)); } } }
      if (!hurt) break; E.sub(W).setLength(FORE).add(W); }
    const d = E.clone().sub(W).normalize(), a = back.angleTo(d), over = Math.max(0, a - wrist * 1.12); if (over) { E.copy(W).addScaledVector(back.clone().applyAxisAngle(V().crossVectors(back, d).normalize(), wrist * 1.12), FORE); } // a wrist only bends so far
    return { E, S, a, hurt, over };
  }
  pose(P0, Q0, pv, w, F, fq) { const t = Math.hypot(w[1], w[2]), e = new THREE.Quaternion(); if (t > 1e-4) e.setFromAxisAngle(V(w[1] / t, w[2] / t, 0), t); e.multiply(new THREE.Quaternion().setFromAxisAngle(Z, w[0])); const p = P0.clone().sub(pv).addScaledVector(V(0, 0, 1).applyQuaternion(Q0), w[3] || 0).applyQuaternion(e).add(pv), q = e.multiply(Q0); if (F) { p.applyQuaternion(fq).add(F.p); q.premultiply(fq); } return { p, q }; }
  // what a way in costs: how much of the hand, the tool and the arm is inside something, and how awkward it is
  cost(w, a) {
    const { p, q } = this.pose(a.P, a.Q, a.pv, w, a.F, a.fq), c = V(); let bad = 0; const HQ = q.clone().multiply(a.hq), W = a.hp.clone().applyQuaternion(q).add(p), n = a.n;
    for (const [x, y, z, r] of HAND) { c.set(x, y, z).applyQuaternion(HQ).add(W); const h = r + .006 - this.d(c); if (h > 0) bad += h * h; }
    for (const t of a.tool) { c.copy(t).applyQuaternion(q).add(p); const h = .007 - this.d(c); if (h > 0) bad += h * h; }
    const S = a.S(W), k = this.chain(W, HQ, S, a.wrist, 3), [, cp, , ct] = a.free, tilt = w[1] * w[1] + w[2] * w[2], low = Math.max(0, k.E.y - W.y), t = k.S.clone().sub(W).normalize(), off = k.E.clone().sub(W), left = Math.max(0, -off.addScaledVector(t, -off.dot(t)).dot(a.right)), cam = this.A.cam.position, close = Math.max(0, cam.distanceTo(W) * .66 - cam.distanceTo(k.E)); // an elbow hangs down when it can, and points out to the right
    return bad * 9000 + k.hurt * 6000 + k.over * k.over * 30 + Math.max(0, k.a - .55) ** 2 * 3 + w[0] * w[0] * cp + tilt * ct + low * 3 + left * 9 + close * 4 + (w[3] || 0) * (a.back ? 1.2 : 14); // what does not fit is held off a little
  }
  // the way in for this frame: the one in use, small changes to it, and a few of the others in turn
  find(a, was, all) {
    const [mp, , mt] = a.free, fit = w => { const t = Math.hypot(w[1], w[2]), k = t > mt ? mt / t : 1; return [clamp(w[0], -mp, mp), w[1] * k, w[2] * k, clamp(w[3] || 0, 0, .3)]; }, eye = this.A.cam.position.clone().sub(a.F ? a.F.p : a.pv).normalize(); if (a.F) eye.applyQuaternion(a.fq.clone().invert()); const el = Math.hypot(eye.x, eye.y) || 1, ea = Math.acos(clamp(eye.z, -1, 1)) / el, see = [-eye.y * ea, eye.x * ea]; if (!this.near.length) return { w: [0, 0, 0, 0], i: 0, c: 0 }; let best = fit(was.w), b = this.cost(best, a), next = was.i || 0;
    const rest = this.cost([0, 0, 0, 0], a); if (rest < b * .9 || rest < .02) { best = [0, 0, 0, 0]; b = rest; } if (b > .05) { const st = all ? WAYS.length : 14; let alt = null, ac = b * .8 - .03; if (b > .3) for (const p of [0, .7, -.7]) for (const q of [0, .06, .14, .26]) for (const f of [.6, 1]) { const w = fit([p, see[0] * f, see[1] * f, q]), c = this.cost(w, a); if (c < ac) { ac = c; alt = w; } } for (let i = 0; i < st; i++) { const w = fit(WAYS[(next + i) % WAYS.length]), c = this.cost(w, a); if (c < ac) { ac = c; alt = w; } } next = (next + st) % WAYS.length; if (alt) { best = alt; b = ac; } 
      for (const s of all ? [.2, .1, .05] : [.07]) for (const [i, d] of [[0, s], [0, -s], [1, s], [1, -s], [2, s], [2, -s], [3, s * .4], [3, -s * .4]]) { const w = [...best]; w[i] += d; const f = fit(w), c = this.cost(f, a); if (c < b - .002) { b = c; best = f; } } }
    return { w: best, i: next, c: b };
  }
}
// points of the tool that stand well clear of the spot it works on, as far apart as can be
export function outline(cloud, n = 9) {
  const P = []; for (let i = 0; i < cloud.length; i += 6 * 5) { const p = V(cloud[i], cloud[i + 1], cloud[i + 2]); if (p.z > .035 && p.length() > .05) P.push(p); } if (!P.length) return []; const out = [P.reduce((a, b) => b.lengthSq() > a.lengthSq() ? b : a)], D = P.map(p => p.distanceTo(out[0]));
  while (out.length < Math.min(n, P.length)) { let k = 0; for (let i = 1; i < P.length; i++) if (D[i] > D[k]) k = i; out.push(P[k]); for (let i = 0; i < P.length; i++) D[i] = Math.min(D[i], P[i].distanceTo(P[k])); } return out;
}
export const free = id => FREE[id] || EASY;
