// The places the wall can stand in: what the wall is made of, the light, the ground, and the things around it.
// Every thing in a place is a Body, so every tool works on it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { brickMaterial } from './wall.js';
import { Body } from './body.js';
import { buildGallery } from './gallery.js';
import { MM_W, MM_H, WALL_Y, setBase } from './space.js';

// what each model is made of
const MADE = { trashbag: 'plastic', cardboard: 'card', cone: 'plastic', door: 'wood', pallet: 'wood', chair: 'wood', sofa: 'cloth', armchair: 'cloth', mattress: 'cloth', tyres: 'plastic', jersey: 'concrete', tv: 'plastic', crate: 'wood', door_old: 'wood', track: 'stone' };
// low: height of the wall's bottom edge. base: texture, its size in mm, its kind (0 brick, 1 concrete or plaster, 2 steel), what it breaks into.
// stands: where sculptures may float (centre, metres). walk: how far the camera may go. all: you can look round freely
// things: [model, height in metres (0: as it is), x, z, turn, lift, roll, lean]; x is counted from the wall's edges when it is given as 'L-1.2' or 'R+.4'
export const PLACES = {
  street: { name: 'street', low: .3, base: ['brick', 1720, 0, 'stone'], air: [.16, 16000], hdr: 'street', rot: 2.4, bg: .8, env: .85, bounce: [.20, .165, .15], sun: [-48, 30, 0xffeed6, 4.4],
    things: [['van', 0, 'R+3.35', 1.36, 0], ['dumpster', 1.62, 'L-1.3', .92, .06], ['trashbag', .56, 'L-.22', .42, .7], ['trashbag', .46, 'L+.05', .74, 2.4], ['shutter_graffiti', 3.05, 'L-4', .19, 0], ['cardboard', .66, 'R+.42', .52, -.25], ['painttin_open', .19, 'L+.55', .30, .4], ['painttin', .156, 'L+.74', .44, 2.6], ['painttin', .156, 'L+1.25', .55, .6, .066, 1.571], ['can', .122, -.12, .36, 1.1], ['can_beer', .122, 'R-.2', 1.05, .2], ['can_crushed', .059, 'L+.4', 1.02, .9], ['can_crushed_b', .066, .1, 1.35, 2.2], ['cone', .50, 'R+.35', 1.75, .3], ['drainpipe', 2.61, 'R+.2', .06, 0], ['drainpipe', 2.61, 'R+.2', .06, 0, 2.6], ['door', 2.05, 'R+6.6', .03, 0], ['shutter', 2.6, 'R+10.6', .02, 0], ['shutter_graffiti', 3.05, 'R+14.2', .19, 0], ['dumpster', 1.62, 'L-7.6', .92, .1]],
    spots: [['van', 'R+3.35', 1.2, 2.35, 2.9], ['bin', 'L-1.3', .95, 1.6, 2.6]], stands: [['L-3.9', 1.40, 1.8]], all: true, walk: { x: ['L-6.5', 'R+6.5'], z: [.4, 9] }, build: street },
  underpass: { name: 'underpass', low: .3, base: ['concrete2k', 2400, 1, 'concrete'], air: [.09, 900], hdr: 'underpass', rot: 0, bg: .5, env: .36, bounce: [.02, .02, .022], sun: [-34, 38, 0xffecd6, 0], lamp: 46, lampFar: 3.3,
    things: [['car', 0, 'R+2.75', 2.05, 0], ['trolley', 0, 'L-.75', .85, .35], ['barrel_c', 0, 'L-1.75', .62, .5], ['barrel', 0, 'L-2.5', .55, 2.1], ['pallet', 0, 'R+.75', .15, 0, .395, 0, 1.32], ['tyres', 0, 'R+.45', .72, .4], ['jersey', 0, 'L-3.6', 1.7, .25], ['can_crushed', .059, 'L+.5', .7, .9], ['can_beer', .122, 'R-.5', .5, .2], ['spraycan', .19, 'L+1.1', .28, .6], ['cardboard', .66, 'L-5', .8, .5], ['barrel_b', 0, 'L-4.9', 2.2, .4], ['trashbag', .5, 'R+.35', .35, 1.1]],
    spots: [['car', 'R+2.75', .8, 2.6, 2.7], ['drums', 'L-1.6', .6, .9, 2.2]], stands: [['L-1.5', 1.42, 2.05]], all: true, walk: { x: ['L-5.2', 'R+5.2'], z: [.4, 9] }, build: underpass },
  yard: { name: 'train yard', low: 1.12, base: ['steel', 2300, 2, 'metal'], tint: [.60, .64, .68], air: [.11, 5000], hdr: 'yard', rot: 0, bg: 1, env: .9, bounce: [.12, .12, .13], sun: [-62, 24, 0xffdcb4, 3.5],
    things: [['track', 0, -5.445, -1.45, 0, -.36], ['track', 0, -1.815, -1.45, 0, -.36], ['track', 0, 1.815, -1.45, 0, -.36], ['track', 0, 5.445, -1.45, 0, -.36], ['bogie', 0, 'L-1.5', -1.45, 0, .06], ['bogie', 0, 'R+1.5', -1.45, 0, .06], ['track', 0, -5.445, 3.3, 0, -.3], ['track', 0, -1.815, 3.3, 0, -.3], ['track', 0, 1.815, 3.3, 0, -.3], ['track', 0, 5.445, 3.3, 0, -.3],
      ['ebox', 0, 'L-1.7', 1.05, .12], ['signalbox', 0, 'R+.95', .85, -.2], ['barrel', 0, 'R+2.1', .8, 2.1], ['barrel_b', 0, 'R+3.2', 1.1, .4], ['pallet', 0, 'L-3.6', .95, .2], ['tyres', 0, 'L-3.6', .9, .4, .13], ['jersey', 0, 'L-5.3', 1.0, .1], ['container', 0, 'R+7.6', 1.75, -.03], ['can_crushed_b', .066, .5, .95, .9], ['spraycan', .19, 'L+.4', .8, .6]],
    spots: [['cabinet', 'L-1.7', .8, 1.6, 2.6], ['drums', 'R+1.7', .7, 1.3, 2.7], ['container', 'R+6.9', 1.35, 3, 3.2]], stands: [['R+3', 1.48, 2.1]], all: true, walk: { x: ['L-6.5', 'R+6.5'], z: [.4, 9.5] }, build: yard },
  room: { name: 'empty flat', low: .3, base: ['plaster', 2000, 1, 'plaster'], air: [.05, 500], hdr: 'room', rot: 0, bg: .6, env: .55, bounce: [.16, .15, .13], sun: [-82, 17, 0xffedcf, 7.5],
    things: [['armchair', 0, 'R+1.75', 1.05, -.45], ['fridge', 0, 'R+.52', .36, .04], ['chair', 0, 'L-.55', .55, .25], ['tv', 0, 'L-.55', .56, .25, .455], ['radiator', 0, 'L-1.55', .25, 0], ['door_old', 0, 'R+2.1', .06, 0], ['crate', 0, 'L-2.5', .5, .3], ['crate', 0, 'L-2.46', .48, -.2, .27], ['painttin_open', .19, 'L+.35', .42, .4], ['painttin', .156, 'L+.6', .34, 2.6], ['spraycan', .19, 'L+.95', .3, .6], ['can_beer', .122, 'R-.3', .6, .2], ['can', .122, 'R-.55', .38, 1.1], ['trashbag', .5, 'R+.1', .4, .7], ['cardboard', .55, 'L-2.2', 1.2, .5]],
    spots: [['tv', 'L-.9', .75, .7, 1.9], ['armchair', 'R+1.35', .75, 1.3, 2.3]], stands: [['L-1.45', 1.42, 2.0]], all: true, walk: { x: ['L-2.5', 'R+2.5'], z: [.4, 9] }, build: room },
  gallery: { name: 'gallery', low: .3, base: ['limewash', 2500, 1, 'plaster'], tint: [1.17, 1.17, 1.18], air: [.03, 700], hdr: 'gallery', rot: 0, bg: 1, env: 1, bounce: [.70, .69, .66], sun: [-38, 33, 0xfff4e6, 2.45], all: true, walk: { x: [-5.3, 5.3], z: [.35, 9.15] },
    stands: [['L-1.3', 1.40, 1.95], ['R+1.5', 1.30, 2.35], [1.3, 1.38, 4.9], [-2.35, 1.35, 5.3], [3.75, 1.35, 7.0]],
    things: [], spots: [['room', -.5, 1.55, 1.75, 7.4, .3], ['bench', -3.45, .7, 7.75, 1.4]], build: buildGallery },
};

