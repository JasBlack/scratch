// Anything on the street that is not the painted wall: vans, bins, doors, drums, bare brick. The side that faces you
// takes damage, kept in two maps projected flat onto it (damage and fresh paint), so scratches, dents, burns and
// spray stay where they were made. The maps are only created when somebody touches the thing.
import * as THREE from 'three';
import { NOISE } from './noise.glsl.js';
import { MM_W, MM_H, WALL_Y, rnd, clamp } from './space.js';

// what turns up under the surface: first the undercoat, then what the thing is made of
export const STUFF = {
  glass: { a: [.62, .68, .67], b: [.80, .86, .85], metal: 0, rust: 0, fibre: 0, dent: 0, chip: [.78, .86, .85] },
  metal: { a: [.36, .345, .33], b: [.60, .60, .61], metal: .95, rust: .55, fibre: 0, dent: .030, chip: [.45, .45, .44] },
  wood: { a: [.50, .37, .24], b: [.68, .52, .34], metal: 0, rust: 0, fibre: 1, dent: .010, chip: [.66, .51, .34] },
  stone: { a: [.60, .555, .50], b: [.47, .40, .35], metal: 0, rust: 0, fibre: 0, dent: .012, chip: [.55, .50, .45] },
  concrete: { a: [.60, .59, .56], b: [.46, .455, .44], metal: 0, rust: 0, fibre: 0, dent: .012, chip: [.55, .54, .52] },
  plaster: { a: [.80, .78, .73], b: [.52, .47, .42], metal: 0, rust: 0, fibre: 0, dent: .012, chip: [.78, .76, .70] },
  card: { a: [.70, .55, .38], b: [.17, .12, .08], metal: 0, rust: 0, fibre: .5, dent: .025, chip: [.62, .48, .32] },
  plastic: { a: [.72, .72, .72], b: [.03, .03, .03], metal: 0, rust: 0, fibre: 0, dent: .025, chip: [.5, .5, .5] },
  cloth: { a: [.55, .50, .42], b: [.72, .60, .30], metal: 0, rust: 0, fibre: .8, dent: .035, chip: [.72, .60, .30] },
};

const VS = 'varying vec2 vP; uniform vec4 uBox; uniform vec2 uDim; void main(){ vP=mix(uBox.xy,uBox.zw,position.xy+.5); gl_Position=vec4(vP/uDim*2.-1.,0.,1.); }';
const FS = `precision highp float; varying vec2 vP; uniform vec2 uA,uB; uniform float uR,uS,uSeed; uniform int uK; uniform vec4 uC; ${NOISE}
void main(){ vec2 ab=uB-uA; float L=max(length(ab),.001); vec2 d=L>.01?ab/L:vec2(1.,0.),n=vec2(-d.y,d.x); vec2 q=vP-uA; float t=clamp(dot(q,d),0.,L), dist=length(q-d*t), l=dot(q,n), al=dot(vP,d);
  vec4 o=vec4(0.);
  if(uK==0){ float w=uR*(.7+.6*vnoise(vec2(al*.06,uSeed))); float e=dist+(vnoise(vP*.9)-.5)*w*.5; o.r=uS*(1.-smoothstep(w*.55,w,e))*(.75+.4*vnoise(vec2(al*.12,uSeed+4.))); o.r=max(o.r,uS*.42*step(e,w*2.6)*smoothstep(.55,.62,vnoise(vP*.35+uSeed))); }
  else if(uK==1){ float c=l*.55+vnoise(vec2(al*.02,uSeed))*2., id=floor(c); float r=hash21(vec2(id,uSeed)), on=smoothstep(.45,.7,vnoise(vec2(al*(.02+.05*r)+id*9.,uSeed))); o.r=step(abs(l),uR)*step(dist,uR*1.02)*uS*on*(.3+.8*r)*(1.-pow(abs(fract(c)-.5)*2.,2.)); }
  else if(uK==2){ float f=1.-smoothstep(.72,1.,dist/uR); o.r=f*uS*(.4+1.1*vnoise(vP*.5+uSeed))*(.6+.8*vnoise(vP*.045+3.)); }
  else if(uK==3){ float x=length(vP-uA)/uR; o.g=uS*exp(-x*x*2.6); float a=atan(vP.y-uA.y,vP.x-uA.x); vec2 rp=vec2(cos(a),sin(a)); float rag=x+(vnoise(rp*2.1+uSeed)-.5)*.34+(vnoise(vP*.12+uSeed)-.5)*.16+(vnoise(vP*.5)-.5)*.05; o.r=.70*smoothstep(.17,.13,rag); o.r=max(o.r,.45*smoothstep(.26,.22,rag)); float ck=abs(vnoise(rp*3.4+uSeed*2.+x*.7)-.5)*x; o.r=max(o.r,.40*smoothstep(.010,.003,ck)*smoothstep(.75,.3,x)*step(.12,x)); o.r=max(o.r,.16*smoothstep(.5,.2,x)*vnoise(vP*.9)); }
  else if(uK==4){ float x=dist/uR+(vnoise(vP*.03)-.5)*.5; o.a=uS*(1.-smoothstep(.2,1.,x)); }
  else if(uK==5){ float e=step(abs(l),uR)*step(-1.,dot(q,d))*step(dot(q,d),L+1.); o.r=e*uS*(.94+.06*sin(al*1.6)); }
  else if(uK==6){ float x=dist/uR; float g=exp(-x*x*2.4); float sp=step(.972,hash21(floor(vP*.55)+uSeed))*exp(-x*x*.6); o=vec4(uC.rgb,clamp(g*uS+sp*.7,0.,1.)); }
  else if(uK==7){ o=vec4(0.,0.,0.,uS*(1.-smoothstep(.6,1.,dist/uR))); }
  gl_FragColor=o; }`;

