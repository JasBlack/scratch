import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { Sim, MODE } from './sim.js';
import { Layers, buildField, layerTable } from './layers.js';
import { makeWall } from './wall.js';
import { TOOLS, byId } from './tools.js';
import { Debris } from './debris.js';
import { Peel } from './peel.js';
import { Sound } from './audio.js';
import { Hand } from './hand.js';
import { setupShapes } from './stands.js';
import { makePlaces, PLACES } from './places.js';
import { setupUI } from './ui.js';
import { holdBodies, backBodies } from './body.js';
import { MM_W, MM_H, WALL_Y, WALLS, GROUND, setWall, setBase, toWorld, toMM, rnd, seed, clamp, damp } from './space.js';

const Q = new URLSearchParams(location.search), $ = s => document.querySelector(s);
const canvas = $('#view'), store = { get(k, d) { try { return JSON.parse(localStorage.getItem('scratch-v1-' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('scratch-v1-' + k, JSON.stringify(v)); } catch (e) { /* private window */ } } };

// ── quality: how fine the wall is, picked from the graphics card, changeable in the panel ──
const LEVELS = { light: { sim: { small: 2048, full: 2560, mural: 2560 }, photo: 1024, parallax: 8, shadow: 9, dpr: 1.25, shadowMap: 1024 }, high: { sim: { small: 3072, full: 4096, mural: 4096 }, photo: 2048, parallax: 12, shadow: 14, dpr: 1.75, shadowMap: 2048 }, ultra: { sim: { small: 4096, full: 6144, mural: 6144 }, photo: 2048, parallax: 18, shadow: 20, dpr: 2, shadowMap: 4096 } };
const phone = matchMedia('(pointer:coarse)').matches && Math.min(innerWidth, innerHeight) < 820;
const weak = () => { // software drawing, phones' chips and older built-in graphics start on the light wall
  if (phone || (navigator.deviceMemory || 8) < 4) return true; try { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return /swiftshader|llvmpipe|softpipe|basic render|mali|adreno|powervr|intel(?!.*\barc\b)/i.test(n); } catch (e) { return false; } };
const qName = Q.get('q') || store.get('quality', null) || (weak() ? 'light' : 'high'), quality = { ...(LEVELS[qName] || LEVELS.high) };
const wallName = WALLS[Q.get('wall')] ? Q.get('wall') : WALLS[store.get('wall')] ? store.get('wall') : 'full'; setWall(wallName); quality.sim = quality.sim[wallName]; if (Q.get('photo')) quality.photo = +Q.get('photo'); if (Q.get('sim')) quality.sim = +Q.get('sim');

const boot = msg => { const e = $('#bootText'); if (e) e.textContent = msg; };
const fail = msg => { document.body.classList.add('failed'); boot(msg); };

async function start() {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false }); } catch (e) { return fail(store.get('fellBack', 0) ? 'The graphics card ran out of memory and the browser paused 3D here. Close this tab and open the page again, it will start on the light wall.' : 'The wall needs WebGL2. Try a current Chrome, Edge, Firefox or Safari with hardware acceleration on.'); }
  const gl = renderer.getContext();
  // a card that runs out of memory gets the next lighter wall instead of a blank page
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); const next = { ultra: 'high', high: 'light' }[qName]; if (!next) return fail('The graphics card stopped. Reload the page to start again.'); document.body.classList.remove('ready'); boot('lighter wall for this graphics card'); store.set('quality', next); store.set('fellBack', 1); if (store.get('quality', null) !== next) return fail('The graphics card ran out of memory. Close other tabs and reload.'); const u = new URL(location.href), had = u.searchParams.has('q'); u.searchParams.delete('q'); setTimeout(() => had ? location.replace(u) : location.reload(), 700); });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.12; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;

  quality.sim = Math.min(quality.sim, gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const placeName = PLACES[Q.get('place')] ? Q.get('place') : PLACES[store.get('place')] ? store.get('place') : 'street'; setBase(PLACES[placeName].low);
  const sim = new Sim(gl, { w: quality.sim, h: quality.sim * .625, widthMM: MM_W, heightMM: MM_H });
  const maxLayers = Math.min(140, gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS));
  const photos = await (await fetch('assets/photos/photos.json')).json();
  const layers = new Layers(gl, { w: quality.photo, h: quality.photo * .625, slots: Math.min(maxLayers, photos.length + 28) });
  const DEF = Math.min(photos.length, layers.slots - 1);
  boot('mixing paint');
  await layers.sheet('assets/photos/thumbs.webp', DEF);

  // ── the stack ──
  const A = window.SCRATCH = { THREE, sim, MODE, renderer, layers, TOOLS, photos, store, quality, qName, wallName, phone, DEF };
  A.mine = []; A.onlyMine = false; A.thick = store.get('thick', .55); A.count = 100;
  A.buildOrder = () => { // list from the top coat down
    const mine = A.mine.map(m => m.slot); let top = A.onlyMine && mine.length ? [] : Array.from({ length: DEF }, (_, i) => i);
    if (A.shuffled) top = A.shuffled.filter(i => top.includes(i));
    let l = [...mine, ...top].slice(0, 120); const src = A.onlyMine && mine.length ? mine : top; while (l.length < A.count && src.length) l = l.concat(src); if (l.length > 120 || A.onlyMine) l = l.slice(0, A.onlyMine ? A.count : 120);
    return l;
  };
  A.repaint = () => { // a fresh, whole wall
    A.rec?.note('paint', coats());
    const top = A.buildOrder(), order = [...top].reverse(); A.order = order; const f = buildField(layers, order, A.thick, 1, MM_W / 1920);
    sim.setField(f.data, f.w, f.h, order.length, A.thick); sim.reset(); const U = wall.userData.u; U.uTable.value?.dispose(); U.uTable.value = layerTable(layers, order); U.uN.value = sim.N; U.uT.value = sim.T; U.uRef.value = sim.N * sim.T; U.uDeep.value = 2;
    A.table = U.uTable.value.image.data; debris.clear(); peel.clear(); drips.length = 0; A.deepest = 0; A.touched = false; for (const s of A.solids) { s.clear(); s.coats(sim.N, sim.T); } A.street?.depth(sim.N * sim.T / 1000); strokes.length = 0; renderer.resetState(); A.ui?.stack();
  };

  const coats = () => ({ shuffled: A.shuffled, onlyMine: A.onlyMine, mine: A.mine, thick: A.thick });
  A.fresh = () => { A.rec?.note('mend'); for (const b of [...A.street.bodies, A.street.back?.body]) b?.clear(); A.repaint(); }; A.solids = [];

  // ── scene ──
  const scene = A.scene = new THREE.Scene(), cam = A.cam = new THREE.PerspectiveCamera(32, 1, .04, 80);
  const wall = A.wall = makeWall(sim, layers, quality); wall.position.set(0, WALL_Y, 0); scene.add(wall);
  const sun = A.sun = new THREE.DirectionalLight(0xffeed6, 4.4); sun.castShadow = true; sun.shadow.mapSize.set(quality.shadowMap, quality.shadowMap); sun.shadow.bias = -.0004; sun.shadow.normalBias = .004; sun.shadow.radius = 3.5; scene.add(sun, sun.target);
  const lamp = A.lamp = new THREE.SpotLight(0xfff1dd, 0, 16, 1.0, .55, 1.6); lamp.castShadow = true; lamp.visible = false; lamp.shadow.mapSize.set(quality.shadowMap, quality.shadowMap); lamp.shadow.bias = -.0006; lamp.shadow.normalBias = .006; lamp.shadow.radius = 4; lamp.shadow.camera.near = .2; scene.add(lamp, lamp.target);
  const flash = new THREE.PointLight(0xffc27a, 0, 3, 1.6); scene.add(flash);
  const pm = new THREE.PMREMGenerator(renderer);
  // the sky of a place. Light only arrives from the open side: behind everything there is a wall
  A.setSky = async P => {
    const old = [A.sky, A.skyEnv]; try { const h = await new HDRLoader().loadAsync(`assets/env/${P.hdr}.hdr`); h.mapping = THREE.EquirectangularReflectionMapping; A.sky = h; scene.background = h; scene.backgroundRotation.y = P.rot; scene.backgroundBlurriness = P.blur ?? .04; scene.backgroundIntensity = P.bg;
      const es = new THREE.Scene(); es.background = h; es.backgroundRotation.y = P.rot; const back = new THREE.Mesh(new THREE.PlaneGeometry(40, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(...P.bounce) })); back.position.set(0, 5, -.9); if (P.hdr !== 'gallery') es.add(back); A.skyEnv = pm.fromScene(es, .012, .1, 100); scene.environment = A.skyEnv.texture; old[0]?.dispose(); old[1]?.dispose(); } catch (e) { if (!A.sky) scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x8a8580, 2)); }
    scene.environmentIntensity = P.env; renderer.resetState();
  };
  A.setSun = (az, el) => { A.az = az; A.el = el; const a = az * Math.PI / 180, e = el * Math.PI / 180, d = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)); sun.userData.d = d; wall.userData.u.uSunDir.value.copy(d); const L = lamp.visible; if (L) { lamp.position.set(0, WALL_Y, 0).addScaledVector(d, A.lampFar || 3.4); lamp.position.y = Math.min(lamp.position.y, A.street?.top ? A.street.top - .12 : 9); lamp.target.position.set(0, WALL_Y - .1, 0); } wall.userData.u.uLamp.value.set(lamp.position.x, lamp.position.y, lamp.position.z, L ? 1 : 0); A.street?.lit?.(); };
  const strokes = []; // what undo goes back through: the wall's strokes and the other things', in order

  const debris = A.debris = new Debris(scene, layers), peel = A.peel = new Peel(scene, layers), sound = A.sound = new Sound(), hand = A.hand = new Hand(scene, A), drips = [];
  const S = A.street = makePlaces(scene, A); await S.enter(placeName);
  A.repaint();

  // ── camera ──
  const view = A.view = { k: 9, x: 0, y: WALL_Y, d: 2.25, yaw: 0, pitch: 0, tx: 0, ty: WALL_Y, td: 2.25, tyaw: 0, tpitch: 0, shake: 0, z: 0, tz: 0 };
  // far enough back to see the whole wall, or close enough to work; home switches between the two
  A.home = (now, near) => {
    const t = Math.tan(cam.fov * Math.PI / 360), asp = innerWidth / innerHeight, side = innerWidth > 850 ? 250 : 0, usable = (innerWidth - side) / innerWidth, all = Math.max(MM_H / 1845 / t, MM_W / 1840 / (t * asp * usable));
    const work = asp * usable > 1 ? 2.3 : 1.9; view.near = near ?? false; view.td = near ? Math.min(work, all) : Math.min(all, (A.street?.far || 7.5) - .1); view.tx = -side / innerWidth * t * asp * view.td * .92; view.ty = clamp(WALL_Y - .005, view.td * t - .35, 9); view.tz = view.tyaw = view.tpitch = 0; if (now) Object.assign(view, { x: view.tx, y: view.ty, z: 0, d: view.td, yaw: 0, pitch: 0 }); near_(0); roam.focus = null;
  };
  const near_ = y => { view.yaw = y + Math.atan2(Math.sin(view.yaw - y), Math.cos(view.yaw - y)); }; // the short way round
  const ptr = { x: 0, y: 0, nx: 0, ny: 0 };
  // walking: WASD or the arrow keys. Close to a sculpture the steps go round it, else straight on and sideways
  const roam = A.roam = { keys: new Set(), vx: 0, vz: 0, focus: null };
  const eye = () => { const c = Math.cos(view.tpitch) * view.td; return [view.tx + Math.sin(view.tyaw) * c, view.tz + Math.cos(view.tyaw) * c]; };
  const ahead = ([x, z]) => { const s = Math.sin(view.tyaw), c = Math.cos(view.tyaw), cp = Math.cos(view.tpitch); let d = 1.8; if (c > .5 && inWallX(x - s / c * z)) d = clamp(z / c / cp, .3, S.far || 7.5); view.td = d; view.tx = x - s * d * cp; view.tz = z - c * d * cp; }, inWallX = x => Math.abs(x) < MM_W / 2000 + 9;
  A.focus = (s, turn) => { roam.focus = s; const [x, z] = eye(), h = s.home; near_(0); let a = turn ?? Math.atan2(x - h.x, z - h.z); a = view.yaw + Math.atan2(Math.sin(a - view.yaw), Math.cos(a - view.yaw)); view.k = Math.min(view.k, 2.6); const side = innerWidth > 850 ? .1 : 0, tall = innerWidth / innerHeight < .8, td = tall ? 3.1 : innerWidth / innerHeight > 1.1 ? Math.max(1.7, s.r * .0046) : 2.3; roam.out = Math.max(2.95, td + .8); Object.assign(view, { tx: h.x - Math.cos(a) * side, ty: h.y - (tall ? .36 : 0) * td * Math.tan(cam.fov * Math.PI / 360), tz: h.z + Math.sin(a) * side, tyaw: a, tpitch: .08, td }); };
  // big things stand in the way: what you could not step over is walked round
  const solidThings = () => S.blocks?.n === S.bodies.length + S.id ? S.blocks : S.blocks = Object.assign(S.bodies.map(b => new THREE.Box3().setFromObject(b.root)).filter(b => b.max.y > .7 && b.min.y < 1.3 && b.max.z > .5 && b.max.x - b.min.x > .3), { n: S.bodies.length + S.id }), push = p => { for (const { min: a, max: b } of solidThings()) { const r = .3, l = p[0] - a.x + r, q = b.x + r - p[0], n = p[1] - a.z + r, m = b.z + r - p[1]; if (l > 0 && q > 0 && n > 0 && m > 0) { const w = Math.min(l, q, n > .6 || a.z > .6 ? n : 9, m); if (w === l) p[0] = a.x - r; else if (w === q) p[0] = b.x + r; else if (w === m) p[1] = b.z + r; else p[1] = a.z - r; } } const { x: [X0, X1], z: [Z0, Z1] } = S.walk; p[0] = clamp(p[0], X0, X1); p[1] = clamp(p[1], Z0, Z1); return p; };
  function walk(dt) {
    const K = roam.keys, ax = (K.has('r') ? 1 : 0) - (K.has('l') ? 1 : 0), az = (K.has('f') ? 1 : 0) - (K.has('b') ? 1 : 0), run = K.has('run') ? 2 : 1; roam.vx = damp(roam.vx, ax * run, ax ? 7 : 11, dt); roam.vz = damp(roam.vz, az * run, az ? 7 : 11, dt); if (!ax && !az && Math.hypot(roam.vx, roam.vz) < .02) { roam.vx = roam.vz = 0; return; }
    view.k = Math.max(view.k, 7); const f = roam.focus; const at = i => { if (A.spot !== i) { A.spot = i; A.ui?.places?.(); A.ui?.shapes?.(); } }; if ((ax || az) && !f) at(-2);
    if (f) { const o = [view.tx, view.tz], q = roam.vx * dt * .95; view.tyaw += q; const c = Math.cos(q), s = Math.sin(q), rx = view.tx - f.home.x, rz = view.tz - f.home.z; view.tx = f.home.x + rx * c + rz * s; view.tz = f.home.z - rx * s + rz * c; const near = f.r / 1000 + .22; if (roam.got !== view.td) roam.far = view.td; const far = roam.far = view.td = clamp(roam.far - roam.vz * dt * 1.1, near, 9); const stuck = () => { const e = eye(), p = push([...e]); return e[0] !== p[0] || e[1] !== p[1]; }; while (view.td > near && stuck()) view.td -= .04; roam.got = view.td; if (far > roam.out && roam.vz < 0) { const e = eye(); roam.focus = null; ahead(e); at(-2); } return; }
    const v = 1.25 * clamp(view.td / 1.6, .3, 1.3) * dt, s = Math.sin(view.tyaw), c = Math.cos(view.tyaw); let [x, z] = eye(); x += (-s * roam.vz + c * roam.vx) * v; z += (-c * roam.vz - s * roam.vx) * v; [x, z] = push([x, z]);
    for (const o of A.solids) { const dx = x - o.home.x, dz = z - o.home.z, l = Math.hypot(dx, dz) || 1, r = o.r / 1000 + .3; if (l < r) { x = o.home.x + dx / l * r; z = o.home.z + dz / l * r; } const turn = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - view.tyaw), Math.cos(Math.atan2(dx, dz) - view.tyaw))); if (l < 2.1 && turn < .42 && roam.vz > .2) { ahead([x, z]); A.focus(o); at(A.spots().findIndex(q => q.solid === o)); view.td = l; view.k = 2.6; return; } }
    ahead([x, z]);
  }
  function camera(dt) {
    for (const [k, t] of [['x', 'tx'], ['y', 'ty'], ['z', 'tz'], ['d', 'td'], ['yaw', 'tyaw'], ['pitch', 'tpitch']]) view[k] = damp(view[k], view[t], view.k, dt); view.k = Math.min(9, view.k + dt * 2.2);
    view.shake *= Math.exp(-dt * 7); const s = view.shake * .0011, sx = rnd(-s, s), sy = rnd(-s, s), lean = A.still ? 0 : 1;
    const yaw = view.yaw + ptr.nx * .035 * lean, pitch = view.pitch - ptr.ny * .02 * lean, cx = view.x + Math.sin(yaw) * view.d * Math.cos(pitch), cy = clamp(view.y + Math.sin(pitch) * view.d, .12, S.top ? S.top - .2 : 99), cz = clamp(view.z + Math.cos(yaw) * Math.cos(pitch) * view.d, S.walk ? S.walk.z[0] - .12 : -99, S.deep || 99);
    cam.position.set(cx + sx, cy + sy, cz); cam.lookAt(view.x + sx, view.y + sy, view.z); cam.updateMatrixWorld();
    // the shadow camera hugs what is in view, so the hand's shadow stays crisp
    const r = clamp(view.d * .62, .5, 4.6), c = sun.shadow.camera; sun.target.position.set(view.x, Math.max(view.y, r * .55), view.z); sun.position.copy(sun.target.position).addScaledVector(sun.userData.d, 7);
    if (Math.abs(c.right - r) > .02) { c.left = c.bottom = -r; c.right = c.top = r; c.near = .5; c.far = 14; c.updateProjectionMatrix(); }
  }
  function resize(w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, quality.dpr) * (A.dprScale || 1)) { renderer.setPixelRatio(d); renderer.setSize(w, h, false); (A.tall ||= { value: 0 }).value = h * d; cam.aspect = w / h; cam.updateProjectionMatrix(); debris.points.material.uniforms.uPx.value = h * d / (2 * Math.tan(cam.fov * Math.PI / 360)); }
  A.resize = resize; addEventListener('resize', () => { if (A.rec?.writing) return; resize(); A.home(false, view.near); }); resize(); A.home(true);

  // ── pointer -> wall ──
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hitV = new THREE.Vector3(), v = new THREE.Vector3();
  // `on` is the thing under the tool: null is the painted wall, else a Body. While the tool is down it stays on that thing
  let on = null, seen = 0; const wide = p => inWall(p, 0), plain = () => ray.ray.intersectPlane(plane, hitV) ? toMM(hitV) : null;
  const pick = (x, y, fresh) => {
    ray.setFromCamera({ x: x / innerWidth * 2 - 1, y: 1 - y / innerHeight * 2 }, cam); if (H.down) { if (on?.vol) { on.want = on.pick3(ray.ray) || on.want; return H.want; } return on ? on.pick(ray, toMM) : plain(); }
    if (!fresh && seen === A.tickCount && A.tickCount) return undefined; seen = A.tickCount; // looking through the whole street once a frame is enough
    const p = plain(), hit = S.hit(ray), dw = p ? hitV.distanceTo(ray.ray.origin) : 1e9; let sol = null; for (const s of A.solids) { const h = s.hit(ray.ray); if (h && h.distance < Math.min(dw, hit?.distance ?? 1e9, sol?.distance ?? 1e9)) sol = h; } if (sol) { if (on !== sol.body) sol.body.pos = null; on = sol.body; on.want = sol.p; return H.want; } if (hit && hit.distance < dw) { on = hit.body; on.sample(hit); return toMM(hit.point); }
    if (!p) return null; if (wide(p)) { on = null; return p; } if (S.back?.body && S.back.body.z(p) !== null) { on = S.back.body; on.chip = on.K.chip; } else on = null; return p;
  };
  const inWall = (p, m) => p[0] > -m && p[1] > -m && p[0] < MM_W + m && p[1] < MM_H + m;
  const H = A.hstate = { want: [MM_W * .62, MM_H * .42], pos: [MM_W * .62, MM_H * .42], down: false, over: false, press: 1, held: 0, kick: 0, dir: [1, 0], spd: 0, swing: 0, stroke: 0 };
  let st = {}, tool = byId.scraper; A.sizes = store.get('sizes2', {}); A.pows = store.get('pows', {}); A.colour = [.22, 1, .53];
  A.setTool = id => { if (H.down) lift(); tool = A.tool = byId[id] || TOOLS[0]; st = {}; hand.setTool(tool); sound.hit('tool_pickup', .35); store.set('tool', tool.id); A.ui?.tool(); };
  A.size = () => clamp(A.sizes[tool.id] ?? tool.size, ...tool.sizes); A.pow = () => A.pows[tool.id] ?? tool.pow;

  // what a tool can ask for
  A.on = () => on; const NAILS = [-32, -11, 11, 32].map(x => [x, 0]);
  A.go = s => A.goto(A.spots().findIndex(q => q.solid === s)); A.spots = () => [...S.spots, ...A.solids.map(s => ({ name: s.name, solid: s }))];
  A.goto = i => { const p = A.spots()[i]; if (H.down) lift(); near_(0); view.k = Math.min(view.k, 4); if (p?.solid) { A.focus(p.solid, S.stands.length > 1 ? undefined : p.solid.home.x > 0 ? -.42 : .42); A.spot = i; A.ui?.places?.(); return; } if (!p) { A.home(false, A.spot === -1 && !view.near); A.spot = -1; } else { Object.assign(view, { tx: p.x, ty: p.y, tz: p.z, td: p.d * (innerWidth / innerHeight > 1.2 ? 1 : 1.2), tyaw: p.yaw || 0, tpitch: 0 }); roam.focus = null; A.spot = i; } A.ui?.places?.(); }; A.spot = -1;
  A.enter = async id => { if (id === S.id || A.moving) return; A.moving = true; if (H.down) lift(); strokes.length = 0; sim.clearUndo(); on = null; drips.length = 0; debris.clear(); peel.clear(); store.set('place', id); for (const s of [...A.solids]) A.takeAway(s); await S.enter(id); A.home(true); view.k = 2; A.spot = -1; A.ui?.places?.(); A.ui?.light?.(); await (A.streetReady = Promise.all([S.load(), A.setShapes()])); A.moving = false; };
  const own = k => on?.vol ? on.coat(k) : k, slotAt = s => A.order[own(clamp(Math.floor(s - .02), 0, A.order.length - 1))], tab = (k, row) => { const o = ((row ? 128 : 0) + clamp(k, 0, 127)) * 4; return [A.table[o] / 255, A.table[o + 1] / 255, A.table[o + 2] / 255]; };
  const at = (p, z = 0) => { if (on?.vol) return on.world(on.lay(p, z)); const h = on ? (on.z(p) ?? H.z ?? 0) : sim.at(p[0], p[1])[0] - sim.N * sim.T; return toWorld(new THREE.Vector3(), p[0], p[1], h + z); };
  const vel = (x, y, z) => { if (!on?.vol) return [x, y, z]; const q = on.dirWorld(new THREE.Vector3().addScaledVector(on.x, x).addScaledVector(on.y, y).addScaledVector(on.n, z)).multiplyScalar(Math.hypot(x, y, z)); return [q.x, q.y, q.z]; }; // across and off the surface
  A.leave = () => { if (H.down) lift(); on = null; H.want = [MM_W / 2, MM_H / 2]; };
  const it = () => on?.vol ? on : sim; // what is being cut: a sculpture or the wall
  A.chipAt = (p, sp, f, s0, s1, col) => { const q = [p[0] + rnd(-sp, sp), p[1] + rnd(-sp, sp)]; debris.chip(at(q, 5), [rnd(-.6, .6) * f, rnd(-.1, .7) * f, rnd(.25, 1) * f], s0 + (s1 - s0) * rnd() ** 2, [0, 0], -1, col, 0); };
  const uvAt = p => on?.vol ? on.uv(p) : [p[0] / MM_W, p[1] / MM_H];
  const colourAt = p => { const s = it().at(p[0], p[1])[1], t = layers.thumbs[slotAt(s)]; if (s < 0 && on?.vol) return [.86, .85, .82]; if (!t) return [.7, .68, .65]; const [ux, uy] = uvAt(p), x = clamp(ux * 192 | 0, 0, 191), y = clamp(uy * 120 | 0, 0, 119), o = (y * 192 + x) * 4; return [t[o] / 255, t[o + 1] / 255, t[o + 2] / 255]; };
  const c = A.ctx = {
    get sim() { return it(); }, get T() { return sim.T; }, get st() { return st; }, a: null, b: null, dir: [1, 0], len: 0, dt: 0, press: 1, spd: 0, get size() { return A.size(); }, get pow() { return A.pow(); }, get colour() { return A.colour; }, get nails() { return A.nails || NAILS; },
    surface: p => on && !on.vol ? [0, 9] : it().at(p[0], p[1]),
    edge: (r, inside) => { const a = rnd(6.283), k = inside ? Math.sqrt(rnd()) * r : r; return [c.b[0] + Math.cos(a) * k, c.b[1] + Math.sin(a) * k]; },
    flakes(p, n, spread, dir, force, s0, s1) {
      n = n < 4 ? (rnd() < n % 1 ? Math.ceil(n) : Math.floor(n) || 1) : n; const [, s] = it().at(p[0], p[1]), body = on?.vol;
      for (let i = 0; i < n; i++) { const q = [p[0] + rnd(-spread, spread), p[1] + rnd(-spread, spread)]; if (!body && (q[0] < 0 || q[1] < 0 || q[0] > MM_W || q[1] > MM_H)) continue; const k = clamp(s + rnd(-1, 2.5) | 0, 0, sim.N - 1), sz = s0 + (s1 - s0) * rnd() ** 2.2; if (body) v.copy(at(q, 5)); else toWorld(v, q[0], q[1], 6);
        debris.chip(v, vel((dir[0] * .8 + rnd(-.6, .6)) * force, (dir[1] * .8 + rnd(-.2, .6)) * force, rnd(.25, 1) * force), sz * 1.25, uvAt(q), s > .5 ? A.order[own(k)] : -1, s > .5 ? tab(own(k), 1) : body ? [.84, .83, .80] : [.62, .58, .52], 0); }
    },
    curl(p) { const [, s] = it().at(p[0], p[1]); if (s < 1) return; const k = clamp(Math.floor(s), 0, sim.N - 1); if (on?.vol) v.copy(at(p, 10)); else toWorld(v, p[0], p[1], 14); debris.chip(v, vel(c.dir[0] * .3, c.dir[1] * .3 + .2, .35), rnd(.03, .055), uvAt(p), A.order[own(k)], tab(own(k), 1), 1); },
    dust(p, n, s0, a, col) { const cc = col || colourAt(p).map(x => x * .45 + .42); for (let i = 0; i < n; i++) debris.puff(at(p, 14), vel(rnd(-.18, .18) - c.dir[0] * .1, rnd(-.12, .16), rnd(.05, .3)), { s0: s0 * .5, s1: s0 * rnd(2.4, 4.6), life: rnd(.7, 1.9), a, c: cc, g: .16 }); },
    smoke(p, hot) { debris.puff(at(p, 10), [rnd(-.03, .03), rnd(.16, .3), rnd(.02, .1)], { s0: .03, s1: .2, life: 1.8, a: clamp(hot * .11, .02, .28), c: [.8, .8, .82], g: -.1 }); },
    spray(p, col = [.86, .91, .95]) { debris.puff(at(p, 8), vel(rnd(-.7, .7), rnd(-.3, .8), rnd(.2, .9)), { s0: .012, s1: .09, life: rnd(.25, .6), a: .3, c: col, g: 1.6 }); },
    spark(p, f = 1) { const w = at(p, 6); debris.spark(w, vel((rnd(-1, 1) - c.dir[0]) * 1.8 * f, rnd(-.4, 2.4) * f, rnd(.3, 2.2) * f), rnd(.25, .8)); },
    loop: (n, g, r) => { keep[n] = 1; sound.set(n, clamp(g, 0, 1.1), r); }, hit: (n, g, r) => sound.hit(n, g, r, (c.b && !on?.vol ? c.b[0] / MM_W - .5 : 0) * 1.2),
    pump: v => { H.pump = v; }, kick: k => { H.kick = Math.max(H.kick, k); }, shake: k => { view.shake = Math.max(view.shake, k); },
    swing(fn) { if (H.swing > 0) return; H.swing = 1; H.onHit = fn; H.hitOn = on; },
    drip(p, kind) { if (drips.length < 60) drips.push({ on: on?.vol ? on : null, q: on?.vol ? on.snap(on.lay(p)) : null, p: [...p], k: kind, r: c.size * (kind ? rnd(.7, 1.3) : .16), v: rnd(20, 60), life: kind ? rnd(2.2, 6) : rnd(1.5, 3.5), t: 0, w: rnd(9), depth: c.pow }); },
    flash(p) { flash.position.copy(at(p, 120)); flash.intensity = 60; },
    fuse(p, fn) { const van = on, R = c.size, n = H.stroke, spot = van?.vol && van.frame(); hand.stick(p, 1.35, !van || van.vol ? () => { chance(n * 1000 + 500); const was = on, late = !H.down; on = van; if (late) { if (van) van.save(); else { sim.newPass(); sim.beginStroke(); } strokes.push(van); } const f = van && van.frame(); if (van) { van.frame(spot); van.by = 'banger'; } fn(); if (van) { van.by = null; van.frame(f); } if (late) it().endStroke(); on = was; } : van ? () => { chance(n * 1000 + 500); van.bang(p, R, c); renderer.resetState(); c.shake(16); for (let i = 0; i < 60; i++) A.chipAt(p, R * .4, 3, .005, .03, rnd() < .7 ? van.chip : [.2, .2, .2]); c.dust(p, 26, .2, .5, [.45, .44, .43]); for (let i = 0; i < 70; i++) c.spark(p, 1.6); c.flash(p); if (van.K.metal) c.hit('metal_hit', 1.4, .6); c.hit('hammer_wall', van.K.metal ? 1 : 1.4, .6); } : null); sound.hit('peel', .2, 2); },
    cut() { // a loop closed by the blade drops out as one piece
      const t = st.trail ||= []; t.push([...c.b]); if (t.length > 700) t.shift(); if (t.length < 14) return; const p1 = t[t.length - 2], p2 = t[t.length - 1]; if (!p1) return;
      for (let i = 0; i < t.length - 12; i++) { let X = cross(p1, p2, t[i], t[i + 1]), near = false; if (!X && Math.hypot(p2[0] - t[i][0], p2[1] - t[i][1]) < 5 + c.size * 2) { X = t[i]; near = true; } if (!X) continue; const loop = [X, ...t.slice(i + 1, -1)]; const area = Math.abs(loop.reduce((s, q, j) => { const r = loop[(j + 1) % loop.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0) / 2); if (near) { const L = loop.reduce((s, q, j) => { const r = loop[(j + 1) % loop.length]; return s + Math.hypot(q[0] - r[0], q[1] - r[1]); }, 0); if (area < 600 || area / (L * L) < .022) continue; } st.trail = [p2]; if (area < 250) return; dropPiece(loop, area); return; }
    },
    peelStart() { const S3 = on?.vol ? on : null; it().newPass(); st.on = true; const [h, s] = it().at(c.b[0], c.b[1]); st.z = h - sim.N * sim.T; if (s < 1) { A.ui?.say(S3 ? 'nothing left to peel here, that is the marble' : 'nothing left to peel here, that is the wall itself'); return; } const k = clamp(Math.floor(s - .02), 0, sim.N - 1); peel.start(c.b, c.size, A.order[own(k)], tab(own(k), 1)); if (S3) { st.f = S3.pos.clone(); const o = [...c.b], u = S3.uv(o); peel.cur.uv = q => [u[0] + (q[0] - o[0]) / 1150, u[1] + (q[1] - o[1]) / 719]; } sound.hit('peel', .3, 1.3); },
    peelPull() {
      const S3 = on?.vol ? on : null; let r; if (S3 && peel.cur) { // the tear runs over the shape on its own flat map, behind the hand
        const home = S3.frame(), q = peel.cur; S3.chart(st.f, q.f, cam); const h = S3.pos.clone().sub(st.f), z = Math.max(0, h.dot(S3.n)); q.z = 26 + z; r = peel.pull([q.f[0] + h.dot(S3.x), q.f[1] + h.dot(S3.y)], c.dt); const f = S3.frame(), M = S3.mesh.matrixWorld.clone(); q.put = (v, x, y, z) => v.copy(f.p).addScaledVector(f.x, x - f.o[0]).addScaledVector(f.y, y - f.o[1]).addScaledVector(f.n, z).applyMatrix4(M);
        if (r) { S3.o = [...r.a]; const n = S3.snap(S3.lay(r.b), S3.n); S3.op({ mode: MODE.FLAP, a: r.a, b: r.b, dir: r.dir, rad: r.w, pow: Math.round(c.pow), flake: 9, seed: Math.round(r.seed) }); st.f = n; if (h.length() > 900) r.done = true; } S3.frame(home);
      } else r = peel.pull(c.b, c.dt); keep.peel_loop = 1; sound.set('peel_loop', r ? clamp(.25 + c.spd * .8, 0, .9) : 0, .8 + c.spd * .4); if (!r) return; const pow = Math.round(c.pow); if (!S3) sim.op({ mode: MODE.FLAP, a: r.a, b: r.b, dir: r.dir, rad: r.w, pow, flake: 9, seed: Math.round(r.seed), reach: r.w * 1.4 + 14 }); if (rnd() < .3) c.flakes(S3 ? c.b : r.b, 1, r.w, [0, 0], .3, .003, .012); if (r.done) { peel.release(); sound.hit('peel', .6, .9); st.on = false; } },
    peelEnd() { if (peel.cur && peel.cur.L > 30) sound.hit('peel', .5, 1.1); peel.release(); },
  };
  const cross = (a, b, p, q) => { const r = [b[0] - a[0], b[1] - a[1]], s = [q[0] - p[0], q[1] - p[1]], d = r[0] * s[1] - r[1] * s[0]; if (Math.abs(d) < 1e-6) return null; const t = ((p[0] - a[0]) * s[1] - (p[1] - a[1]) * s[0]) / d, u = ((p[0] - a[0]) * r[1] - (p[1] - a[1]) * r[0]) / d; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + r[0] * t, a[1] + r[1] * t] : null; };
  function dropPiece(loop, area) {
    const mx = loop.reduce((s, p) => s + p[0], 0) / loop.length, my = loop.reduce((s, p) => s + p[1], 0) / loop.length, body = on?.vol ? on : null, [h, s] = it().at(mx, my); if (s < 1) return; const k = clamp(Math.floor(s - .02), 0, sim.N - 1), coats = Math.max(1, Math.round(A.pow() * .8));
    it().newPass(); it().piece(loop, coats); const sh = new THREE.Shape(loop.map(p => new THREE.Vector2((p[0] - mx) / 1000, (p[1] - my) / 1000))), g = new THREE.ShapeGeometry(sh), uv = g.attributes.uv, P = g.attributes.position; for (let i = 0; i < P.count; i++) uv.setXY(i, ...uvAt([P.getX(i) * 1000 + mx, P.getY(i) * 1000 + my]));
    const m = new THREE.Mesh(g, peel.material(A.order[own(k)], tab(own(k), 1))); m.castShadow = m.receiveShadow = true; if (body) { const f = A.frameOf(body, body.snap(body.lay([mx, my]))); m.position.copy(at([mx, my], 3)); m.quaternion.copy(f.q); } else toWorld(m.position, mx, my, h - sim.N * sim.T + 3); scene.add(m); g.computeBoundingSphere(); peel.fallen.push({ m, v: new THREE.Vector3(...vel(rnd(-.1, .1), 0, .35)), w: new THREE.Vector3(-rnd(1, 3), rnd(-.6, .6), rnd(-.6, .6)), r: g.boundingSphere.radius, rest: false, t: 0 });
    sound.hit('peel', .6); sound.hit('chip_fall', .3); renderer.resetState();
  }

  // ── input: one finger or left button works the tool, everything else moves the view ──
  const touches = new Map(); let pan = null, keep = {};
  const chance = n => { if (A.rec?.on) seed(n); }; // while a take runs, blows and strokes break the same way when it is played again
  const press = e => e.pointerType === 'pen' && e.pressure ? .35 + e.pressure * 1.1 : 1;
  const lower = () => { if (H.down) return; A.rec?.note('down', here()); H.hits = 0; chance(++H.stroke * 1000); H.down = true; H.held = 0; st = {}; H.pos = [...H.want]; H.last = [...H.want]; if (on?.vol) { on.pos = on.want.clone(); on.chart(on.pos, H.pos, cam); } if (on) { on.save(); renderer.resetState(); strokes.push(on); } else { sim.newPass(); sim.beginStroke(); strokes.push(null); } if (strokes.length > 60) strokes.shift(); c.a = c.b = [...H.pos]; c.len = 0; c.dt = 0; if (!on || on.vol || tool.id === 'banger') tool.down?.(c); A.touched = true; A.ui?.began(); };
  function lift() { if (!H.down) return; A.rec?.note('up'); H.down = false; if (!on || on.vol) { tool.up?.(c); it().endStroke(); } H.onHit = H.swing > 0 ? H.onHit : null; A.ui?.stack(); }
  canvas.addEventListener('pointerdown', e => {
    sound.start(); canvas.setPointerCapture?.(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 2) { if (H.down) { lift(); } const [a, b] = [...touches.values()]; pan = { two: true, d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, td: view.td }; return; }
    if (e.button === 2 || e.button === 1 || A.spaceDown) { pan = { x: e.clientX, y: e.clientY, orbit: e.button === 2 }; return; }
    move(e); H.press = press(e); const p = pick(e.clientX, e.clientY, true); if (p) { H.want = p; if (on?.vol && cam.position.distanceTo(on.root.position) > 3.2) { A.go(on); return; } if (on || inWall(p, 60)) lower(); }
  });
  function move(e) { ptr.x = e.clientX; ptr.y = e.clientY; ptr.nx = e.clientX / innerWidth * 2 - 1; ptr.ny = e.clientY / innerHeight * 2 - 1; const p = pick(e.clientX, e.clientY); H.press = press(e); if (p === undefined) { ptr.late = 1; trace(e); return; } ptr.late = 0; if (p) H.want = p; H.over = !!p; trace(e); }
  // for a recording: every point the pointer went through, not only one a frame
  function trace(e) { const R = A.rec; if (!R?.on || R.writing) return; const all = e.getCoalescedEvents?.() || []; for (const q of all.length ? all : [e]) { if (!R.fresh(q.timeStamp)) continue; ray.setFromCamera({ x: q.clientX / innerWidth * 2 - 1, y: 1 - q.clientY / innerHeight * 2 }, cam); const w = on?.vol && on.pick3(ray.ray), p = on?.vol ? null : on ? on.pick(ray, toMM) : plain(); R.path(q.timeStamp, { ...here(), ...(w ? { w } : {}), ...(p ? { x: p[0], y: p[1] } : {}), press: press(q) }); } }
  canvas.addEventListener('pointermove', e => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (pan?.two && touches.size >= 2) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; (roam.focus || S.all && A.spot === -2 ? turn : panBy)(x - pan.x, y - pan.y); view.td = clamp(pan.td * pan.d / d, .3, S.far || 7.5); pan.x = x; pan.y = y; return; }
    if (pan) { const dx = e.clientX - pan.x, dy = e.clientY - pan.y; pan.x = e.clientX; pan.y = e.clientY; if (pan.orbit && !e.shiftKey) turn(dx, dy); else panBy(dx, dy); return; }
    // started beside the sculpture you stand at and dragged onto it: carry on there
    const f = roam.focus; if (H.down && f && on !== f && tool.id !== 'banger') { ray.setFromCamera({ x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2 }, cam); if (f.hit(ray.ray)) { lift(); const p = pick(e.clientX, e.clientY, true); if (p && on === f) { H.want = p; lower(); } return; } }
    move(e);
  });
  const LX = () => S.range, LY = () => [.2, Math.min(S.top || 9, Math.max(2.6, WALL_Y + MM_H / 2000))];
  const turn = (dx, dy) => { const f = roam.focus, free = S.all && !f && A.spot === -2, was = free && eye(); view.k = 9; view.tyaw -= dx * .004; if (!f && !free) { const c = A.spots()[A.spot]?.yaw || 0; view.tyaw = clamp(view.tyaw, c - 1.25, c + 1.25); } view.tpitch = clamp(view.tpitch + dy * .003, free ? -.5 : -.6, f ? 1.1 : free ? .5 : .7); if (free) ahead(was); };
  const panBy = (dx, dy) => { const k = 2 * Math.tan(cam.fov * Math.PI / 360) * view.d / innerHeight; view.k = 9; if (roam.focus || S.all && A.spot === -2) { const h = roam.focus?.home, s = Math.sin(view.tyaw), c = Math.cos(view.tyaw), z = view.tz + dx * k * s; view.tx -= dx * k * c; if (h) { view.tx = clamp(view.tx, h.x - .5, h.x + .5); view.tz = clamp(z, h.z - .5, h.z + .5); } else if (Math.abs(s) > .3) view.tz = Math.max(0, z); } else view.tx = clamp(view.tx - dx * k, ...LX()); view.ty = clamp(view.ty + dy * k, ...LY()); };
  const up = e => { touches.delete(e.pointerId); if (pan && (!pan.two || touches.size < 2)) pan = null; lift(); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { e.preventDefault(); const k = Math.exp(clamp(e.deltaY, -120, 120) * .0016), nd = clamp(view.td * k, .3, S.far || 7.5), f = 1 - nd / view.td, p = pick(e.clientX, e.clientY, true), q = H.down ? null : p; view.k = 9; const fo = roam.focus; if (fo) { const min = .34; if (nd < min) return; if (f > 0 && on === fo && q) { v.copy(on.world(on.want)); view.tx += (v.x - view.tx) * f; view.ty += (v.y - view.ty) * f; view.tz += (v.z - view.tz) * f; } else if (f < 0) { const b = Math.min(1, -f * 1.6); view.tx += (fo.home.x - view.tx) * b; view.ty += (fo.home.y - view.ty) * b; view.tz += (fo.home.z - view.tz) * b; } if (nd > roam.out + .1) { const p = eye(); roam.focus = null; ahead(p); } } else if (q && !on?.vol) { toWorld(v, q[0], q[1]); view.tx = clamp(view.tx + (v.x - view.tx) * f, ...LX()); view.ty = clamp(view.ty + (v.y - view.ty) * f, ...LY()); view.tz = f > 0 ? view.tz + (((on?.z(q) ?? 0) / 1000) - view.tz) * Math.min(1, f * 2.2) : view.tz * (1 + f * .8); } view.td = nd; }, { passive: false });

  A.undo = () => { if (H.down) lift(); A.rec?.note('undo'); while (strokes.length) { const b = strokes.pop(); if (b ? b.undo() : sim.undo()) { sound.hit('tool_pickup', .15); renderer.resetState(); return; } } A.ui?.say('nothing to undo'); };

  // ── one frame ──
  function step(dt, now) {
    keep = {}; c.dt = dt; if (ptr.late && !H.down) { ptr.late = 0; const p = pick(ptr.x, ptr.y, true); if (p) H.want = p; H.over = !!p; }
    // the hand follows the pointer like an arm would: quick, never instant
    const k = H.down ? 1 - Math.exp(-dt * 34) : 1 - Math.exp(-dt * 16), old = [...H.pos]; H.pos = [H.pos[0] + (H.want[0] - H.pos[0]) * k, H.pos[1] + (H.want[1] - H.pos[1]) * k];
    const body = on?.vol ? on : null; let from3 = null; if (H.was !== body) { if (!body) { H.pos = [...H.want]; old[0] = H.pos[0]; old[1] = H.pos[1]; } H.was = body; } // each surface has its own millimetres
    if (body) { H.pos = [...old]; H.want = H.pos; if (!body.pos) body.pos = body.want.clone(); from3 = body.pos; const to = body.snap(from3.clone().lerp(body.want, k), null, 3); if (!H.down) body.chart(to, H.pos, cam); const m = to.clone().sub(from3); H.pos = [old[0] + m.dot(body.x), old[1] + m.dot(body.y)]; H.want = H.pos; body.pos = to; }
    let dx = H.pos[0] - old[0], dy = H.pos[1] - old[1], len = Math.hypot(dx, dy); H.spd = damp(H.spd, clamp(len / Math.max(dt, .004) / 900, 0, 1), 12, dt); if (len > .4) { const kk = clamp(len / 14, .08, .8); H.dir = nrm(H.dir[0] * (1 - kk) + dx / len * kk, H.dir[1] * (1 - kk) + dy / len * kk); }
    if (H.swing > 0) { const was = H.swing; H.swing -= dt / .34; if (was > .45 && H.swing <= .45 && H.onHit) { c.b = [...H.pos]; const f = H.onHit; H.onHit = null; if (H.hitOn === on) { chance(H.stroke * 1000 + (H.hits = (H.hits || 0) + 1)); f(); } } }
    if (H.down) {
      H.held += dt; const n = Math.max(1, Math.min(8, Math.ceil(len / 45))); c.spd = H.spd; c.press = H.press; let a = old;
      for (let i = 1; i <= n; i++) { const b = [old[0] + dx * i / n, old[1] + dy * i / n]; c.a = a; c.b = b; c.len = len / n; c.dt = dt / n; c.dir = c.len > .05 ? nrm(b[0] - a[0], b[1] - a[1]) : [...H.dir]; if (body) { body.chart(body.snap(from3.clone().lerp(body.pos, i / n), null, 2), b, cam); if (tool.id === 'peel' && !st.on) break; tool.move?.(c); a = b; continue; } if (on) { on.work(c, tool.id); a = b; continue; } if (S.back?.body && !inWall(b, -4) && tool.id !== 'peel' && tool.id !== 'banger') { if (!st.off) { st.off = 1; S.back.body.save(); renderer.resetState(); strokes.push(S.back.body); } S.back.body.work(c, tool.id); if (!inWall(b, c.size + 20)) { a = b; continue; } } if (tool.id === 'peel' && !st.on) break; tool.move?.(c); a = b; }
      if (tool.motor) { keep[tool.motor] = 1; sound.set(tool.motor, .62, (tool.motorRate || 1) * (tool.live || tool.buzz ? .92 - H.spd * .06 : 1)); }
    } else if (tool.motor && tool.buzz && H.over && A.ctxIdle) { /* motors rest when lifted */ }
    sound.quiet(keep);
    // running drops
    for (let i = drips.length - 1; i >= 0; i--) { const d = drips[i]; d.t += dt; const v0 = d.v * (d.k ? .9 : 3.4) * (1 - d.t / d.life) + 4, q = [d.p[0] + Math.sin(d.t * 2.3 + d.w) * dt * 14, d.p[1] - v0 * dt]; if (d.on) { if (runs(d, v0 * dt, dt)) drips.splice(i, 1); continue; } if (d.k) sim.op({ mode: MODE.ACID, a: d.p, b: q, rad: d.r, depth: sim.T * d.depth * dt * 13 * (1 - d.t / d.life * .6), seed: d.w, reach: d.r * 2.6 }); else sim.op({ mode: MODE.JET, a: d.p, b: q, rad: d.r + 2, pow: 0, reach: d.r + 4 }); if (d.k && rnd() < dt * 3) debris.puff(at(d.p, 6), [0, .1, .04], { s0: .012, s1: .07, life: 1.2, a: .13, c: [.85, .88, .8], g: -.06 }); d.p = q; if (d.t > d.life || q[1] < -5) drips.splice(i, 1); }
    if (peel.cur) peel.shape(st.z || 0, now); peel.update(dt); debris.update(dt); flash.intensity *= Math.exp(-dt * 16);
    const [h, s] = sim.at(H.pos[0], H.pos[1]); H.z = on?.vol ? 0 : on ? on.z(H.pos) ?? H.z : inWall(H.pos, 0) ? h - sim.N * sim.T : -sim.N * sim.T; H.layer = on?.vol ? on.at(...H.pos)[1] : s; H.frame = on?.vol ? A.frameOf(on, on.pos || on.want, 1) : null; if (H.down && !on) { A.deepest = Math.max(A.deepest, sim.N - Math.max(0, s)); wall.userData.u.uDeep.value = Math.max(wall.userData.u.uDeep.value, -H.z + 4); }
    H.kick *= Math.exp(-dt * 13); S.update(dt); for (const s of A.solids) s.update(dt, s === on || hand.stuck.some(k => k.on === s)); S.balls?.forEach((b, i) => { const s = A.solids.find(s => s.slot === i); if (s) b.set(s.root.position.x, s.root.position.y, s.root.position.z, s.r * .00068); else b.w = 0; }); if (!A.rec?.writing) walk(dt); hand.update(dt, H, now, view); camera(dt);
  }
  // a drop running down a sculpture
  function runs(d, l, dt) {
    const s = d.on; if (!A.solids.includes(s)) return true; const g = new THREE.Vector3(0, -1, 0).applyQuaternion(s.root.quaternion.clone().invert()), n = s.normal(d.q, 6), t = g.clone().addScaledVector(n, -g.dot(n)); if (d.t > d.life || t.length() < .12) return true; const q = s.snap(d.q.clone().addScaledVector(t.normalize(), l), null, 2), f = s.frame(); s.chart(q, [0, 0], cam); const a = d.q.clone().sub(q), A2 = [a.dot(s.x), a.dot(s.y)];
    if (d.k) s.op({ mode: MODE.ACID, a: A2, b: [0, 0], rad: d.r, depth: sim.T * d.depth * dt * 13 * (1 - d.t / d.life * .6), seed: d.w }); else s.op({ mode: MODE.JET, a: A2, b: [0, 0], rad: d.r + 2, pow: 0 }); s.frame(f); d.q = q; return false;
  }
  // the hand's own up, right and out where it touches a sculpture; it never turns its back on the eye altogether
  A.frameOf = (s, p, soft) => { const n = s.dirWorld(s.normal(p, soft ? 16 : 9)), b = new THREE.Vector3(0, 0, 1).transformDirection(cam.matrixWorld), q = new THREE.Quaternion(); if (soft) { const a = b.angleTo(n), m = 1.15; if (a > m) n.copy(b).applyAxisAngle(new THREE.Vector3().crossVectors(b, n).normalize(), m); } q.setFromUnitVectors(b, n); const y = new THREE.Vector3(0, 1, 0).transformDirection(cam.matrixWorld).applyQuaternion(q), x = new THREE.Vector3().crossVectors(y, n).normalize(); y.crossVectors(n, x); return { p: s.world(p), q: q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, n)), n }; };
  const nrm = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  let last = performance.now(), slow = 0, fast = 0;

  // ── a take, for js/record.js: where everything was when it began, and how to do it all over ──
  const here = () => ({ w: on?.vol ? on.want?.clone() : null, x: H.want[0], y: H.want[1], press: H.press, over: H.over, on, glass: on?.onGlass, chip: on?.chip }), LOOK = ['tx', 'ty', 'tz', 'td', 'tyaw', 'tpitch', 'k'], mix = (a, b, k) => a + (b - a) * k;
  const warm = o => [o.hot, o.pull, o.w, o.bu?.uA.value]; // what a tool carries over from one moment to the next: glow, lever, disc speed, spray or beam
  A.take = {
    here, look: () => [...LOOK.map(k => view[k]), ptr.nx, ptr.ny, A.az, A.el], kit: () => ({ tool: tool.id, sizes: { ...A.sizes }, pows: { ...A.pows }, colour: A.colour, skin: hand.skin }),
    end() { if (H.down) lift(); },
    hold() { // copies are made as things change, so this costs next to nothing
      if (H.down) lift(); H.stroke = H.hits = 0; sim.hold(); holdBodies(); for (const s of A.solids) s.hold(); const q = {}; for (const n in hand.want) q[n] = hand.bones[n].quaternion.clone();
      return { kit: this.kit(), coats: coats(), az: A.az, el: A.el, on, now: A.now, H: { ...H, want: [...H.want], pos: [...H.pos], dir: [...H.dir] }, view: { ...view }, nx: ptr.nx, ny: ptr.ny, strokes: [...strokes], drips: drips.map(d => ({ ...d, p: [...d.p] })), stuck: hand.stuck.map(k => ({ ...k })), s: { ...hand.s, S: hand.s.S.clone() }, warm: new Map(Object.values(hand.tools).map(o => [o, warm(o)])), q, debris: debris.snapshot(), fallen: peel.snapshot(), flash: [flash.position.clone(), flash.intensity], deepest: A.deepest, deep: wall.userData.u.uDeep.value, touched: A.touched };
    },
    async back(s) {
      ptr.late = 0; if (H.down) lift(); if (sim.take?.fresh) { Object.assign(A, s.coats); A.repaint(); } sim.back(); renderer.resetState(); backBodies(); for (const s of A.solids) s.back(); renderer.resetState();
      await this.use(s.kit); debris.restore(s.debris); peel.restore(s.fallen); for (const k of hand.stuck) scene.remove(k.m); hand.stuck = s.stuck; for (const k of hand.stuck) scene.add(k.m); drips.length = 0; drips.push(...s.drips); strokes.length = 0; strokes.push(...s.strokes);
      hand.s = s.s; for (const o of Object.values(hand.tools)) { const [hot, pull, w, a = 0] = s.warm.get(o) || []; Object.assign(o, { hot, pull, w }); if (o.bu) o.bu.uA.value = a; } for (const n in s.q) hand.bones[n].quaternion.copy(s.q[n]); for (const k in H) if (!(k in s.H)) delete H[k]; Object.assign(H, s.H); Object.assign(view, s.view); ptr.nx = s.nx; ptr.ny = s.ny; if (s.az !== A.az || s.el !== A.el) A.setSun(s.az, s.el); on = s.on; flash.position.copy(s.flash[0]); flash.intensity = s.flash[1]; A.deepest = s.deepest; wall.userData.u.uDeep.value = s.deep; A.touched = s.touched; A.now = s.now; sim.flush(H.pos); renderer.resetState();
    },
    async use(k) { A.sizes = { ...k.sizes }; A.pows = { ...k.pows }; A.colour = k.colour; if (hand.skin !== k.skin) hand.setSkin(k.skin); if (tool.id !== k.tool) { A.setTool(k.tool); await hand.setTool(tool); } },
    async play(e) { if (e.k === 'down') { set(e); lower(); } else if (e.k === 'up') lift(); else if (e.k === 'kit') await this.use(e); else if (e.k === 'undo') A.undo(); else if (e.k === 'mend') { for (const b of [...S.bodies, S.back?.body, ...A.solids]) b?.clear(); } else if (e.k === 'paint') { Object.assign(A, { shuffled: e.shuffled, onlyMine: e.onlyMine, mine: e.mine, thick: e.thick }); A.repaint(); } },
    aim(a, b, k) { set(a); if (on?.vol && a.w) { on.want = b.w && b.on === a.on ? a.w.clone().lerp(b.w, k) : a.w.clone(); H.want = H.pos; } else H.want = [mix(a.x, b.x, k), mix(a.y, b.y, k)]; H.press = mix(a.press, b.press, k); },
    watch(a, b, k) { const v = a.map((x, i) => mix(x, b[i], k)), [nx, ny, az, el] = v.slice(LOOK.length); LOOK.forEach((n, i) => { view[n] = v[i]; }); ptr.nx = nx; ptr.ny = ny; if (az !== A.az || el !== A.el) A.setSun(az, el); },
  };
  function set(a) { if (H.down ? on?.vol : a.on?.vol) { const s = H.down ? on : a.on; if (s !== on) s.pos = null; if (a.w) s.want = a.w.clone(); } else H.want = [a.x, a.y]; H.press = a.press; H.over = a.over; if (H.down) return; on = a.on; if (on && !on.vol) { on.onGlass = a.glass; on.chip = a.chip; } }
  A.frame = (dt, now, show = true) => { A.now = now; sim.clock = now * 1000; step(dt, now); const up = layers.tick(H.down ? 0 : 1); let sol = false; for (const s of A.solids) sol = s.flush(sim.clock) || sol; if (sim.flush(on?.vol ? null : H.pos) || up || sol) renderer.resetState(); wall.userData.u.uTime.value = now; if (show) renderer.render(scene, cam); };
  A.tickCount = 0;
  function loop(t) {
    if (!A.manual) { const raw = (t - last) / 1000; last = t; const dt = clamp(raw, .001, .05); if (A.rec?.on) for (let late = Math.min(raw, .6) - dt; late > .002; late -= .05) A.frame(Math.min(.05, late), t / 1000 - late, false); /* a take must not fall behind the clock, or the sound would */ A.frame(dt, t / 1000); A.tickCount++; A.ui?.tick(t); A.rec?.frame(t);
      // keep it smooth: drop the picture resolution a little if the card can't keep up
      if (raw > .030) { slow++; fast = 0; } else { slow = Math.max(0, slow - .5); } if (slow > 45 && (A.dprScale || 1) > .55) { A.dprScale = (A.dprScale || 1) * .85; slow = 0; resize(); renderer.render(scene, cam); if (A.dprScale < .6 && qName !== 'light') A.ui?.say('Running slow. Light detail is under more'); } }
    requestAnimationFrame(loop);
  }
  setupShapes(A); A.ui = setupUI(A); A.setTool(Q.get('tool') || store.get('tool', 'scraper'));
  await hand.ready; 
  // the first pictures in full, the rest while you play
  const url = i => ({ url: new URL('assets/photos/' + photos[i].file, location.href).href }); let done = 0;
  const first = Math.min(3, DEF); const pump = setInterval(() => { if (layers.tick(1)) renderer.resetState(); }, 8);
  await Promise.all(Array.from({ length: first }, (_, i) => layers.load(i, url(i)))); clearInterval(pump);
  requestAnimationFrame(t => { last = t; loop(t); }); document.body.classList.add('ready'); window.READY = 1; setTimeout(() => { if (!A.touched && A.spot === -1 && !view.near && !A.still) { view.k = .6; A.home(false, true); } }, 1500);
  setTimeout(() => A.streetReady = Promise.all([A.street.load(), A.setShapes()]), 60);
  A.loading = (async () => { let i = first; const next = async () => { while (i < DEF) { const k = i++; try { await layers.load(k, url(k)); } catch (e) { console.warn('photo', k, e.message); } done++; A.ui.progress((done + first) / DEF); } }; await Promise.all([next(), next(), next(), next()]); A.ui.progress(1); })();
}
start().catch(e => { console.error(e); fail('The wall could not be built: ' + e.message); });