export function makePlaces(scene, A) {
  const U = A.wall.userData.u, R = A.renderer, tl = new THREE.TextureLoader(), L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), hits = [], at = new THREE.Vector3();
  const S = { bodies: [], spots: [], id: null, range: [-3, 3], uY: { value: 1.5 } }; let g = null, job = 0, thick = .055;
  const X = v => typeof v === 'number' ? v : (v[0] === 'R' ? 1 : -1) * MM_W / 2000 + parseFloat(v.slice(1));
  const tex = (f, srgb, wait) => { const t = tl.load('assets/tex/' + f, () => 0, undefined, () => 0); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const mats = {}; const mat = (n, o = {}, orm) => mats[n + JSON.stringify(o)] ||= new THREE.MeshStandardMaterial({ map: tex(n + '_albedo.webp', 1), normalMap: tex(n + '_normal.webp'), roughness: .93, ...(orm ? { roughnessMap: tex(n + '_orm.webp'), roughness: 1 } : {}), ...o });
  const add = m => { m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  // boxes and floors whose texture keeps its real size: s metres per tile
  const slab = (w, h, d, m, s, x, y, z) => { const q = new THREE.BoxGeometry(w, h, d), P = q.attributes.position, N = q.attributes.normal, uv = q.attributes.uv; for (let i = 0; i < P.count; i++) { const a = Math.abs(N.getX(i)) > .5 ? [P.getZ(i) + z, P.getY(i) + y] : Math.abs(N.getY(i)) > .5 ? [P.getX(i) + x, P.getZ(i) + z] : [P.getX(i) + x, P.getY(i) + y]; uv.setXY(i, a[0] / s, a[1] / s); } const o = new THREE.Mesh(q, m); o.position.set(x, y, z); return add(o); };
  const solid = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: .9, ...o });
  const body = (root, o) => { const b = new Body(A, root, { density: A.qName === 'light' ? 500 : 900, max: A.qName === 'light' ? 2048 : 4096, ...o }); S.bodies.push(b); return b; };
  const group = (o, ...a) => { const k = new THREE.Group(); k.add(o); g.add(k); return k; };
  const kit = { A, S, U, X, tex, mat, add, slab, solid, body, group, scene, get g() { return g; }, backdrop };
  // the rest of the wall: the same stuff, level with the bare wall behind the paint
  function backdrop(w, h, y0 = 0, mat) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat || brickMaterial(U, S.uY)); m.position.set(0, y0 + h / 2, -thick - .0015); add(m); S.back = m; const bw = Math.min(w, MM_W / 1000 + 6), bh = Math.min(h, Math.max(3.2, WALL_Y + MM_H / 2000 + .8 - y0)); const k = group(m), b = new Body(A, k, { name: 'wall', stuff: S.P.base[3], max: A.qName === 'light' ? 2048 : 4096, density: 420, flat: m.position.z, box: new THREE.Box3(new THREE.Vector3(-bw / 2, y0, -.1), new THREE.Vector3(bw / 2, y0 + bh, 0)) }); m.body = b; return m; }
  S.depth = t => { thick = t; if (S.back) { S.back.position.z = -t - .0015; S.back.body.flat = -t - .0015; } };

  // go to a place: the light and the building first, then (load) the things in it
  S.enter = async id => {
    const P = PLACES[id]; job++; S.id = id; if (A.sound) { A.sound.near = P.air; if (A.sound.ctx) A.sound.ambience(); } S.P = P; if (g) empty(); setBase(P.low); S.uY.value = WALL_Y; A.wall.position.y = WALL_Y; g = new THREE.Group(); scene.add(g); S.bodies = []; S.back = null; S.top = S.deep = 0; S.seen = S.balls = null; S.own = []; S.far = Math.max(7.5, MM_W / 1000 * 1.72); S.lit = null;
    const [n, mm, kind] = P.base; for (const t of [U.uBrick.value, U.uBrickN.value]) t?.dispose(); U.uBrick.value = tex(n + '_albedo.webp'); U.uBrickN.value = tex(n + '_normal.webp'); U.uBrickMM.value = mm; U.uBase.value = kind; U.uTint.value.set(...(P.tint || [1, 1, 1]));
    A.sun.color.set(P.sun[2]); A.sun.intensity = P.sun[3]; A.sun.visible = P.sun[3] > 0; A.lamp.visible = !!P.lamp; A.lamp.color.set(P.sun[2]); A.lamp.intensity = P.lamp || 0; A.lampFar = P.lampFar;
    const up = P.build(kit); S.range = [-MM_W / 2000 - 3, MM_W / 2000 + (S.reach || 5.5)]; S.spots = P.spots.map(([name, x, y, z, d, yaw]) => ({ name, x: X(x), y, z, d, yaw }));
    const s = A.store.get('sun-' + id, P.sun); A.setSun(s[0], s[1]);
    // where sculptures may float, how far you may walk, and whether you can look round freely
    S.stands = (P.stands || []).map(([x, y, z]) => new THREE.Vector3(X(x), y, z)); S.walk = P.walk ? { x: P.walk.x.map(X), z: [P.walk.z[0], Math.min(P.walk.z[1], (S.deep || 99) - .1)] } : null; S.all = !!P.all;
    await Promise.all([up, A.setSky(P)]); S.seen?.(A.sky);
  };
  const empty = () => { for (const b of [...S.bodies, S.back?.body]) b?.dispose(); scene.remove(g); const T = new Set(); g.traverse(m => { if (!m.isMesh) return; m.geometry.dispose(); for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (m.material[k]) T.add(m.material[k]); m.material.dispose(); }); T.forEach(t => t.dispose()); for (const t of S.own) t.dispose(); for (const k in mats) delete mats[k]; g = null; };
  S.load = async () => {
    const me = job, P = S.P, seen = {}, box = new THREE.Box3();
    for (const [n, h, x, z, ry = 0, up = 0, rz = 0, rx = 0] of P.things) {
      try { seen[n] ||= (async () => { const q = (await L.loadAsync('assets/models/' + n + '.glb')).scene; if (h) { box.setFromObject(q); q.userData.h = box.max.y - box.min.y; } return q; })(); const src = await seen[n]; if (me !== job) return; const q = src.clone(); if (h) q.scale.multiplyScalar(h / src.userData.h); const o = new THREE.Group(); o.add(q); o.position.set(X(x), up, z); o.rotation.set(rx, ry + (n === 'van' ? Math.PI / 2 : 0), rz, 'YXZ'); g.add(o);
        const big = n === 'van' || n === 'car'; const b = body(o, { name: n, stuff: MADE[n] || 'metal', car: big, old: big ? 1 : .35 }); if (big) A.qName !== 'light' && b.measure(); R.resetState(); } catch (e) { if (me !== job) return; console.warn('model', n, e.message); }
      await new Promise(r => setTimeout(r, 25)); if (me !== job) return;
    }
    A.ui?.places?.();
  };
  // the nearest thing along a view ray
  S.hit = ray => { let best = null; for (const b of S.bodies) { if (!ray.ray.intersectSphere(b.sph, at)) continue; hits.length = 0; for (const m of b.meshes) ray.intersectObject(m, false, hits); for (const h of hits) if (!best || h.distance < best.distance) best = { ...h, body: b }; } return best; };
  S.update = dt => { for (const b of S.bodies) b.update(dt); };
  return S;
}