const black = (() => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; })();
const HEAD = 'varying vec3 vWp; varying vec3 vWn; uniform sampler2D uDam,uPnt; uniform vec4 uBx; uniform vec4 uMk; uniform vec3 uMa,uMb; uniform float uOld,uLive; uniform mat4 uRest; vec2 dUv(vec3 p){ return (p.xy-uBx.xy)/uBx.zw; }\n';
let brush = null; // one quad and one set of blend modes for everybody
function tools() {
  if (brush) return brush; const u = { uA: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2() }, uR: { value: 1 }, uS: { value: 1 }, uSeed: { value: 0 }, uK: { value: 0 }, uC: { value: new THREE.Vector4() }, uBox: { value: new THREE.Vector4() }, uDim: { value: new THREE.Vector2() } };
  const mk = b => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u, depthTest: false, depthWrite: false, transparent: true, ...b }), C = THREE.CustomBlending, one = THREE.OneFactor;
  const mats = { max: mk({ blending: C, blendEquation: THREE.MaxEquation, blendSrc: one, blendDst: one }), add: mk({ blending: C, blendSrc: one, blendDst: one }), over: mk({ blending: C, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: one, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }), cut: mk({ blending: C, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor }) };
  const sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mats.max); q.frustumCulled = false; sc.add(q); return brush = { u, mats, sc, q, cam: new THREE.Camera() };
}
const SNAP = []; let snapBytes = 0; // undo copies of every body, oldest first
// a take: a thing is copied aside before it changes for the first time, and the undo copies it began with are kept
let TAKE = null; const copyTo = (r, a, b) => a.forEach((t, i) => { r.initRenderTarget(b[i]); r.copyTextureToTexture(t.texture, b[i].texture); });
export const holdBodies = () => { TAKE = { b: new Map(), snap: [...SNAP] }; };
export function backBodies() {
  const K = TAKE; if (!K) return; TAKE = null; for (const s of SNAP) if (!K.snap.includes(s)) s.rt.forEach(t => t.dispose()); SNAP.splice(0, SNAP.length, ...K.snap); snapBytes = SNAP.reduce((a, s) => a + s.bytes, 0);
  for (const [b, s] of K.b) { s.stars.forEach((q, i) => b.stars[i].copy(q)); Object.assign(b, s.wob); b.root.rotation.copy(s.rot); if (s.rt) { copyTo(b.A.renderer, s.rt, [b.dam, b.paint]); s.rt.forEach(t => t.dispose()); } else if (b.dam) { b.wipe(b.dam); b.wipe(b.paint); } if (b.dam) b.remip(); }
}

