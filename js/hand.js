// The hand, what it holds, and the arm behind it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GripSolver } from './grip.js';
import { Sleeve } from './sleeve.js';
import { HOLD, buildTool } from './held.js';
import { toWorld, clamp, damp, rnd } from './space.js';

const V = (...a) => new THREE.Vector3(...a), FING = ['index', 'middle', 'ring', 'little'], ONE = V(1, 1, 1);
const SKIN = { light: [1, 1, 1], tan: [.88, .76, .68], brown: [.50, .36, .28], dark: [.27, .18, .14] };

export class Hand {
  constructor(scene, A) {
    this.A = A; this.scene = scene; this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    this.hold = new THREE.Group(); this.group.add(this.hold); this.tools = {}; this.skins = Object.keys(SKIN); this.skin = A.store.get('skin', 'tan'); if (!SKIN[this.skin]) this.skin = 'tan'; this.stuck = [];
    this.L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); this.s = { z: .03, phi: 0, roll: 0, pitch: 0, kick: 0, p: V(), S: V(.4, .3, .7), first: true }; this.ready = this.load().catch(e => console.warn('hand', e));
  }
  async load() {
    const g = await this.L.loadAsync('assets/models/hand.glb'); this.arm = g.scene; this.bones = {}; g.scene.traverse(o => { if (o.isBone) { o.name = o.userData.name || o.name; this.bones[o.name] = o; } else o.name = '_' + o.name; if (o.isSkinnedMesh) this.mesh = o; });
    const m = this.mesh; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; const old = m.material, u = this.u = { uSunDir: this.A.wall.userData.u.uSunDir };
    const mat = m.material = new THREE.MeshPhysicalMaterial({ map: old.map, normalMap: old.normalMap, roughnessMap: old.roughnessMap, roughness: .92, metalness: 0, specularIntensity: .55, envMapIntensity: .9 }); mat.normalScale.set(1.15, 1.15);
    // light bleeds red through skin where it turns away from the sun
    mat.onBeforeCompile = sh => { sh.uniforms.uSunDir = u.uSunDir; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunDir;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 sd=normalize((viewMatrix*vec4(uSunDir,0.)).xyz); float nl=dot(normal,sd); reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.62,.17,.08)*smoothstep(-.34,.06,nl)*(1.-smoothstep(.06,.42,nl))*saturate(dot(normal,normalize(vViewPosition))*1.4)*.13; }`); };
    this.solver = new GripSolver(this.bones, m); this.group.add(this.arm); this.setSkin(this.skin); this.sleeve = new Sleeve(this.group);
    this.loaded = true; if (this.tool) await this.setTool(this.tool); this.group.visible = true;
  }
  setSkin(s) { this.skin = s; this.A.store.set('skin', s); if (this.mesh) this.mesh.material.color.setRGB(...SKIN[s]); }
  async getTool(id, model) {
    if (this.tools[id]) return this.tools[id]; const h = HOLD[id], o = { id, h, g: new THREE.Group(), grips: null }; this.tools[id] = o;
    o.p = (async () => { try { await buildTool(o, h, this.L, this.A); } catch (e) { console.warn('tool', id, e); } o.g.traverse(m => { if (m.isMesh && !m.userData.noShadow) m.castShadow = m.receiveShadow = true; }); })(); return o;
  }
  async setTool(tool) {
    this.tool = tool; if (!this.loaded) return; const o = await this.getTool(tool.id, tool.model); await o.p; if (this.tool !== tool) return;
    this.hold.clear(); this.hold.add(o.g); this.cur = o; o.grips ||= this.grip(o.h); this.s.swap = 1;
    for (const n in o.grips.q) (this.want ||= {})[n] = o.grips.q[n]; if (this.s.first) for (const n in this.want) this.bones[n].quaternion.copy(this.want[n]);
  }
  // ── how the hand closes round this tool ──
  grip(h) {
    const S = this.solver, q = {}, put = (f, a) => a.forEach((x, i) => { q[f + '_' + i] = x; });
    const zt = V(...h.dir).normalize().negate(), xt = V(...h.x); xt.addScaledVector(zt, -xt.dot(zt)).normalize(); const yt = V().crossVectors(zt, xt), c = V(...h.c); if (h.r !== undefined) c.z = S.palmZ(c.x, c.y) + h.r;
    const M = new THREE.Matrix4().makeBasis(xt, yt, zt), at = V(...h.at).applyMatrix4(M); M.setPosition(c.sub(at)); // tool in hand
    const caps = (h.caps || []).map(k => ({ a: V(...k[0]).applyMatrix4(M), b: V(...k[1]).applyMatrix4(M), r: k[2] })), toHand = p => V(...p).applyMatrix4(M), nHand = n => V(...n).transformDirection(M);
    for (const f of FING) { const o = h.fingers?.[f] || h.fingers?.all || {}; if (o.to) put(f, S.reach(f, toHand(o.to), o.n && nHand(o.n), caps, o)); else if (o.set) put(f, [S.b[f + '_0'].q, S.flex(f + '_1', o.set[0], o.abd || 0), S.flex(f + '_2', o.set[1]), S.flex(f + '_3', o.set[2])]); else put(f, S.wrap(f, caps, o)); }
    const t = h.thumb || {}; if (t.to) put('thumb', S.reach('thumb', toHand(t.to), t.n && nHand(t.n), caps, t)); else put('thumb', [S.b.thumb_0.q, S.flex('thumb_1', 10), S.flex('thumb_2', 15)]);
    return { q, M: M.clone().invert(), last: S.last }; // hand in tool space
  }
  // claws: the fingers open until the outer nails stand 2 x size apart, and the marks start where the nails really are
  open(size) {
    const o = this.cur, h = o.h, S = this.solver, tip = a => { const fs = {}; FING.forEach((f, i) => { fs[f] = { ...h.fingers[f], abd: a * [1, .36, -.32, -1][i] }; }); const g = this.grip({ ...h, fingers: fs }), t = FING.map(f => { const M = S.fk(f, [0, 1, 2, 3].map(i => g.q[f + '_' + i])), b = S.b[f + '_3']; return V(0, b.L, 0).applyMatrix4(M[3]); }); return { g, w: t[0].distanceTo(t[3]) * 500 }; };
    o.open = size; let lo = -14, hi = 20, r; const s = tip(5).w > tip(0).w ? 1 : -1; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; r = tip(m * s); if (r.w < size) lo = m; else hi = m; } o.spread = r.w; o.grips = r.g; for (const n in r.g.q) this.want[n] = r.g.q[n];
  }
  nails() { this.group.updateMatrixWorld(true); const T = this.hold.position, N = this.A.nails ||= [[0, 0], [0, 0], [0, 0], [0, 0]]; FING.forEach((f, i) => { const v = V(0, this.solver.b[f + '_3'].L, 0).applyMatrix4(this.bones[f + '_3'].matrixWorld); N[i] = [(v.x - T.x) * 1000, (v.y - T.y) * 1000, v.z * 1000]; }); }
  stick(p, t, fn) { const o = HOLD.banger, m = o.stuck(this.A); toWorld(m.position, p[0], p[1], (this.A.hstate.z || 0) + 9); this.scene.add(m); this.stuck.push({ m, t, fn, p }); }
  update(dt, H, now, view) {
    for (let i = this.stuck.length - 1; i >= 0; i--) { const k = this.stuck[i]; k.t -= dt; k.m.userData.burn?.(k.t, now, this.A); if (k.t <= 0) { this.scene.remove(k.m); this.stuck.splice(i, 1); k.fn(); } }
    if (!this.loaded || !this.cur) return; if (this.cur.id === 'claws' && this.cur.open !== this.A.size()) this.open(this.A.size()); const s = this.s, h = this.cur.h, tool = this.tool, down = H.down, k = s.first ? 1 : 0;
    // contact: the tip rests on the paint while working, hangs just off it otherwise
    const off = (typeof tool.off === 'function' ? tool.off(this.A.size()) : tool.off || 0) / 1000 * .75, lift = down ? 0 : (h.lift ?? .02), zt = (H.z || 0) / 1000 + off + lift; s.z = k ? zt : damp(s.z, zt, down ? 40 : 14, dt);
    s.kick = damp(s.kick, H.kick, 60, dt); s.swap = damp(s.swap || 0, 0, 9, dt);
    // blades turn into the stroke as far as a wrist allows
    const face = (h.face || 0) * Math.PI / 180; let phi = 0; if (h.turn) { const per = h.flip ? Math.PI : 2 * Math.PI; let w = -Math.atan2(H.dir[0], H.dir[1]) - face - (h.turn90 ? Math.PI / 2 : 0); w -= Math.round(w / per) * per; phi = clamp(w, -h.turn, h.turn); }
    s.phi = k ? phi : damp(s.phi, phi, 7, dt); const vx = H.dir[0] * H.spd, vy = H.dir[1] * H.spd; s.roll = damp(s.roll, -vx * (h.sway ?? .16), 8, dt); s.pitch = damp(s.pitch, vy * (h.sway ?? .16), 8, dt);
    const idle = down ? .25 : 1, bz = down && tool.buzz ? tool.buzz * .0009 : 0, jig = down && tool.shake ? H.spd * tool.shake * .0014 : 0;
    // swing: back, over, hit, rebound
    let sw = 0; if (H.swing > 0) { const x = 1 - H.swing; sw = x < .3 ? -Math.sin(x / .3 * 1.5708) : x < .55 ? -Math.cos((x - .3) / .25 * 1.5708) : Math.sin((x - .55) / .45 * Math.PI) * -.16; }
    const T = this.hold; toWorld(T.position, H.pos[0], H.pos[1], 0); T.position.z = s.z + s.kick * .012 + s.swap * .10; T.position.y += Math.sin(now * 1.3) * .0022 * idle - s.swap * .16; T.position.x += Math.sin(now * .9 + 1) * .0018 * idle + rnd(-bz - jig, bz + jig); T.position.y += rnd(-bz - jig, bz + jig);
    s.away = damp(s.away || 0, !down && view.d > 11.5 ? 1 : 0, 5, dt); if (s.away > .001) T.position.add(V(.35, -1.3, .9).multiplyScalar(s.away)); this.group.visible = s.away < .97;
    let P, X; const ti = (h.tilt ?? 40) * Math.PI / 180;
    if (h.out) { P = V(...h.out).normalize(); X = V(1, 0, 0).applyAxisAngle(V(0, 0, 1), (h.roll || 0) * Math.PI / 180); X.addScaledVector(P, -X.dot(P)).normalize(); } else { P = V(Math.sin(face) * Math.sin(ti), -Math.cos(face) * Math.sin(ti), Math.cos(ti)); X = V(Math.cos(face), Math.sin(face), 0); }
    const Y = V().crossVectors(P, X), Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, P));
    s.rollNow = Math.atan2(X.y, X.x);
    const Rz = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), s.phi), lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(-s.pitch + Math.sin(now * 1.1) * .008 * idle, -s.roll + Math.sin(now * .7) * .008 * idle, 0)), Q1 = lean.multiply(Rz).multiply(Q);
    T.quaternion.copy(Q1); if (sw) { const pv = V(0, -.46, .10).applyQuaternion(Q1), sq = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0).applyQuaternion(Q1), -sw * .62); T.position.add(pv).sub(pv.applyQuaternion(sq)); T.quaternion.premultiply(sq); } T.updateMatrixWorld(true); this.cur.live?.(H, now, dt, this.A, tool);
    // hand from tool, forearm from elbow
    const HW = T.matrixWorld.clone().multiply(this.cur.grips.M), W = V(), HQ = new THREE.Quaternion(), sc = V(); HW.decompose(W, HQ, sc);
    const on = this.A.on?.(), over = on && on.flat === undefined ? on.box.max.z + .4 : -9; // the arm reaches over a thing, not through it
    const hh = Math.tan(this.A.cam.fov * Math.PI / 360) * view.d, St = V(view.x + (W.x - view.x) * .55 + .20 + .1 * view.d, Math.min(view.y - hh - .1, W.y - .42), Math.max((view.z || 0) + Math.min(view.d * .42, .9), over));  if (k) s.S.copy(St); s.S.lerp(St, 1 - Math.exp(-dt * 5));
    const back = V(0, -1, 0).applyQuaternion(HQ), want = V().subVectors(s.S, W).normalize(); const ang = back.angleTo(want), lim = h.wrist ?? .75, dirA = ang <= 1e-3 ? want : back.clone().applyAxisAngle(V().crossVectors(back, want).normalize(), Math.min(ang * .82, lim));
    const FQ = new THREE.Quaternion().setFromUnitVectors(back, dirA).multiply(HQ), f = this.bones.forearm, hb = this.bones.hand;
    // put the wrist joint exactly where the hand wants it
    f.quaternion.identity(); f.position.set(0, 0, 0); const wq = hb.position.clone(); let r = f.parent; while (r && r !== this.arm) { r.position.set(0, 0, 0); r.quaternion.identity(); r = r.parent; }
    this.arm.quaternion.copy(FQ); this.arm.position.copy(W).sub(wq.applyQuaternion(FQ)); hb.quaternion.copy(FQ).invert().multiply(HQ);
    const e = s.first ? 1 : 1 - Math.exp(-dt * 14); for (const n in this.want) this.bones[n].quaternion.slerp(this.want[n], e);
    if (this.cur.id === 'claws') this.nails();
    if (h.trigger) { s.trg = damp(s.trg || 0, down ? 1 : 0, 22, dt); this.bones.index_2.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), s.trg * h.trigger * e)); }
    this.sleeve.update(W, dirA, s.S, HQ); s.first = false;
  }
}