// ── the buildings ──
const floor = (k, m, s, w, d, x, y, z) => { const o = k.slab(w, .02, d, m, s, x, y - .01, z); o.castShadow = false; return o; };

// the other side, for when you turn round: a wall of the same stuff that looks back at you
const across = (k, w, h, z, y0 = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), brickMaterial(k.U, k.S.uY, -1)); m.position.set(0, y0 + h / 2, z); m.rotation.y = Math.PI; k.add(m); m.castShadow = false; return m; };

function street(k) {
  k.backdrop(70, 7.5); floor(k, k.mat('pavement'), 1.5, 70, 2.6, 0, 0, 1.24);
  // across the road: kerb, pavement and a yard wall in its own shade, with the trees and the sky behind it
  k.slab(70, .16, .15, k.solid(0x8d8b86, { roughness: .95 }), 1, 0, -.081, 11.75).castShadow = false; floor(k, k.mat('pavement'), 1.5, 70, 2, 0, 0, 12.82); across(k, 70, 2.5, 13.8); k.slab(70, .09, .46, k.solid(0x8a8780, { roughness: .95 }), 1, 0, 2.54, 13.95).castShadow = false; k.slab(70, 2.5, .28, k.solid(0x5b4a40), 1, 0, 1.25, 13.95).castShadow = false;
  { const o = new THREE.Mesh(new THREE.PlaneGeometry(70, 2.05), new THREE.MeshBasicMaterial({ color: 0x0b0d12, transparent: true, opacity: .52, depthWrite: false })); o.rotation.x = -Math.PI / 2; o.position.set(0, .004, 12.78); k.g.add(o); }
  k.slab(70, .16, .15, k.solid(0x8d8b86, { roughness: .95 }), 1, 0, -.081, 2.61); floor(k, k.mat('asphalt_cracked'), 2.4, 70, 9, 0, -.13, 7.18);
}