export class Body {
  // o: { name, stuff, density (px per metre), max (px), car, old (0..1 street dirt), flat (z of a flat face), box }
  constructor(A, root, o = {}) {
    this.A = A; this.root = root; this.name = o.name || 'thing'; this.stuff = STUFF[o.stuff] ? o.stuff : 'metal'; const K = this.K = STUFF[this.stuff]; this.flat = o.flat; this.chip = K.chip; this.wob = 0;
    root.updateMatrixWorld(true); const b = o.box || new THREE.Box3().setFromObject(root); this.box = b; const e = o.box ? 0 : .02, x0 = b.min.x - e, y0 = b.min.y - e, W = b.max.x - b.min.x + e * 2, H = b.max.y - b.min.y + e * 2; Object.assign(this, { x0, y0, W, H });
    const d = Math.min(o.density || 900, (o.max || 4096) / Math.max(W, H)); this.px = [Math.max(64, Math.round(W * d)), Math.max(64, Math.round(H * d))];
    this.mu = { uDam: { value: black }, uPnt: { value: black }, uLive: { value: 0 }, uBx: { value: new THREE.Vector4(x0, y0, W, H) }, uMa: { value: new THREE.Vector3(...K.a) }, uMb: { value: new THREE.Vector3(...K.b) }, uMk: { value: new THREE.Vector4(K.metal, K.rust, K.fibre, K.dent) }, uOld: { value: o.old || 0 } };
    this.stars = Array.from({ length: 8 }, () => new THREE.Vector4()); const g = STUFF.glass; this.gu = { ...this.mu, uMa: { value: new THREE.Vector3(...g.a) }, uMb: { value: new THREE.Vector3(...g.b) }, uMk: { value: new THREE.Vector4() }, uStar: { value: this.stars } };
    this.meshes = []; this.skin(o.car); this.sph = b.getBoundingSphere(new THREE.Sphere()); this.home = { p: root.position.clone(), r: root.rotation.clone() };
  }
  // glass does not dent: a knock leaves a star of cracks, a hard one a hole. x, y, z in metres, reach in mm (below 0: a hole)
  shatter(p, R, hole) {
    const z = this.z(p); if (z === null) return; const G = this.stars, x = (p[0] - MM_W / 2) / 1000, y = WALL_Y + (p[1] - MM_H / 2) / 1000; let near = 0; for (const q of G) if (q.w && Math.hypot(q.x - x, q.y - y) * 1000 < R * .8) near++;
    if (hole || near) R = -R; const i = G.findIndex(q => !q.w); (i < 0 ? (G.push(G.shift()), G[G.length - 1]) : G[i]).set(x, y, z / 1000, R); for (let i = 0; i < 26; i++) this.A.chipAt(p, 18, 1.5, .003, .016, STUFF.glass.chip); this.A.sound?.hit('glass', R < 0 ? 1 : .7, R < 0 ? .85 : 1.15);
  }
  // everything that repaints a target leaves three's state as it found it
  target(rt, fn) { const r = this.A.renderer, p = r.getRenderTarget(), ac = r.autoClear, tm = r.toneMapping; r.autoClear = false; r.setRenderTarget(rt); fn(r); r.setRenderTarget(p); r.autoClear = ac; r.toneMapping = tm; }
  wipe(t) { const c = new THREE.Color(), r = this.A.renderer, a = r.getClearAlpha(); r.getClearColor(c); this.target(t, r => { r.setClearColor(0, 0); r.clear(); }); r.setClearColor(c, a); }
  wake() { // first touch: make the maps
    if (this.dam) return; const o = { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4 }, [w, h] = this.px;
    this.dam = new THREE.WebGLRenderTarget(w, h, o); this.paint = new THREE.WebGLRenderTarget(w >> 1, h >> 1, o); this.wipe(this.dam); this.wipe(this.paint); this.mu.uDam.value = this.dam.texture; this.mu.uPnt.value = this.paint.texture; this.mu.uLive.value = 1;
  }
  copies() { const [w, h] = this.px, o = { depthBuffer: false }, rt = [new THREE.WebGLRenderTarget(w, h, o), new THREE.WebGLRenderTarget(w >> 1, h >> 1, o)]; copyTo(this.A.renderer, [this.dam, this.paint], rt); return rt; }
  hold() { if (TAKE && !TAKE.b.has(this)) TAKE.b.set(this, { stars: this.stars.map(q => q.clone()), wob: { wob: this.wob, wv: this.wv, wa: this.wa }, rot: this.root.rotation.clone(), rt: this.dam ? this.copies() : null }); }
  remip() { for (const paint of [0, 1]) this.op(0, [-1e5, -1e5], [-1e5, -1e5], 1, 0, { paint }); } // an empty stroke, so the small copies of the maps are made again
  clear() { this.hold(); this.stars.forEach(q => q.set(0, 0, 0, 0)); if (!this.dam) return; this.wipe(this.dam); this.wipe(this.paint); for (let i = SNAP.length - 1; i >= 0; i--) if (SNAP[i].body === this) drop(i); }
  dispose() { this.clear(); this.dam?.dispose(); this.paint?.dispose(); this.dam = null; }
  // p in wall millimetres -> millimetres on this thing's map
  local(p) { return [p[0] - MM_W / 2 - this.x0 * 1000, p[1] - MM_H / 2 + (WALL_Y - this.y0) * 1000]; }
  op(k, a, b, R, S, o = {}) {
    this.hold(); this.wake(); if (k === 3 && this.onGlass && !o.paint) return this.shatter(a, R * (S > .9 ? 1 : 1.3), S > .9); const T = tools(), u = T.u, A = this.local(a), B = this.local(b); if (k === 0 || k === 5) R = Math.max(R, this.W * 1000 / this.px[0] * .8); const m = R * (k === 6 ? 3 : 1.6) + (k === 0 ? 8 : 2);
    u.uDim.value.set(this.W * 1000, this.H * 1000); u.uA.value.set(...A); u.uB.value.set(...B); u.uR.value = R; u.uS.value = S; u.uSeed.value = o.seed ?? 1; u.uK.value = k; if (o.col) u.uC.value.set(...o.col, 1);
    u.uBox.value.set(Math.min(A[0], B[0]) - m, Math.min(A[1], B[1]) - m, Math.max(A[0], B[0]) + m, Math.max(A[1], B[1]) + m); T.q.material = T.mats[o.mode || 'max']; this.target(o.paint ? this.paint : this.dam, r => r.render(T.sc, T.cam));
  }
  skin(car) {
    const paint = car; this.root.traverse(m => {
      if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const old = m.material, glass = /glass/i.test(old.name || '') && !/back/i.test(old.name || ''); m.userData.glass = glass; this.meshes.push(m); let mat; const car = paint && (glass || this.name === 'van' || /paint/i.test(old.name || ''));
      if (car) { mat = new THREE.MeshPhysicalMaterial({ color: old.color, map: old.map, normalMap: old.normalMap, roughness: glass ? .12 : .55, metalness: 0, clearcoat: glass ? 1 : .42, clearcoatRoughness: .28, side: THREE.DoubleSide, transparent: glass, opacity: glass ? .55 : 1 }); if (old.map) old.map.anisotropy = 8; }
      else { mat = old.clone(); mat.onBeforeCompile = old.onBeforeCompile; mat.side = old.side; }
      const prev = car ? null : old.onBeforeCompile, key = (car ? 'car' : old.customProgramCacheKey?.() ?? '') + (glass ? '|glass' : '|body'); m.material = mat; const rest = { value: m.matrixWorld.clone() };
      mat.customProgramCacheKey = () => key; mat.onBeforeCompile = (sh, r) => { prev?.call(old, sh, r); patch(sh, { ...(glass ? this.gu : this.mu), uRest: rest }, car, glass); };
    });
  }
  // how far out the front stands at every point, read once from a flat render
  measure() {
    const { W, H } = this, k = Math.min(90, 460 / Math.max(W, H)), w = Math.max(24, Math.round(W * k)), h = Math.max(24, Math.round(H * k)), r = this.A.renderer, rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType }), z1 = this.box.max.z + .2, cam = new THREE.OrthographicCamera(0, W, H, 0, 0, z1 - this.box.min.z + .4); cam.position.set(this.x0, this.y0, z1); cam.updateMatrixWorld();
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float z; void main(){ vec4 p=modelMatrix*vec4(position,1.); z=p.z; gl_Position=projectionMatrix*viewMatrix*p; }', fragmentShader: 'varying float z; void main(){ gl_FragColor=vec4(z,1.,0.,1.); }' });
    const sc = new THREE.Scene(), par = this.root.parent; sc.overrideMaterial = m; sc.add(this.root); const c = new THREE.Color(), a = r.getClearAlpha(); r.getClearColor(c); r.setClearColor(0, 0); this.target(rt, r => { r.clear(); r.render(sc, cam); }); r.setClearColor(c, a); par.add(this.root);
    const b = new Float32Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, b); this.D = { w, h, b }; rt.dispose(); m.dispose(); this.A.renderer.resetState();
  }
  z(p) {
    const l = this.local(p), X = l[0] / 1000 / this.W, Y = l[1] / 1000 / this.H; if (this.flat !== undefined) return X < 0 || Y < 0 || X > 1 || Y > 1 ? null : this.flat * 1000; if (!this.D) this.measure(); const D = this.D, x = X * D.w - .5, y = Y * D.h - .5, i = Math.floor(x), j = Math.floor(y); if (i < -1 || j < -1 || i >= D.w || j >= D.h) return null;
    const f = (a, b) => { a = clamp(a, 0, D.w - 1); b = clamp(b, 0, D.h - 1); const o = (b * D.w + a) * 4; return D.b[o + 1] > .5 ? D.b[o] : null; }; const v = [f(i, j), f(i + 1, j), f(i, j + 1), f(i + 1, j + 1)], ok = v.filter(q => q !== null); if (!ok.length) return null; const mx = Math.max(...ok), u = v.map(q => q === null || q < mx - .25 ? mx : q), fx = x - i, fy = y - j; return ((u[0] * (1 - fx) + u[1] * fx) * (1 - fy) + (u[2] * (1 - fx) + u[3] * fx) * fy) * 1000;
  }
  // where a view ray meets the front (mm on the wall plane), or null
  pick(ray, toMM) { const o = ray.ray.origin, d = ray.ray.direction; if (d.z > -.05) return null; let z = this.flat ?? this.box.max.z, p = null; for (let i = 0; i < 8; i++) { const t = (z - o.z) / d.z; if (t < 0) return null; p = toMM(new THREE.Vector3().copy(o).addScaledVector(d, t)); if (this.flat !== undefined) break; const zz = this.z(p); if (zz === null) { if (this.lastZ === undefined) return null; z = this.lastZ; const t2 = (z - o.z) / d.z; return toMM(new THREE.Vector3().copy(o).addScaledVector(d, t2)); } z = zz / 1000; } this.lastZ = z; return p; }
  // colour of the surface where the ray hit, for the crumbs
  sample(hit) {
    this.onGlass = !!hit?.object?.userData.glass; if (this.onGlass) { this.chip = STUFF.glass.chip; return; }
    const t = hit?.object?.material?.map, im = t?.image; if (!im || !hit.uv) { this.chip = this.K.chip; return; } this.pics ||= new Map(); let P = this.pics.get(t); if (!P) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d', { willReadFrequently: true }); try { g.drawImage(im, 0, 0, 64, 64); P = g.getImageData(0, 0, 64, 64).data; } catch (e) { P = 0; } this.pics.set(t, P); }
    if (!P) return; if (t.matrixAutoUpdate) t.updateMatrix(); hit.uv.applyMatrix3(t.matrix); const f = x => ((x % 1) + 1) % 1, x = f(hit.uv.x) * 63 | 0, y = (t.flipY ? 1 - f(hit.uv.y) : f(hit.uv.y)) * 63 | 0, o = (y * 64 + x) * 4; this.chip = [P[o] / 255, P[o + 1] / 255, P[o + 2] / 255];
  }

  save() {
    this.hold(); this.wake(); const [w, h] = this.px, bytes = w * h * 5; while (SNAP.length && snapBytes + bytes > 150e6) drop(0); SNAP.push({ body: this, bytes, stars: this.stars.map(q => q.clone()), rt: this.copies() }); snapBytes += bytes;
  }
  undo() {
    let i = SNAP.length - 1; while (i >= 0 && SNAP[i].body !== this) i--; if (i < 0) return false; this.hold(); const r = this.A.renderer, s = SNAP[i]; [this.dam, this.paint].forEach((t, k) => r.copyTextureToTexture(s.rt[k].texture, t.texture)); s.stars.forEach((q, k) => this.stars[k].copy(q)); drop(i); this.remip(); return true;
  }
  // a knock makes things rattle
  jolt(p, f) { if (this.flat !== undefined) return; const w = clamp(.12 / Math.max(.15, this.W * this.H * (this.box.max.z - this.box.min.z + .1)), .004, .5) * f; this.wv = (this.wv || 0) + w; this.wa = Math.sign(p[0] - MM_W / 2 - (this.x0 + this.W / 2) * 1000) || 1; }
  update(dt) { if (!this.wv && !this.wob) return; this.wv += (-this.wob * 900 - this.wv * 9) * dt; this.wob += this.wv * dt; if (Math.abs(this.wob) < 2e-5 && Math.abs(this.wv) < 2e-3) this.wob = this.wv = 0; const h = this.home; this.root.rotation.set(h.r.x - this.wob * .5, h.r.y + this.wob * .35 * this.wa, h.r.z - this.wob * .12 * this.wa); }

  // what each tool does to things that are not the wall
  work(c, id) {
    const s = c.st, P = c.press, a = c.a, b = c.b, K = this.K, met = K.metal > .5, hard = met || this.stuff === 'stone' || this.stuff === 'concrete', line = (r, d, x = a, y = b, o) => this.op(0, x, y, r, d, { seed: s.sd ??= rnd(90), ...o }), tick = (k, gap, fn) => { s[k] = (s[k] ?? gap) + c.dt; if (s[k] >= gap) { s[k] = 0; fn(); } }, step = (k, gap, fn) => { s[k] = (s[k] ?? 0) + c.len; if (s[k] >= gap) { s[k] = 0; fn(); } };
    const R = c.size, soft = met ? 1 : 1.5, chip = (p, n, sp, f, x0, x1) => { for (let i = 0; i < n; i++) if (n > 1 || rnd() < .7) this.A.chipAt(p, sp, f, x0, x1, rnd() < .65 ? this.chip : K.chip); }, grey = this.chip.map(x => x * .4 + .42), pitch = met ? 1.25 : .85;
    switch (id) {
      case 'key': line(R, .50 * soft * Math.min(1.5, c.pow / 3.4) * P); step('n', 12, () => chip(b, 1, 3, .4, .002, .007)); c.loop('scratch_key', c.spd * 1.1, pitch + c.spd * .5); break;
      case 'knife': line(R, .74 * P * soft); c.loop('scratch_key', c.spd * .8, pitch * 1.3 + c.spd * .4); break;
      case 'coin': line(R * .7, .36 * P * soft); c.loop('scratch_key', c.spd * .8, pitch * .72 + c.spd * .3); break;
      case 'claws': c.nails.forEach((n, i) => line(1.4, .26 * soft, [a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], { seed: i + (s.sd ??= rnd(90)) })); c.loop('scratch_key', c.spd, pitch * 1.35); break;
      case 'scraper': this.op(1, a, b, R, .62 * P * soft, { seed: s.sd ??= rnd(90) }); step('n', 12, () => chip(b, 2, R, .5, .003, .012)); c.loop('scrape_metal', c.spd * 1.1, 1.05 + c.spd * .35); break;
      case 'brush': this.op(1, a, b, R, .34 * P * soft, { seed: s.sd ??= rnd(90) }); step('n', 20, () => chip(b, 1, R, .4, .002, .005)); c.loop('wire_brush', c.spd * 1.1, 1.1); break;
      case 'chisel': tick('t', .15, () => { const d = c.st.d2 = c.len > .2 ? c.dir : c.st.d2 || c.dir, n = [-d[1], d[0]]; this.op(3, b, b, R * 1.5, .35, { mode: 'add', seed: rnd(90) }); line(1.8, .85, [b[0] - n[0] * R, b[1] - n[1] * R], [b[0] + n[0] * R, b[1] + n[1] * R], { seed: rnd(90) }); c.kick(.5); this.jolt(b, .15); chip(b, 4, 8, 1, .004, .014); c.hit('chisel_tap', .8, met ? 1.2 : .8); }); break;
      case 'hammer': tick('t', .46, () => c.swing(() => { this.op(3, c.b, c.b, R * (met ? 1.7 : 1.2), .55, { mode: 'add', seed: rnd(90) }); if (!met) this.op(2, c.b, c.b, 16, .5, { mode: 'add', seed: rnd(90) }); c.kick(1); c.shake(5); this.jolt(c.b, 1); chip(c.b, 14, 26, 1.6, .004, .02); if (met) c.hit('metal_hit', 1); c.hit('hammer_wall', met ? .5 : 1, met ? 1.5 : 1); })); break;
      case 'sander': this.op(2, a, b, R, c.dt * .5 * c.pow * P * soft, { mode: 'add', seed: rnd(90) }); tick('d', .05, () => c.dust(c.edge(R), 1, .05, .2, grey)); break;
      case 'grinder': line(R * 1.3, 1); this.op(4, a, b, 12, hard ? .05 : .12, { mode: 'add' }); if (hard) for (let i = 0; i < (met ? 9 : 4); i++) c.spark(b, 1.2); else tick('sm', .06, () => c.smoke(b, 1)); step('n', 8, () => chip(b, 1, 4, 1.4, .002, .006)); break;
      case 'router': line(R * .45, .9); if (met) for (let i = 0; i < 3; i++) c.spark(b, .6); else step('n', 6, () => chip(b, 2, R * .4, 1, .002, .008)); break;
      case 'heat': this.op(4, a, b, R, c.dt * .45 * c.pow * (hard ? 1 : 1.8), { mode: 'add' }); s.hot = (s.hot || 0) + c.dt * (hard ? 1 : 2); tick('sm', .09, () => c.smoke(b, s.hot)); break;
      case 'laser': this.op(5, a, b, R, .70); this.op(7, a, b, R, 1, { mode: 'cut', paint: true }); if (!hard) this.op(4, a, b, R, .3, { mode: 'add' }); for (let i = 0; i < 4; i++) c.spark([b[0] + rnd(-R, R) * .6, b[1] + rnd(-R, R) * .6], .35); break;
      case 'jet': this.op(7, a, b, R * 1.2, c.dt * 5, { mode: 'cut', paint: true }); this.op(7, a, b, R * 1.2, c.dt * .6, { mode: 'cut' }); this.jolt(b, c.dt); for (let i = 0; i < 5; i++) c.spray(b); break;
      case 'acid': tick('t', .1, () => { const p = c.edge(24, 1), q = [p[0] + rnd(-4, 4), p[1] - rnd(20, 120)]; line(rnd(.5, 1) * R, rnd(.3, .62), p, q, { seed: rnd(90) }); c.spray(p, [.8, .85, .6]); }); break;
      case 'spray': this.op(6, a, b, R, clamp(c.dt * 9 + c.len / R * .4, 0, .9) * c.pow, { mode: 'over', paint: true, col: c.colour.map(x => x ** 2.2), seed: rnd(90) }); if (rnd() < .4) c.dust(b, 1, .05, .14, c.colour); break;
      case 'peel': if (!s.said) { s.said = 1; this.A.ui?.say(met ? 'factory paint, a nail gets nowhere. try the key' : 'nothing to peel here. try the key or the knife'); } line(.8, .2); break;
    }
  }
  bang(p, R, c) { this.op(3, p, p, R * 1.3, 1, { mode: 'add', seed: rnd(90) }); this.op(4, p, p, R * .9, .9, { mode: 'add' }); this.jolt(p, 2.5); for (let i = 0; i < 9; i++) { const t = rnd(6.28), l = R * rnd(.3, .9); this.op(0, p, [p[0] + Math.cos(t) * l, p[1] + Math.sin(t) * l], rnd(2, 5), .8, { seed: rnd(90) }); } }
}
function drop(i) { const s = SNAP.splice(i, 1)[0]; snapBytes -= s.bytes; if (!TAKE?.snap.includes(s)) s.rt.forEach(t => t.dispose()); }

