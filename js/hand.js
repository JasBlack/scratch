// The hand, what it holds, and the arm behind it.
import * as THREE from 'three';
import { models } from './start.js';
import { GripSolver, Cloud, sample } from './grip.js';
import { Sleeve } from './sleeve.js';
import { Arm, outline, free } from './arm.js';
import { HOLD, buildTool } from './held.js';
import { POSE } from './poses.js';
import { toWorld, clamp, damp, rnd } from './space.js';

const V = (...a) => new THREE.Vector3(...a), FING = ['index', 'middle', 'ring', 'little'], ONE = V(1, 1, 1);
const SKIN = { light: [1, 1, 1], tan: [.88, .76, .68], brown: [.50, .36, .28], dark: [.27, .18, .14] };

// turn towards something, as fast as a wrist can and no faster
const turnTo = (q, to, k, most, dt) => q.clone().slerp(to, Math.min(1 - Math.exp(-dt * k), most * dt / Math.max(1e-4, q.angleTo(to))));

export class Hand {
  constructor(scene, A) {
    this.A = A; this.scene = scene; this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    this.hold = new THREE.Group(); this.group.add(this.hold); this.tools = {}; this.skins = Object.keys(SKIN); this.skin = A.store.get('skin', 'tan'); if (!SKIN[this.skin]) this.skin = 'tan'; this.stuck = [];
    this.L = models(); this.s = { z: .03, phi: 0, roll: 0, pitch: 0, kick: 0, p: V(), S: V(.4, .3, .7), first: true }; this.ready = this.load().catch(e => console.warn('hand', e));
  }
  async load() {
    const g = await this.L.loadAsync('assets/models/hand.glb'); this.arm = g.scene; this.bones = {}; g.scene.traverse(o => { if (o.isBone) { o.name = o.userData.name || o.name; this.bones[o.name] = o; } else o.name = '_' + o.name; if (o.isSkinnedMesh) this.mesh = o; });
    const m = this.mesh; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; const old = m.material, u = this.u = { uSunDir: this.A.wall.userData.u.uSunDir };
    const mat = m.material = new THREE.MeshPhysicalMaterial({ map: old.map, normalMap: old.normalMap, roughnessMap: old.roughnessMap, roughness: .92, metalness: 0, specularIntensity: .55, envMapIntensity: .9 }); mat.normalScale.set(1.15, 1.15);
    // light bleeds red through skin where it turns away from the sun
    mat.onBeforeCompile = sh => { sh.uniforms.uSunDir = u.uSunDir; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunDir;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 sd=normalize((viewMatrix*vec4(uSunDir,0.)).xyz); float nl=dot(normal,sd); reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.62,.17,.08)*smoothstep(-.34,.06,nl)*(1.-smoothstep(.06,.42,nl))*saturate(dot(normal,normalize(vViewPosition))*1.4)*.13; }`); };
    this.solver = new GripSolver(this.bones, m); this.group.add(this.arm); this.setSkin(this.skin); this.sleeve = new Sleeve(this.group); this.reach = new Arm(this.A);
    this.loaded = true; if (this.tool) await this.setTool(this.tool); this.group.visible = true;
  }
  setSkin(s) { this.skin = s; this.A.store.set('skin', s); if (this.mesh) this.mesh.material.color.setRGB(...SKIN[s]); }
  async getTool(id, model) {
    if (this.tools[id]) return this.tools[id]; const h = HOLD[id], o = { id, h, g: new THREE.Group(), grips: null }; this.tools[id] = o;
    o.p = (async () => { try { await buildTool(o, h, this.L, this.A); } catch (e) { console.warn('tool', id, e); } o.g.traverse(m => { if (m.isMesh && !m.userData.noShadow) m.castShadow = m.receiveShadow = true; }); })(); return o;
  }
  async setTool(tool) {
    this.tool = tool; if (!this.loaded) return; const o = await this.getTool(tool.id, tool.model); await o.p; if (this.tool !== tool) return;
    this.hold.clear(); this.hold.add(o.g); this.cur = o; if (!o.grips) { o.cloud = sample(o.g, V(...(o.h.at || [0, 0, 0])).sub(V(...(o.h.bore || [0, 0, 0]))), .17); o.grips = POSE[tool.id] ? this.posed(POSE[tool.id]) : this.grip(o.h, o.cloud); o.out = outline(o.cloud); } this.s.swap = 1;
    for (const n in o.grips.q) (this.want ||= {})[n] = o.grips.q[n]; if (this.s.first) for (const n in this.want) this.bones[n].quaternion.copy(this.want[n]);
  }
  // a grip that was solved beforehand (js/poses.js)
  posed({ m, j, k }) {
    const S = this.solver, D = Math.PI / 180, set = j => { const q = {}; FING.forEach((f, i) => { const a = j.slice(1 + i * 4, 5 + i * 4); q[f + '_0'] = S.flex(f + '_0', j[0] * [0, 0, .45, 1][i]); q[f + '_1'] = S.flex(f + '_1', a[0], a[1]); q[f + '_2'] = S.flex(f + '_2', a[2]); q[f + '_3'] = S.flex(f + '_3', a[3]); }); const t = j.slice(17); q.thumb_0 = S.b.thumb_0.q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(t[0] * D, t[1] * D, t[2] * D))); q.thumb_1 = S.flex('thumb_1', t[3]); q.thumb_2 = S.flex('thumb_2', t[4]); return q; };
    const M = new THREE.Matrix4().compose(V(m[0], m[1], m[2]).multiplyScalar(.001), new THREE.Quaternion(m[3], m[4], m[5], m[6]).normalize(), V(1, 1, 1)); return { q: set(j), q2: k ? set(k) : {}, tool: M, M: M.clone().invert(), log: {} };
  }
  // ── how the hand closes round this tool: it rests on the palm, the fingers close until they touch its real surface ──
  grip(h, pts = []) {
    const S = this.solver, q = {}, q2 = {}, put = (o, f, a) => a.forEach((x, i) => { o[f + '_' + i] = x; }); S.log = {};
    const off = V(...(h.bore || [0, 0, 0])), zt = V(...h.dir).normalize().negate(), xt = V(...h.x); xt.addScaledVector(zt, -xt.dot(zt)).normalize(); const yt = V().crossVectors(zt, xt), c = V(h.c[0], h.c[1], h.c[2] ?? 0);
    const M = new THREE.Matrix4().makeBasis(xt, yt, zt), at = V(...h.at).sub(off).applyMatrix4(M); M.setPosition(c.sub(at)); // tool in hand
    const p = V(), n = V(), move = () => { const o = new Float32Array(pts.length); for (let i = 0; i < pts.length; i += 6) { p.set(pts[i], pts[i + 1], pts[i + 2]).applyMatrix4(M); n.set(pts[i + 3], pts[i + 4], pts[i + 5]).transformDirection(M); o[i] = p.x; o[i + 1] = p.y; o[i + 2] = p.z; o[i + 3] = n.x; o[i + 4] = n.y; o[i + 5] = n.z; } return { P: o }; };
    let C = null; if (pts.length) { let r = move(); if (h.c[2] === undefined) { const e = M.elements; e[14] += S.rest(r, h.sink); r = move(); } C = new Cloud(r.P); }
    const toHand = a => V(...a).sub(off).applyMatrix4(M), nHand = a => V(...a).transformDirection(M);
    // a finger goes to a spot on the surface (`to`), or closes round (`wrap`), or keeps a set shape. `to2` is where it goes when it presses
    const reach = (f, o, to) => { let t = toHand(to), m = o.n && nHand(o.n).normalize(); if (!o.raw && C) { const s = C.snap(t); if (s) { t = s.p; if (!m) m = s.n.clone().negate(); } } return S.reach(f, t, m, C, o); };
    const one = (f, o) => { if (o.to) { put(q, f, reach(f, o, o.to)); if (o.to2) put(q2, f, reach(f, { ...o, rest: S.last.x }, o.to2)); } else if (o.set) put(q, f, [S.b[f + '_0'].q, S.flex(f + '_1', o.set[0], o.abd || 0), S.flex(f + '_2', o.set[1]), S.flex(f + '_3', o.set[2])]); else put(q, f, S.wrap(f, C, o)); };
    for (const f of FING) one(f, h.fingers?.[f] || h.fingers?.all || {});
    const t = h.thumb || {}; if (t.to) put(q, 'thumb', reach('thumb', t, t.to)); else put(q, 'thumb', [S.b.thumb_0.q, S.flex('thumb_1', 10), S.flex('thumb_2', 15)]);
    return { q, q2, tool: M.clone(), M: M.clone().invert(), C, log: S.log }; // hand in tool space
  }
  // claws: the fingers open until the outer nails stand 2 x size apart, and the marks start where the nails really are
  open(size) {
    const o = this.cur, h = o.h, S = this.solver, tip = a => { const fs = {}; FING.forEach((f, i) => { fs[f] = { ...h.fingers[f], abd: a * [1, .36, -.32, -1][i] }; }); const g = this.grip({ ...h, fingers: fs }), t = FING.map(f => { const M = S.fk(f, [0, 1, 2, 3].map(i => g.q[f + '_' + i])), b = S.b[f + '_3']; return V(0, b.L, 0).applyMatrix4(M[3]); }); return { g, w: t[0].distanceTo(t[3]) * 500 }; };
    o.open = size; let lo = -14, hi = 20, r; const s = tip(5).w > tip(0).w ? 1 : -1; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; r = tip(m * s); if (r.w < size) lo = m; else hi = m; } o.spread = r.w; o.grips = r.g; for (const n in r.g.q) this.want[n] = r.g.q[n];
  }
  nails() { this.group.updateMatrixWorld(true); const F = this.A.hstate.frame, T = this.hold.position, N = this.A.nails ||= [[0, 0], [0, 0], [0, 0], [0, 0]]; FING.forEach((f, i) => { const v = V(0, this.solver.b[f + '_3'].L, 0).applyMatrix4(this.bones[f + '_3'].matrixWorld); if (F) { v.sub(F.p).applyQuaternion(F.q.clone().invert()); N[i] = [v.x * 1000, v.y * 1000, v.z * 1000]; return; } N[i] = [(v.x - T.x) * 1000, (v.y - T.y) * 1000, v.z * 1000]; }); }
  stick(p, t, fn) { const o = HOLD.banger, m = o.stuck(this.A), F = this.A.hstate.frame; if (F) { m.position.copy(F.p).addScaledVector(F.n, .009); m.quaternion.premultiply(F.q); } else toWorld(m.position, p[0], p[1], (this.A.hstate.z || 0) + 9); this.scene.add(m); this.stuck.push({ m, t, fn, p, on: F && this.A.on() }); }
  update(dt, H, now, view) {
    for (let i = this.stuck.length - 1; i >= 0; i--) { const k = this.stuck[i]; k.t -= dt; k.m.userData.burn?.(k.t, now, this.A); if (k.t <= 0) { this.scene.remove(k.m); this.stuck.splice(i, 1); k.fn(); } }
    if (!this.loaded || !this.cur) return; if (this.cur.id === 'claws' && this.cur.open !== this.A.size()) this.open(this.A.size()); const s = this.s, h = this.cur.h, tool = this.tool, down = H.down, k = s.first ? 1 : 0;
    // contact: the tip rests on the paint while working, hangs just off it otherwise
    const off = (typeof tool.off === 'function' ? tool.off(this.A.size()) : tool.off || 0) / 1000 * .75, lift = down ? 0 : (h.lift ?? .02), zt = (H.z || 0) / 1000 + off + lift; s.z = k ? zt : damp(s.z, zt, down ? 40 : 14, dt);
    s.kick = damp(s.kick, H.kick, 60, dt); s.swap = damp(s.swap || 0, 0, 9, dt); s.trg = damp(s.trg || 0, down ? this.cur.pull ?? 1 : 0, 26, dt);
    // blades turn into the stroke as far as a wrist allows
    const face = (h.face || 0) * Math.PI / 180; let phi = 0; if (h.turn) { const per = h.flip ? Math.PI : 2 * Math.PI; let w = -Math.atan2(H.dir[0], H.dir[1]) - face - (h.turn90 ? Math.PI / 2 : 0); w -= Math.round(w / per) * per; phi = clamp(w, -h.turn, h.turn); }
    s.phi = k ? phi : damp(s.phi, phi, 7, dt); const vx = H.dir[0] * H.spd, vy = H.dir[1] * H.spd; s.roll = damp(s.roll, -vx * (h.sway ?? .16), 8, dt); s.pitch = damp(s.pitch, vy * (h.sway ?? .16), 8, dt);
    const idle = down ? .25 : 1, bz = down && tool.buzz ? tool.buzz * .0009 : 0, jig = down && tool.shake ? H.spd * tool.shake * .0014 : 0;
    // swing: back, over, hit, rebound
    let sw = 0; if (H.swing > 0) { const x = 1 - H.swing; sw = x < .3 ? -Math.sin(x / .3 * 1.5708) : x < .55 ? -Math.cos((x - .3) / .25 * 1.5708) : Math.sin((x - .55) / .45 * Math.PI) * -.16; }
    const T = this.hold, F = H.frame; if (F) T.position.set(0, 0, 0); else toWorld(T.position, H.pos[0], H.pos[1], 0); T.position.z = s.z + s.kick * .012 + s.swap * .10; T.position.y += Math.sin(now * 1.3) * .0022 * idle - s.swap * .16; T.position.x += Math.sin(now * .9 + 1) * .0018 * idle + rnd(-bz - jig, bz + jig); T.position.y += rnd(-bz - jig, bz + jig);
    s.away = damp(s.away || 0, !down && (view.d > 11.5 || s.faraway) ? 1 : 0, 5, dt); const gone = V(.35, -1.3, .9).multiplyScalar(s.away > .001 ? s.away : 0); T.position.add(gone); this.group.visible = s.away < .97;
    let P, X; const ti = (h.tilt ?? 40) * Math.PI / 180;
    if (h.out) { P = V(...h.out).normalize(); X = V(1, 0, 0).applyAxisAngle(V(0, 0, 1), (h.roll || 0) * Math.PI / 180); X.addScaledVector(P, -X.dot(P)).normalize(); } else { P = V(Math.sin(face) * Math.sin(ti), -Math.cos(face) * Math.sin(ti), Math.cos(ti)); X = V(Math.cos(face), Math.sin(face), 0); if (h.edge) X.cross(P); }
    const Y = V().crossVectors(P, X), Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, P));
    s.rollNow = Math.atan2(X.y, X.x);
    const Rz = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), s.phi), lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(-s.pitch + Math.sin(now * 1.1) * .008 * idle, -s.roll + Math.sin(now * .7) * .008 * idle, 0)), Q1 = lean.multiply(Rz).multiply(Q);
    { const n = V(0, 0, 1).applyQuaternion(Q1), nz = Math.max(.35, n.z), k = off > 0 ? (T.position.z - (H.z || 0) / 1000) / nz : -(this.cur.ball || 0); T.position.x += n.x * k; T.position.y += n.y * k; }
    // the way in: worked out as if the hand hung still, then the swing and the shaking ride on it
    const gm = this.cur.grips.M, fq = F ? s.fq = !s.fq || k ? F.q.clone() : turnTo(s.fq, F.q, 10, 4.2, dt) : s.fq = null, pv = F ? V() : V(T.position.x, T.position.y, (H.z || 0) / 1000), at = F ? F.p : pv.clone().sub(V(gone.x, gone.y, 0)), hq = new THREE.Quaternion().setFromRotationMatrix(gm), hp = V().setFromMatrixPosition(gm);
    const jump = k || !s.at || s.at.distanceTo(at) > .12; s.at = at.clone(); this.reach.look(at); const way = s.way = this.reach.find({ P: T.position, Q: Q1, pv, F, fq, hp, hq, tool: this.cur.out || [], wrist: h.wrist ?? .75, free: free(this.cur.id), back: off > 0, right: V(1, 0, 0).transformDirection(this.A.cam.matrixWorld), S: W => this.shoulder(W, view, F) }, s.way || { w: [0, 0, 0, 0] }, jump);
    s.w = k || !s.w ? [...way.w] : s.w.map((x, i) => x + clamp(damp(x, way.w[i], down ? 6 : 9, dt) - x, -2.6 * dt, 2.6 * dt));
    T.quaternion.copy(Q1); if (sw) { const pv = V(0, -.46, .10).applyQuaternion(Q1), sq = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0).applyQuaternion(Q1), -sw * .62); T.position.add(pv).sub(pv.applyQuaternion(sq)); T.quaternion.premultiply(sq); }
    { const o = this.reach.pose(T.position, T.quaternion, pv, s.w, F, fq); T.position.copy(o.p); T.quaternion.copy(o.q); } // everything above was worked out against a flat wall
    if (s.on !== !!F) { if (s.lp && !k) { s.jp = s.lp.clone().sub(T.position); s.jq = s.lq.clone().multiply(T.quaternion.clone().invert()); } s.on = !!F; } // from one surface to the other in one move
    if (s.jp) { const e = Math.exp(-dt * 9); s.jp = s.jp.clone().multiplyScalar(e); s.jq = s.jq.clone().slerp(new THREE.Quaternion(), 1 - e); T.position.add(s.jp); T.quaternion.premultiply(s.jq); if (s.jp.length() < 2e-4) s.jp = s.jq = null; } s.lp = T.position.clone(); s.lq = T.quaternion.clone(); s.faraway = this.far(view);
    T.updateMatrixWorld(true); this.cur.live?.(H, now, dt, this.A, tool);
    // hand from tool, forearm from elbow
    const HW = T.matrixWorld.clone().multiply(this.cur.grips.M), W = V(), HQ = new THREE.Quaternion(), sc = V(); HW.decompose(W, HQ, sc);
    const St = this.shoulder(W, view, F), back = V(0, -1, 0).applyQuaternion(HQ), c = this.reach.chain(W, HQ, St, h.wrist ?? .75, 5); if (k) s.S.copy(c.S); else s.S = s.S.clone().lerp(c.S, 1 - Math.exp(-dt * 6));
    const to = c.E.sub(W).normalize(), dirA = k || !s.fore ? to : (() => { const a = s.fore.angleTo(to); return a < 1e-4 ? to : s.fore.clone().lerp(to, Math.min(1 - Math.exp(-dt * 10), 4.5 * dt / a)).normalize(); })(); s.fore = dirA.clone();
    const FQ = new THREE.Quaternion().setFromUnitVectors(back, dirA).multiply(HQ), f = this.bones.forearm, hb = this.bones.hand;
    // put the wrist joint exactly where the hand wants it
    f.quaternion.identity(); f.position.set(0, 0, 0); const wq = hb.position.clone(); let r = f.parent; while (r && r !== this.arm) { r.position.set(0, 0, 0); r.quaternion.identity(); r = r.parent; }
    this.arm.quaternion.copy(FQ); this.arm.position.copy(W).sub(wq.applyQuaternion(FQ)); hb.quaternion.copy(FQ).invert().multiply(HQ);
    const e = s.first ? 1 : 1 - Math.exp(-dt * 14); const q2 = this.cur.grips.q2, bq = new THREE.Quaternion(); for (const n in this.want) this.bones[n].quaternion.slerp(q2[n] ? bq.copy(this.want[n]).slerp(q2[n], s.trg) : this.want[n], e);
    if (this.cur.id === 'claws') this.nails();
    this.sleeve.update(W, dirA, s.S, HQ); s.first = false;
  }
  // close to something, the hand does not go off to a wall far behind it
  far(view) { return view.d < 2.6 && this.s.at.distanceTo(this.A.cam.position) > Math.max(2.3, view.d + .9); }
  // the arm comes from where you stand: low, a little to the right, off the edge of the picture
  shoulder(W, view, F) {
    const on = this.A.on?.(), over = on && !on.vol && on.flat === undefined ? on.box.max.z + .4 : -9, hh = Math.tan(this.A.cam.fov * Math.PI / 360) * view.d, St = V(view.x + (W.x - view.x) * .55 + .20 + .1 * view.d, Math.min(view.y - hh - .1, W.y - .42), Math.max((view.z || 0) + Math.min(view.d * .42, .9), over)); if (F || Math.abs(view.yaw) > 1.3) { const c = Math.cos(view.yaw), n = Math.sin(view.yaw), x = W.x - view.x, z = W.z - view.z, a = x * c - z * n, b = x * n + z * c, X = a * .55 + .2 + .1 * view.d, Z = Math.max(Math.min(view.d * .42, .9), b + .22); St.x = view.x + X * c + Z * n; St.z = view.z - X * n + Z * c; } return St;
  }
}