function underpass(k) {
  const H = Math.max(4.5, WALL_Y + MM_H / 2000 + .7), c = k.mat('concrete2k', { color: 0xb9b6ae }); k.S.top = H; k.S.far = Math.max(7, MM_W / 1000 * 1.72);
  k.backdrop(44, H); floor(k, k.mat('groundwet', {}, 1), 2.4, 44, 12, 0, 0, 5.94); k.slab(44, .35, 9.4, c, 2.4, 0, H + .17, 4.6); for (let i = -4; i <= 4; i++) k.slab(.45, .55, 9.4, c, 2.4, i * 4.6 + 2.3, H - .27, 4.6);
  // behind you: the roof goes on to the wall on the far side, with a row of pillars and two tubes in front of it
  k.slab(44, .35, 2.7, c, 2.4, 0, H + .17, 10.65).castShadow = false; for (let i = -4; i <= 4; i++) k.slab(.45, .55, 2.7, c, 2.4, i * 4.6 + 2.3, H - .27, 10.65).castShadow = false; across(k, 44, H, 11.9); for (let i = -2; i <= 2; i++) k.slab(.6, H, .5, c, 2.4, i * 4.6 + 2.3, H / 2, 11.7).castShadow = false;
  const tb = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.8, 1.9) }); for (const x of [-2.3, 6.9]) { const t = new THREE.Mesh(new THREE.BoxGeometry(1.5, .06, .1), tb); t.position.set(x - 2.3, H - .5, 11.82); k.g.add(t); }
  for (const s of [-1, 1]) for (const e of [0, 1]) { const x = s * (MM_W / 2000 + 5.7 + e * 6.5), o = k.slab(.7, H, .7, c, 2.4, x, H / 2, .3); if (!e) k.body(k.group(o), { name: 'pillar', stuff: 'concrete', density: 500 }); }
  // the lamp you work by, on a stand of its own bracket, and tubes further along
  const lamp = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 7.6, 5.6) }), box = new THREE.Mesh(new THREE.BoxGeometry(.34, .24, .09), k.solid(0x1d1e20, { metalness: .4, roughness: .5 })), face = new THREE.Mesh(new THREE.PlaneGeometry(.30, .20), glow), rod = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 1, 10), k.solid(0x2a2b2d)); face.position.z = .046; lamp.add(box, face); k.g.add(lamp, rod);
  k.S.lit = () => { const L = k.A.lamp; lamp.position.copy(L.position); lamp.lookAt(L.target.position); lamp.translateZ(-.12); rod.scale.y = Math.max(.05, H - lamp.position.y); rod.position.set(lamp.position.x, (H + lamp.position.y) / 2, lamp.position.z); };
  for (const s of [-1, 1]) { const x = s * (MM_W / 2000 + 2.7); const t = new THREE.Mesh(new THREE.BoxGeometry(1.5, .06, .14), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.8, 4) })); t.position.set(x, H - .06, 4.7); const p = new THREE.PointLight(0xcfe4ff, 46, 14, 1.8); p.position.set(x, H - .9, 4.9); k.g.add(t, p); }
}