// a star of cracks round every knock: long cracks running out, short ones joining them, crushed glass in the middle.
// gives back a tilt for the splinter you are on and how white it is (2: gone)
const GLASS = `uniform vec4 uStar[8];
vec3 stars(vec3 w,float on){ vec3 o=vec3(0.); float fw=max(length(fwidth(w.xy))*700.,.05);
  for(int i=0;i<8;i++){ vec4 s=uStar[i]; if(s.w==0.||abs(w.z-s.z)>.3) continue; float R=abs(s.w), sd=fract(s.x*71.3+s.y*39.7)*90.; vec2 q=(w.xy-s.xy)*1000.; float r=length(q); if(r>R*9.) continue;
    float N=13., a=atan(q.y,q.x)/6.28318*N; a+=(vnoise(q*.03+sd)-.5)*.5+(vnoise(q*.11+sd)-.5)*.12; float id=floor(a), c=0.;
    float lo=id+.62*(hash21(vec2(mod(id,N),sd))-.5), hi=id+1.+.62*(hash21(vec2(mod(id+1.,N),sd))-.5); float k0=id; if(a<lo){ hi=lo; k0=id-1.; lo=k0+.62*(hash21(vec2(mod(k0,N),sd))-.5); } else if(a>hi){ lo=hi; k0=id+1.; hi=k0+1.+.62*(hash21(vec2(mod(k0+1.,N),sd))-.5); }
    float l0=R*(2.+7.*pow(hash21(vec2(mod(k0,N),sd+3.)),1.6)), l1=R*(2.+7.*pow(hash21(vec2(mod(k0+1.,N),sd+3.)),1.6));
    float arc=6.28318/N*r, wd=.32+.5*exp(-r/R); float d0=(a-lo)*arc,d1=(hi-a)*arc; c=max(c,step(r,l0)*(1.-smoothstep(wd,wd+fw,d0))*min(1.,wd*1.6/fw)); c=max(c,step(r,l1)*(1.-smoothstep(wd,wd+fw,d1))*min(1.,wd*1.6/fw));
    float ring=0., in0=min(l0,l1); for(int j=0;j<5;j++){ float fj=float(j), rj=R*(.34+.42*fj+.16*fj*fj)*(.82+.36*hash21(vec2(mod(k0,N)+fj*17.,sd))); float mid=(a-.5*(lo+hi))*6.28318/N; float dd=abs(r*cos(mid)-rj); if(rj<in0&&hash21(vec2(mod(k0,N)*3.+fj,sd+9.))>.12*fj) c=max(c,(1.-smoothstep(wd*.8,wd*.8+fw,dd))*min(1.,wd*1.5/fw)); if(r*cos(mid)>rj) ring=fj+1.; }
    float fr=smoothstep(.5,.12,r/R+(vnoise(q*.25+sd)-.5)*.35)*(.55+.45*vnoise(q*.9)); c=max(c,fr);
    if(r<in0){ vec2 h=vec2(hash21(vec2(mod(k0,N),ring+sd)),hash21(vec2(ring*5.+sd,mod(k0,N)+2.)))-.5; o.xy+=h*.16*smoothstep(in0,0.,r); }
    if(s.w<0.&&r<R*(.75+.75*hash21(vec2(mod(k0,N),sd+21.)))*cos((a-.5*(lo+hi))*.3)) c=2.;
    o.z=max(o.z,c*on); }
  return o; }
`;