function yard(k) {
  const top = Math.max(3.95, WALL_Y + MM_H / 2000 + .22), len = Math.max(19, MM_W / 1000 + 8), y0 = .98, st = k.mat('steel', { metalness: .25, color: 0x9aa0a4 }); k.S.far = Math.max(8.5, MM_W / 1000 * 1.72); k.S.reach = 9;
  floor(k, k.mat('ballast'), 1.6, 90, 40, 0, 0, 10); k.backdrop(len, top - y0, y0);
  // the carriage behind the paint: roof, frame, ends, ribs and rivets
  k.slab(len, .16, 2.9, st, 1.5, 0, top + .06, -1.5); k.slab(len, .2, 2.7, k.solid(0x26241f), 1, 0, y0 - .1, -1.44); for (const s of [-1, 1]) k.slab(.1, top - y0, 2.8, st, 1.5, s * (len / 2 + .05), (top + y0) / 2, -1.5);
  const rib = k.solid(0x4a4d4f, { metalness: .5, roughness: .6 }), n = Math.floor((len / 2 - MM_W / 2000 - .25) / 1.25); for (const s of [-1, 1]) for (let i = 0; i < n; i++) k.slab(.07, top - y0 - .02, .05, rib, 1, s * (MM_W / 2000 + .32 + i * 1.25), (top + y0) / 2, -.036);
  k.slab(len, .09, .07, rib, 1, 0, y0 + .03, -.03); k.slab(len, .07, .07, rib, 1, 0, top - .04, -.03);
}