// the damage, added to whatever material the thing already has
function patch(sh, u, car, glass) {
  Object.assign(sh.uniforms, u);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD + 'float bDent;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWn=normalize(mat3(uRest)*objectNormal); vWp=(uRest*vec4(position,1.)).xyz; bDent=min(1.6,textureLod(uDam,dUv(vWp),2.).g)*step(.3,vWn.z)*uLive;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nif(bDent>.001){ mvPosition.xyz+=mat3(viewMatrix)*vec3(0.,0.,-bDent*uMk.w); gl_Position=projectionMatrix*mvPosition; }');
  const noise = sh.fragmentShader.includes('float vnoise(') ? '' : NOISE;
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD + noise + (glass ? GLASS : ''))
    .replace('#include <alphatest_fragment>', `vec2 bDu=dUv(vWp), bMm=vWp.xy*1000.; vec2 bTs=vec2(textureSize(uDam,0)); { vec2 m0=bDu*bTs; float cl=clamp(1.6-length(fwidth(m0)),0.,1.); bDu+=((vnoise2(m0*.9)-.5)*1.1+(vnoise2(m0*2.6+9.)-.5)*.5)/bTs*cl; }
      float bSide=smoothstep(.12,.34,vWn.z)*step(0.,bDu.x)*step(bDu.x,1.)*step(0.,bDu.y)*step(bDu.y,1.)*uLive; vec4 bDm=texture2D(uDam,bDu)*bSide, bPn=texture2D(uPnt,bDu)*bSide; bPn.rgb/=max(bPn.a,.004);
      float bFw=length(fwidth(bMm)), bNr=clamp(1.6-bFw*.6,0.,1.); vec3 bB=diffuseColor.rgb;
      float bDu0=(smoothstep(.95,.25,vWp.y+.22*fbm(bMm*.006))*.5+.25*smoothstep(.5,.8,fbm(bMm*.02)))*uOld; bB=mix(bB,vec3(.24,.22,.19),bDu0*.5); bB*=mix(1.,.94+.12*vnoise(bMm*.6)*bNr+.06*vnoise(bMm*2.3)*bNr,uOld);
      float bR=bDm.r+(vnoise(bMm*.55)-.5)*.10*step(.02,bDm.r)+(vnoise(bMm*2.)-.5)*.05*step(.02,bDm.r); float bSc=smoothstep(.03,.22,bR),bPr=smoothstep(.30,.33,bR),bMe=smoothstep(.60,.64,bR);
      float bFi=mix(vnoise(vec2(bMm.x*.08,bMm.y*2.2)),vnoise(vec2(bMm.x*1.1,bMm.y*.035)),uMk.z);
      bB=mix(bB,bB*1.35+.07,bSc*.7); vec3 bUn=uMa*(.85+.3*vnoise(bMm*.4))*mix(1.,.72+.5*bFi,uMk.z), bBa=uMb*(.8+.35*bFi);
      bB=mix(bB,bPn.rgb,bPn.a*(1.-bPr)); bB=mix(bB,bUn,bPr); float bRu=smoothstep(.52,.75,fbm(bMm*.05+5.))*smoothstep(.30,.36,bR)*(1.-smoothstep(.60,.72,bR))*uMk.y; bB=mix(bB,vec3(.24,.095,.035),bRu); bB=mix(bB,bBa,bMe);
      float bBn=smoothstep(.12,.9,bDm.a+(vnoise(bMm*.05)-.5)*.3*step(.02,bDm.a)); bB=mix(bB,vec3(.018,.015,.013)*(.6+vnoise(bMm*.3)),bBn); diffuseColor.rgb=bB; bMe*=1.-bBn;
      ${glass ? 'vec3 bGl=vec3(0.); if(uLive>.5){ bGl=stars(vWp,step(.2,abs(vWn.z))); if(bGl.z>1.5) discard; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.88,.87),bGl.z*.85); diffuseColor.a=max(diffuseColor.a,max(bGl.z*.95,max(bPr*.8,max(bSc*.55,bPn.a)))); }' : ''}
      #include <alphatest_fragment>`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(mix(min(1.,roughnessFactor+bDu0*.35),.85,max(bSc*.5,bPr)),mix(.92,.33,uMk.x),bMe); roughnessFactor=mix(roughnessFactor,.4,bPn.a*(1.-bPr)); roughnessFactor=mix(roughnessFactor,.95,bBn);')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor*(1.-max(bPr,max(bBn,bPn.a))),uMk.x,bMe);')
    .replace('#include <clearcoat_normal_fragment_begin>', `if(uLive>.5||uOld>0.){ vec2 px=1./bTs, e=px*3.; float g0=texture2D(uDam,bDu+vec2(e.x,0.)).g-texture2D(uDam,bDu-vec2(e.x,0.)).g, g1=texture2D(uDam,bDu+vec2(0.,e.y)).g-texture2D(uDam,bDu-vec2(0.,e.y)).g; vec2 dg=vec2(g0/(e.x*uBx.z*2.),g1/(e.y*uBx.w*2.))*uMk.w;
        float r0=texture2D(uDam,bDu+vec2(px.x,0.)).r-texture2D(uDam,bDu-vec2(px.x,0.)).r, r1=texture2D(uDam,bDu+vec2(0.,px.y)).r-texture2D(uDam,bDu-vec2(0.,px.y)).r; vec2 op=vec2(vnoise(bMm*.35+vec2(.4,0.))-vnoise(bMm*.35),vnoise(bMm*.35+vec2(0.,.4))-vnoise(bMm*.35))*.05*bNr*uOld;
        vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz); wn.xy+=(dg*2.2+vec2(r0,r1)*.7)*bSide+op; ${glass ? 'wn.xy+=bGl.xy*bSide;' : ''} normal=normalize((viewMatrix*vec4(normalize(wn),0.)).xyz); }\n` + (car ? '#ifdef USE_CLEARCOAT\n vec3 clearcoatNormal=normal;\n#endif' : '#include <clearcoat_normal_fragment_begin>'));
  if (car) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat*=(1.-max(bSc*.8,max(bPr,bBn)))*(1.-bDu0*.6);');
}