function room(k) {
  const H = Math.max(3.3, WALL_Y + MM_H / 2000 + .35), hx = MM_W / 2000 + 2.9, D = Math.max(7.2, MM_W / 1000 * 1.85), p = k.mat('plaster', { color: 0xd8d2c4 }); k.S.top = H; k.S.deep = D - .25; k.S.far = D - .6; k.S.reach = 2.2;
  k.backdrop(hx * 2, H); floor(k, k.mat('floorwood', {}, 1), 2, hx * 2, D, 0, 0, D / 2); k.slab(hx * 2, .1, D, p, 2, 0, H + .05, D / 2); k.slab(.2, H, D, p, 2, hx + .1, H / 2, D / 2); k.slab(hx * 2, H, .2, p, 2, 0, H / 2, D + .1);
  // the window side: light falls along the wall from here
  const x = -hx - .1, y0 = .85, y1 = Math.min(H - .25, 3), W = [[.45, 1.75], [2.15, 3.45], [4.6, 5.9]]; let z = 0; for (const [a, b] of [...W, [D, D]]) { if (a > z) k.slab(.2, H, a - z, p, 2, x, H / 2, (a + z) / 2); if (b > a) { k.slab(.2, y0, b - a, p, 2, x, y0 / 2, (a + b) / 2); k.slab(.2, H - y1, b - a, p, 2, x, (H + y1) / 2, (a + b) / 2); const f = k.solid(0xb9b2a2, { roughness: .7 }); for (const q of [a + .03, (a + b) / 2, b - .03]) k.slab(.06, y1 - y0, .055, f, 1, x, (y0 + y1) / 2, q); for (const q of [y0 + .03, y0 + (y1 - y0) * .62, y1 - .03]) k.slab(.06, .055, b - a, f, 1, x, q, (a + b) / 2); k.slab(.34, .04, b - a + .1, f, 1, x + .1, y0 - .01, (a + b) / 2); } z = b; }
  k.slab(hx * 2 - .02, .14, .02, k.solid(0x8f8878, { roughness: .6 }), 1, 0, .07, -.03);
  const s = new THREE.HemisphereLight(0xfff3de, 0x6b5a48, .35); k.g.add(s);
}
