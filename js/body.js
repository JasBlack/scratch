// Anything that is not the painted wall: vans, bins, doors, drums, an armchair, bare brick. The side that faces you
// takes damage, kept in two maps projected flat onto it (damage and fresh paint), so scratches, dents, burns and
// spray stay where they were made. The maps are only created when somebody touches the thing.
// js/stuff.js says what each part is made of and how that breaks, js/touch.js what every tool does to it.
import * as THREE from 'three';
import { NOISE } from './noise.glsl.js';
import { STUFF, SKIN, LOOK, HELP, madeOf } from './stuff.js';
import { touch, blast } from './touch.js';
import { MM_W, MM_H, WALL_Y, rnd, clamp } from './space.js';
export { STUFF };

const VS = 'varying vec2 vP; uniform vec4 uBox; uniform vec2 uDim; void main(){ vP=mix(uBox.xy,uBox.zw,position.xy+.5); gl_Position=vec4(vP/uDim*2.-1.,0.,1.); }';
// damage map: r how deep it is cut, g how far it is dented, b painted since it was last cut, a burnt
// uP: how much chips off beside a line, how much it wavers, how much of it is missing, how soft its edge is. uT: mm the stroke has run
const FS = `precision highp float; varying vec2 vP; uniform vec2 uA,uB; uniform float uR,uS,uSeed,uT,uN; uniform int uK; uniform vec4 uC,uP; ${NOISE}
float grain(){ return (fract(hash21(floor(vP*8.))+uN*.61803399)-.5)/255.; } // small amounts added every frame must not be rounded away
void main(){ vec2 ab=uB-uA; float L=max(length(ab),.001); vec2 d=L>.01?ab/L:vec2(1.,0.),n=vec2(-d.y,d.x); vec2 q=vP-uA; float tt=dot(q,d), t=clamp(tt,0.,L), dist=length(q-d*t), l=dot(q,n), al=uT+t;
  vec4 o=vec4(0.);
  if(uK==0){ float w=uR*(1.+uP.y*(vnoise(vec2(al*.05/uR+al*.02,uSeed))-.5)); float e=dist+(vnoise(vP*.9)-.5)*w*.35*uP.y; o.r=uS*clamp((w-e)/(w*uP.w),0.,1.)*(1.-.35*uP.y*vnoise(vec2(al*.12,uSeed+4.))); o.r*=mix(1.,smoothstep(uP.z-.12,uP.z+.12,vnoise(vec2(al*.09,uSeed+11.))*.6+vnoise(vec2(al*.6,uSeed+2.))*.4),step(.01,uP.z)); o.r=max(o.r,uS*.84*uP.x*step(e,w*2.6)*smoothstep(.55,.62,vnoise(vP*.35/max(1.,uR*.4)+uSeed))); }
  else if(uK==1){ float c=l*uP.y+vnoise(vec2(al*.02,uSeed))*2., id=floor(c); float r=hash21(vec2(id,uSeed)), on=smoothstep(uP.z,uP.z+.25,vnoise(vec2(al*(.02+.05*r)+id*9.,uSeed))); o.r=step(abs(l),uR)*(uP.x>.5?step(0.,tt)*step(tt,L-1e-4):step(dist,uR*1.02))*uS*on*(.3+.8*r)*(1.-pow(abs(fract(c)-.5)*2.,2.)); }
  else if(uK==2){ float f=1.-smoothstep(uP.w,1.,dist/uR); o.r=f*uS*mix(1.,(.4+1.1*vnoise(vP*.5+uSeed))*(.6+.8*vnoise(vP*.045+3.)),1.-uP.x)+grain()*step(.004,f); }
  else if(uK==3){ float x=length(vP-uA)/uR; o.g=uS*exp(-x*x*2.6); float a=atan(vP.y-uA.y,vP.x-uA.x); vec2 rp=vec2(cos(a),sin(a)); float rag=x+(vnoise(rp*2.1+uSeed)-.5)*.34+(vnoise(vP*.12+uSeed)-.5)*.16+(vnoise(vP*.5)-.5)*.05; o.r=.70*smoothstep(.17,.13,rag); o.r=max(o.r,.45*smoothstep(.26,.22,rag)); float ck=abs(vnoise(rp*3.4+uSeed*2.+x*.7)-.5)*x; o.r=max(o.r,.40*smoothstep(.010,.003,ck)*smoothstep(.75,.3,x)*step(.12,x)); o.r=max(o.r,.16*smoothstep(.5,.2,x)*vnoise(vP*.9)); }
  else if(uK==4){ float x=dist/uR+(vnoise(vP*.03)-.5)*.5; o.a=uS*(1.-smoothstep(.2,1.,x))+grain()*step(x,.97); }
  else if(uK==5){ float e=step(abs(l),uR)*step(-1.,tt)*step(tt,L+1.); o.r=e*uS*(.94+.06*sin(dot(vP,d)*1.6)); }
  else if(uK==6){ float x=dist/uR; float g=exp(-x*x*2.4); vec2 c=vP*.36+fract(uSeed*vec2(7.13,3.77)),h=hash22(floor(c)+uSeed); float sp=step(.955,hash21(floor(c)+uSeed+7.))*exp(-x*x*.6)*smoothstep(.12+.36*h.x,.05,length(fract(c)-.3-.4*h))*step(uP.x,.5); o=vec4(uC.rgb,clamp(g*uS+sp*.7,0.,1.)); }
  else if(uK==7){ o=vec4(0.,0.,0.,uS*(1.-smoothstep(.6,1.,dist/uR))); }
  else if(uK==8){ o=mix(vec4(1.),uC,uS*(1.-smoothstep(uP.w,1.,dist/uR))); }
  else if(uK==9){ float x=dist/uR; o.g=uS*exp(-x*x*2.6); }
  else if(uK==10){ float x=dist/uR, a=atan(q.y,q.x); vec2 rp=vec2(cos(a),sin(a)); float rag=x+(vnoise(rp*2.3+uSeed)-.5)*.62+(vnoise(vP*.16+uSeed)-.5)*.30+(vnoise(vP*.55)-.5)*.10; float f=vnoise(vP*.075+uSeed*3.)*.5+vnoise(vP*.22+uSeed)*.3; o.r=uS*smoothstep(1.,1.-uP.w,rag)*(.55+.75*f); }
  else if(uK==11){ float e=step(0.,tt)*step(tt,L-1e-4); o.r=uS*e*clamp((uR-abs(l+(vnoise(vec2(al*.06,uSeed))-.5)*uR*uP.y))/(uR*uP.w),0.,1.); }
  else if(uK==12){ float x=dist/uR; o.b=clamp(exp(-x*x*2.4)*uS,0.,1.); }
  else if(uK==13){ o.r=uS*(1.-smoothstep(.45,1.,dist/uR+(vnoise(vP*.05+uSeed)-.5)*.5)); }
  gl_FragColor=o; }`;

const black = (() => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; })();
const VARY = 'varying vec3 vWp,vWn,vLp; uniform sampler2D uDam,uPnt,uWet; uniform vec4 uBx; uniform vec4 uMk[3],uMd[3]; uniform vec3 uMa[3],uMb[3]; uniform float uOld,uLive,uQs; uniform mat4 uRest,uLoc; vec2 dUv(vec3 p){ return (p.xy-uBx.xy)/uBx.zw; }\n';
let brush = null; // one quad and one set of blend modes for everybody
function tools() {
  if (brush) return brush; const u = { uA: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2() }, uR: { value: 1 }, uS: { value: 1 }, uSeed: { value: 0 }, uT: { value: 0 }, uN: { value: 0 }, uK: { value: 0 }, uC: { value: new THREE.Vector4() }, uP: { value: new THREE.Vector4() }, uBox: { value: new THREE.Vector4() }, uDim: { value: new THREE.Vector2() } };
  const mk = b => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u, depthTest: false, depthWrite: false, transparent: true, ...b }), C = THREE.CustomBlending, one = THREE.OneFactor;
  const mats = { max: mk({ blending: C, blendEquation: THREE.MaxEquation, blendSrc: one, blendDst: one }), add: mk({ blending: C, blendSrc: one, blendDst: one }), over: mk({ blending: C, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: one, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }), cut: mk({ blending: C, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), mul: mk({ blending: C, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor }) };
  const sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mats.max); q.frustumCulled = false; sc.add(q); return brush = { u, mats, sc, q, cam: new THREE.Camera() };
}

// Undo. Every body that was touched has a second pair of maps with how it looked when the stroke began (`was`). When the
// next stroke begins, only the piece the last one changed is kept (a SNAP entry) and `was` catches up there.
const SNAP = [], CAP = 150e6, cap = b => b.A.quality.snap * 1e6 || CAP; let snapBytes = 0;
const copyTo = (r, a, b, from = null, to = null) => a.forEach((t, i) => { if (!t) return; r.initRenderTarget(b[i]); const k = i ? 2 : 1, g = b[i].texture.generateMipmaps; b[i].texture.generateMipmaps = false; r.copyTextureToTexture(t.texture, b[i].texture, from && new THREE.Box2(new THREE.Vector2(from[0] / k, from[1] / k), new THREE.Vector2(from[2] / k, from[3] / k)), to && new THREE.Vector2(to[0] / k, to[1] / k)); b[i].texture.generateMipmaps = g; });
const free = rt => rt?.forEach(t => t?.dispose()), grow = (r, b) => r ? [Math.min(r[0], b[0]), Math.min(r[1], b[1]), Math.max(r[2], b[2]), Math.max(r[3], b[3])] : b;
// a take: a thing is copied aside before it changes for the first time, and the undo copies it began with are kept
let TAKE = null; const LOOSE = ['wob', 'wv', 'wa', 'rise', 'dry', 'tick', 'n', 'soft', 'sprayed'], copyCuts = b => b.cuts.map(c => [...c]);
export const holdBodies = () => { for (const s of SNAP) s.body.seal(); TAKE = { b: new Map(), snap: [...SNAP] }; };
export function backBodies() {
  const K = TAKE; if (!K) return; TAKE = null; for (const s of SNAP) if (!K.snap.includes(s)) free(s.rt); SNAP.splice(0, SNAP.length, ...K.snap); snapBytes = SNAP.reduce((a, s) => a + s.bytes, 0);
  for (const [b, s] of K.b) { s.stars.forEach((q, i) => b.stars[i].copy(q)); Object.assign(b, s.wob); b.cuts = s.cuts; b.root.rotation.copy(s.rot); b.open = null; b.fresh = false; if (s.rt) { copyTo(b.A.renderer, s.rt, [b.dam, b.paint]); free(s.rt); } else if (b.dam) { b.wipe(b.dam); b.wipe(b.paint); } if (b.wet) { if (s.wet) { copyTo(b.A.renderer, [s.wet], [b.wet]); s.wet.dispose(); } else b.wipe(b.wet); } if (b.dam) b.remip(); }
}

export class Body {
  // o: { name, stuff, car, old (0..1 street dirt), flat (z of a flat face), box, turn (which way the model was turned to face you), density (px per metre) and max (px) if the usual won't do }
  constructor(A, root, o = {}) {
    this.A = A; this.root = root; this.name = o.name || 'thing'; this.made = part => madeOf(o.model || this.name, part, STUFF[o.stuff] ? o.stuff : 'metal'); this.flat = o.flat; this.wob = 0; this.rise = this.dry = this.tick = this.n = 0; this.cuts = []; this.turn = o.turn || 0;
    root.updateMatrixWorld(true); const b = o.box || new THREE.Box3().setFromObject(root); this.box = b; const e = o.box ? 0 : .02, x0 = b.min.x - e, y0 = b.min.y - e, W = b.max.x - b.min.x + e * 2, H = b.max.y - b.min.y + e * 2; Object.assign(this, { x0, y0, W, H });
    // small things are looked at from close by and get finer maps; big ones as fine as the memory allows
    const [D, M, big] = { light: [1100, 2048, 1.7e6], ultra: [2600, 4096, 9e6] }[A.qName] || [2200, 4096, 5e6], fine = A.quality.px || (o.car ? 8e6 : big), room = Math.sqrt(fine * (A.quality.px && o.car ? 2 : 1) / (W * H)), d = o.density ? Math.min(o.density, A.quality.px ? room : 1e9) : Math.min(D, (o.max || M) / Math.max(W, H), room); this.px = [W, H].map(q => Math.max(64, Math.min(o.max || M, Math.round(q * d / 8) * 8)));
    this.mu = { uDam: { value: black }, uPnt: { value: black }, uWet: { value: black }, uLive: { value: 0 }, uBx: { value: new THREE.Vector4(x0, y0, W, H) }, uOld: { value: o.old || 0 } }; this.stars = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0));
    this.kinds = []; this.meshes = []; this.skin(o.car); this.K = STUFF[this.kinds[0]]; this.stuff = this.kinds[0]; this.chip = this.K.chip; this.sph = b.getBoundingSphere(new THREE.Sphere()); this.home = { p: root.position.clone(), r: root.rotation.clone() };
  }
  // glass does not dent: a knock leaves a star of cracks, a hard one a hole. x, y, z in metres, reach in mm (below 0: a hole)
  shatter(p, R, hole) {
    const z = this.z(p); if (z === null) return; this.hold(); this.wake(); const G = this.stars, x = (p[0] - MM_W / 2) / 1000, y = WALL_Y + (p[1] - MM_H / 2) / 1000; let near = 0; for (const q of G) if (q.w && Math.hypot(q.x - x, q.y - y) * 1000 < R * .8) near++;
    if (hole || near) R = -R; const i = G.findIndex(q => !q.w); (i < 0 ? (G.push(G.shift()), G[G.length - 1]) : G[i]).set(x, y, z / 1000, R); for (let i = 0; i < 26; i++) this.A.chipAt(p, 18, 1.5, .003, .016, STUFF.glass.chip); this.A.sound?.hit('glass', R < 0 ? 1 : .7, R < 0 ? .85 : 1.15);
  }
  // everything that repaints a target leaves three's state as it found it
  target(rt, fn) { const r = this.A.renderer, p = r.getRenderTarget(), ac = r.autoClear, tm = r.toneMapping; r.autoClear = false; r.setRenderTarget(rt); fn(r); r.setRenderTarget(p); r.autoClear = ac; r.toneMapping = tm; }
  wipe(t) { const c = new THREE.Color(), r = this.A.renderer, a = r.getClearAlpha(); r.getClearColor(c); this.target(t, r => { r.setClearColor(0, 0); r.clear(); }); r.setClearColor(c, a); }
  wake() { // first touch: make the maps
    if (this.dam) return; const o = { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4 }, [w, h] = this.px;
    this.dam = new THREE.WebGLRenderTarget(w, h, o); this.paint = new THREE.WebGLRenderTarget(w >> 1, h >> 1, o); this.wipe(this.dam); this.wipe(this.paint); this.remip(); this.mu.uDam.value = this.dam.texture; this.mu.uPnt.value = this.paint.texture; this.mu.uLive.value = 1;
  }
  pair([w, h] = this.px) { const o = { depthBuffer: false }; return [new THREE.WebGLRenderTarget(w, h, o), new THREE.WebGLRenderTarget(w >> 1, h >> 1, o)]; }
  copies() { const rt = this.pair(); copyTo(this.A.renderer, [this.dam, this.paint], rt); return rt; }
  hold() { if (!TAKE || TAKE.b.has(this)) return; let wet = null; if (this.wet) { wet = new THREE.WebGLRenderTarget(this.wet.width, this.wet.height, { depthBuffer: false }); copyTo(this.A.renderer, [this.wet], [wet]); } TAKE.b.set(this, { stars: this.stars.map(q => q.clone()), wob: Object.fromEntries(LOOSE.map(k => [k, this[k]])), cuts: copyCuts(this), rot: this.root.rotation.clone(), rt: this.dam ? this.copies() : null, wet }); }
  remip() { for (const t of [this.dam, this.paint]) { t.texture.generateMipmaps = true; this.target(t, r => { const T = tools(); T.u.uBox.value.set(-9, -9, -9, -9); T.u.uDim.value.set(1, 1); T.q.material = T.mats.add; r.render(T.sc, T.cam); }); } this.stale = false; } // an empty stroke, so the small copies of the maps are made again
  clear() { this.hold(); this.stars.forEach(q => q.set(0, 0, 0, 0)); this.cuts = []; this.rise = this.dry = 0; if (!this.dam) return; this.wipe(this.dam); this.wipe(this.paint); if (this.wet) this.wipe(this.wet); this.remip(); this.open = null; this.fresh = false; for (let i = SNAP.length - 1; i >= 0; i--) if (SNAP[i].body === this) drop(i); }
  dispose() { this.clear(); this.dam?.dispose(); this.paint?.dispose(); this.wet?.dispose(); free(this.was); this.dam = this.was = this.wet = null; }
  // p in wall millimetres -> millimetres on this thing's map
  local(p) { return [p[0] - MM_W / 2 - this.x0 * 1000, p[1] - MM_H / 2 + (WALL_Y - this.y0) * 1000]; }
  // one mark: k the brush (see FS), a to b, R mm, S how much. o: seed, col, mode, paint (on the paint map), wet (on the wet map), p (uP), t (uT)
  op(k, a, b, R, S, o = {}) {
    this.hold(); this.wake(); const T = tools(), u = T.u, A = this.local(a), B = this.local(b), px = this.W * 1000 / this.px[0]; if (k === 0 || k === 5 || k === 11) { const r = px * 1.05; if (R < r) { if (this.flat !== undefined && k !== 5 && S < .6) S *= Math.max(.66, R / r); R = r; } } 
    // (a scratch on a big bare wall is thinner than its map can hold: it gets fainter instead of wider)
    const p = o.p || [0, 1, 0, .5], m = R * (k === 6 || k === 12 || k === 9 || k === 3 ? 2.2 : k === 0 ? 1.6 + 1.4 * p[0] : 1.6) + 2, w = this.W * 1000, h = this.H * 1000, bx = [Math.max(0, Math.min(A[0], B[0]) - m), Math.max(0, Math.min(A[1], B[1]) - m), Math.min(w, Math.max(A[0], B[0]) + m), Math.min(h, Math.max(A[1], B[1]) + m)]; if (bx[2] <= bx[0] || bx[3] <= bx[1]) return;
    u.uDim.value.set(w, h); u.uA.value.set(...A); u.uB.value.set(...B); u.uR.value = R; u.uS.value = S; u.uSeed.value = o.seed ?? 1; u.uT.value = o.t || 0; u.uN.value = this.n = (this.n + 1) % 987; u.uK.value = k; u.uP.value.set(...p); if (o.col) u.uC.value.set(o.col[0], o.col[1], o.col[2], o.col[3] ?? 1); u.uBox.value.set(...bx); T.q.material = T.mats[o.mode || 'max'];
    const rt = o.wet ? this.puddle() : o.paint ? this.paint : this.dam; if (!o.wet) { rt.texture.generateMipmaps = false; this.stale = true; const [W, H] = this.px, e = v => Math.max(0, v & ~7), f = (v, n) => Math.min(n, (v | 7) + 1), r = [e(bx[0] / w * W - 2), e(bx[1] / h * H - 2), f(bx[2] / w * W + 2, W), f(bx[3] / h * H + 2, H)]; if (this.open) this.open.rect = grow(this.open.rect, r); else this.fresh = false; }
    this.target(rt, r => r.render(T.sc, T.cam));
  }
  puddle() { if (!this.wet) { const [w, h] = this.px; this.wet = new THREE.WebGLRenderTarget(Math.max(8, w >> 3), Math.max(8, h >> 3), { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }); this.wipe(this.wet); } this.mu.uWet.value = this.wet.texture; return this.wet; }
  skin(car) {
    const inv = new THREE.Matrix4().makeRotationY(this.turn).multiply(this.root.matrixWorld.clone().invert()); let i = 0;
    this.root.traverse(m => {
      if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const old = m.material, made = m.userData.made = this.made(old.name || ''), glass = made.kinds[0] === 'glass'; this.meshes.push(m); let mat; const paint = car && (glass || /paint/i.test(old.name || '') || this.name === 'van');
      const Ks = made.kinds.map(k => { if (!this.kinds.includes(k)) this.kinds.push(k); return STUFF[k]; }), K = [Ks[0], Ks[1] || Ks[0], Ks[2] || Ks[0]]; m.userData.glass = Ks[0].look === 'glass'; m.userData.part = i++;
      if (paint) { mat = new THREE.MeshPhysicalMaterial({ color: old.color, map: old.map, normalMap: old.normalMap, roughness: glass ? .12 : .55, metalness: 0, clearcoat: glass ? 1 : .42, clearcoatRoughness: .28, side: THREE.DoubleSide, transparent: glass, opacity: glass ? .55 : 1 }); if (old.map) old.map.anisotropy = 8; }
      else { mat = old.clone(); mat.onBeforeCompile = old.onBeforeCompile; mat.side = old.side; }
      mat.name = old.name; if (!Ks[0].look) { m.material = mat; return; } const cloth = Ks[0].look === 'cloth'; if (cloth) { mat.metalness = 0; mat.normalScale?.setScalar(.75); }
      const prev = paint ? null : old.onBeforeCompile, how = { car: paint, glass, crt: made.kinds[0] === 'crt', inside: made.kinds[0] === 'inside', looks: Ks.map(k => k.look), rule: made.rule, rule2: made.rule2, grain: made.grain, thin: made.kinds[0] === 'linen' }, key = (paint ? 'car' : old.customProgramCacheKey?.() ?? '') + '|' + JSON.stringify(how); m.material = mat;
      const V = f => ({ value: K.map(f) }), u = { ...this.mu, uMa: V(k => new THREE.Vector3(...k.a)), uMb: V(k => new THREE.Vector3(...k.b)), uMk: V(k => new THREE.Vector4(...k.k)), uMd: V(k => new THREE.Vector4(k.deep, k.from, k.to, k.dent)), uRest: { value: m.matrixWorld.clone() }, uLoc: { value: inv.clone().multiply(m.matrixWorld) }, uQs: { value: cloth ? stretch(m) : 1 }, uStar: { value: this.stars } };
      mat.customProgramCacheKey = () => key; mat.onBeforeCompile = (sh, r) => { prev?.call(old, sh, r); patch(sh, u, how); };
    });
  }
  // how far out the front stands at every point, what it is made of there and its colour, read once from a flat render
  measure() {
    const { W, H } = this, k = Math.min(240, 512 / Math.max(W, H)), w = Math.max(24, Math.round(W * k)), h = Math.max(24, Math.round(H * k)), r = this.A.renderer, rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), z1 = this.box.max.z + .2, cam = new THREE.OrthographicCamera(0, W, H, 0, 0, z1 - this.box.min.z + .4); cam.position.set(this.x0, this.y0, z1); cam.updateMatrixWorld();
    const inv = new THREE.Matrix4().makeRotationY(this.turn).multiply(this.root.matrixWorld.clone().invert()), was = [], own = [], ov = [this.root.rotation.clone()];
    for (const m of this.meshes) {
      const { kinds, rule, rule2, grain } = m.userData.made, id = kinds.map(q => this.kinds.indexOf(q)), t = m.material.map, col = m.material.color || new THREE.Color(1, 1, 1); if (t?.matrixAutoUpdate) t.updateMatrix(); was.push(m.material);
      own.push(m.material = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uLoc: { value: inv.clone().multiply(m.matrixWorld) }, uM: { value: t || null }, uT: { value: t ? t.matrix : new THREE.Matrix3() }, uC: { value: col } }, vertexShader: 'varying float z; varying vec3 vL; varying vec2 vU; uniform mat4 uLoc; uniform mat3 uT; void main(){ vec4 p=modelMatrix*vec4(position,1.); z=p.z; vL=(uLoc*vec4(position,1.)).xyz; vU=(uT*vec3(uv,1.)).xy; gl_Position=projectionMatrix*viewMatrix*p; }',
        fragmentShader: `varying float z; varying vec3 vL; varying vec2 vU; uniform sampler2D uM; uniform vec3 uC; void main(){ vec3 p=vL; vec4 t=${t ? 'texture2D(uM,vU,1.)' : 'vec4(1.)'}; ${m.material.transparent ? '' : 'if(t.a<.35) discard;'} vec3 c=t.rgb*uC; float k=${rule ? `(${rule})?${id[1]}.:${rule2 ? `(${rule2})?${id[2]}.:` : ''}${id[0]}.` : id[0] + '.'}; bool g=${grain ? `(${grain})` : 'false'}; vec3 s=floor(pow(clamp(c,0.,1.),vec3(1./2.2))*255.); gl_FragColor=vec4(z,1.+k+(g?32.:0.),s.r+s.g*256.+s.b*65536.,1.); }` }));
    }
    const sc = new THREE.Scene(), par = this.root.parent; sc.add(this.root); const c = new THREE.Color(), a = r.getClearAlpha(); r.getClearColor(c); r.setClearColor(0, 0); this.target(rt, r => { r.clear(); r.render(sc, cam); }); r.setClearColor(c, a); par.add(this.root); this.meshes.forEach((m, i) => { m.material = was[i]; own[i].dispose(); });
    const b = new Float32Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, b); this.D = { w, h, b }; rt.dispose(); this.A.renderer.resetState();
  }
  z(p) {
    const l = this.local(p), X = l[0] / 1000 / this.W, Y = l[1] / 1000 / this.H; if (this.flat !== undefined) return X < 0 || Y < 0 || X > 1 || Y > 1 ? null : this.flat * 1000; if (!this.D) this.measure(); const D = this.D, x = X * D.w - .5, y = Y * D.h - .5, i = Math.floor(x), j = Math.floor(y); if (i < -1 || j < -1 || i >= D.w || j >= D.h) return null;
    const f = (a, b) => { a = clamp(a, 0, D.w - 1); b = clamp(b, 0, D.h - 1); const o = (b * D.w + a) * 4; return D.b[o + 1] > .5 ? D.b[o] : null; }; const v = [f(i, j), f(i + 1, j), f(i, j + 1), f(i + 1, j + 1)], ok = v.filter(q => q !== null); if (!ok.length) return null; const mx = Math.max(...ok), u = v.map(q => q === null || q < mx - .25 ? mx : q), fx = x - i, fy = y - j; return ((u[0] * (1 - fx) + u[1] * fx) * (1 - fy) + (u[2] * (1 - fx) + u[3] * fx) * fy) * 1000;
  }
  // what is under this point: sets K (the material), chip (its colour, for the crumbs) and grain (1: the wood runs the other way)
  under(p) {
    let at = null; if (this.flat === undefined) { if (!this.D) this.measure(); const D = this.D, l = this.local(p), x = clamp(Math.floor(l[0] / 1000 / this.W * D.w), 0, D.w - 1), y = clamp(Math.floor(l[1] / 1000 / this.H * D.h), 0, D.h - 1); for (let r = 0; r < 4 && at === null; r++) for (let j = -r; j <= r && at === null; j++) for (let i = -r; i <= r; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= D.w || Y >= D.h) continue; const o = (Y * D.w + X) * 4; if (D.b[o + 1] > .5) { at = o; break; } } if (at !== null) { const g = D.b[at + 1] - 1, c = D.b[at + 2]; this.stuff = this.kinds[g % 32]; this.K = STUFF[this.stuff]; this.grain = g >= 32 ? 1 : 0; this.chip = [c % 256 / 255, Math.floor(c / 256) % 256 / 255, Math.floor(c / 65536) / 255]; } }
    this.onGlass = this.K.look === 'glass'; if (this.onGlass) this.chip = this.K.chip; return this.K;
  }
  // where a view ray meets the front (mm on the wall plane), or null
  pick(ray, toMM) { const o = ray.ray.origin, d = ray.ray.direction; if (d.z > -.05) return null; let z = this.flat ?? this.box.max.z, p = null; for (let i = 0; i < 8; i++) { const t = (z - o.z) / d.z; if (t < 0) return null; p = toMM(new THREE.Vector3().copy(o).addScaledVector(d, t)); if (this.flat !== undefined) break; const zz = this.z(p); if (zz === null) { if (this.lastZ === undefined) return null; z = this.lastZ; const t2 = (z - o.z) / d.z; return toMM(new THREE.Vector3().copy(o).addScaledVector(d, t2)); } z = zz / 1000; } this.lastZ = z; return p; }
  sample(hit) { if (hit?.point) this.under([hit.point.x * 1000 + MM_W / 2, (hit.point.y - WALL_Y) * 1000 + MM_H / 2]); }

  // the last stroke is over: keep the piece it changed as it was before
  seal() { const e = this.open; this.open = null; if (!e?.rect || !this.was) return; const [x0, y0, x1, y1] = e.rect, w = x1 - x0, h = y1 - y0, r = this.A.renderer; e.rt = this.pair([w, h]); e.bytes = w * h * 5; copyTo(r, this.was, e.rt, e.rect, [0, 0]); copyTo(r, [this.dam, this.paint], this.was, e.rect, [x0, y0]); snapBytes += e.bytes; while (SNAP.length > 1 && snapBytes > cap(this)) drop(0); }
  save() { this.hold(); this.wake(); this.seal(); if (!this.was || !this.fresh) { this.was ||= this.pair(); copyTo(this.A.renderer, [this.dam, this.paint], this.was); this.fresh = true; } SNAP.push(this.open = { body: this, bytes: 0, rect: null, rt: null, stars: this.stars.map(q => q.clone()), cuts: copyCuts(this) }); }
  undo() {
    this.seal(); let i = SNAP.length - 1; while (i >= 0 && SNAP[i].body !== this) i--; if (i < 0) return false; this.hold(); const s = SNAP[i], r = this.A.renderer; if (s.rt) { const all = [0, 0, s.rect[2] - s.rect[0], s.rect[3] - s.rect[1]]; for (const to of [[this.dam, this.paint], this.was]) copyTo(r, s.rt, to, all, s.rect); } s.stars.forEach((q, k) => this.stars[k].copy(q)); this.cuts = s.cuts; if (this.rise) this.rise = 6; drop(i); this.remip(); return true;
  }
  // a knock makes things rattle, the light ones more
  jolt(p, f) { if (this.flat !== undefined) return; this.hold(); const w = clamp(.12 * (this.K.light || 1) / Math.max(.15, this.W * this.H * (this.box.max.z - this.box.min.z + .1)), .004, .5) * f; this.wv = (this.wv || 0) + w; this.wa = Math.sign(p[0] - MM_W / 2 - (this.x0 + this.W / 2) * 1000) || 1; }
  update(dt) {
    // soft things come back up slowly, wet ones dry
    if (this.rise > 0 || this.dry > 0) { this.hold(); this.tick += dt; if (this.tick > .1) { this.tick -= .1; const all = [[MM_W / 2 + (this.x0 + this.W / 2) * 1000, MM_H / 2 + (this.y0 + this.H / 2 - WALL_Y) * 1000]], R = Math.hypot(this.W, this.H) * 1000, p = [0, 0, 0, .98]; if (this.rise > 0) { this.rise -= .1; const [q, r] = this.soft || [all[0], R]; this.op(8, q, q, r * 1.8, 1, { mode: 'mul', col: [1, .955, 1, 1], p }); } if (this.dry > 0) { this.dry -= .1; this.op(8, all[0], all[0], R, 1, { mode: 'mul', wet: 1, col: [.972, 1, 1, 1], p }); if (this.dry <= 0) this.wipe(this.wet); } } }
    if (this.stale) this.remip();
    if (!this.wv && !this.wob) return; this.wv += (-this.wob * 900 - this.wv * 9) * dt; this.wob += this.wv * dt; if (Math.abs(this.wob) < 2e-5 && Math.abs(this.wv) < 2e-3) this.wob = this.wv = 0; const h = this.home; this.root.rotation.set(h.r.x - this.wob * .5, h.r.y + this.wob * .35 * this.wa, h.r.z - this.wob * .12 * this.wa);
  }
  work(c, id) { touch(this, c, id); }
  bang(p, R, c) { blast(this, p, R, c); }
}
function drop(i) { const s = SNAP.splice(i, 1)[0]; snapBytes -= s.bytes; if (s.body.open === s) s.body.open = null; if (!TAKE?.snap.includes(s)) free(s.rt); }
// millimetres of cloth in one unit of its texture, so the weave has its real size
function stretch(m) {
  const g = m.geometry, P = g.attributes.position, U = g.attributes.uv, I = g.index, n = I ? I.count : P.count, v = [0, 1, 2].map(() => new THREE.Vector3()), t = [0, 1, 2].map(() => new THREE.Vector2()), x = new THREE.Vector3(), y = new THREE.Vector3(); if (!U) return 1000; let a = 0, b = 0;
  for (let i = 0; i < n; i += 3) { for (let k = 0; k < 3; k++) { const j = I ? I.getX(i + k) : i + k; v[k].fromBufferAttribute(P, j).applyMatrix4(m.matrixWorld); t[k].fromBufferAttribute(U, j); } a += x.subVectors(v[1], v[0]).cross(y.subVectors(v[2], v[0])).length(); b += Math.abs((t[1].x - t[0].x) * (t[2].y - t[0].y) - (t[2].x - t[0].x) * (t[1].y - t[0].y)); } return Math.sqrt(a / Math.max(b, 1e-9)) * 1000;
}

// a star of cracks round every knock: long cracks running out, short ones joining them, crushed glass in the middle.
// gives back a tilt for the splinter you are on and how white it is (2: gone)
const GLASS = `uniform vec4 uStar[8];
vec3 stars(vec3 w,float on){ vec3 o=vec3(0.); float fw=max(length(fwidth(w.xy))*700.,.05);
  for(int i=0;i<8;i++){ vec4 s=uStar[i]; if(s.w==0.||abs(w.z-s.z)>.3) continue; float R=abs(s.w), sd=fract(s.x*71.3+s.y*39.7)*90.; vec2 q=(w.xy-s.xy)*1000.; float r=length(q); if(r>R*9.) continue;
    float N=13., a=atan(q.y,q.x)/6.28318*N; a+=(vnoise(q*.03+sd)-.5)*.5+(vnoise(q*.11+sd)-.5)*.12; float id=floor(a), c=0.;
    float lo=id+.62*(hash21(vec2(mod(id,N),sd))-.5), hi=id+1.+.62*(hash21(vec2(mod(id+1.,N),sd))-.5); float k0=id; if(a<lo){ hi=lo; k0=id-1.; lo=k0+.62*(hash21(vec2(mod(k0,N),sd))-.5); } else if(a>hi){ lo=hi; k0=id+1.; hi=k0+1.+.62*(hash21(vec2(mod(k0+1.,N),sd))-.5); }
    float l0=R*(2.+7.*pow(hash21(vec2(mod(k0,N),sd+3.)),1.6)), l1=R*(2.+7.*pow(hash21(vec2(mod(k0+1.,N),sd+3.)),1.6));
    float arc=6.28318/N*r, wd=WD+.5*exp(-r/R); float d0=(a-lo)*arc,d1=(hi-a)*arc; c=max(c,step(r,l0)*(1.-smoothstep(wd,wd+fw,d0))*min(1.,wd*1.6/fw)); c=max(c,step(r,l1)*(1.-smoothstep(wd,wd+fw,d1))*min(1.,wd*1.6/fw));
    float ring=0., in0=min(l0,l1); for(int j=0;j<5;j++){ float fj=float(j), rj=R*(.34+.42*fj+.16*fj*fj)*(.82+.36*hash21(vec2(mod(k0,N)+fj*17.,sd))); float mid=(a-.5*(lo+hi))*6.28318/N; float dd=abs(r*cos(mid)-rj); if(rj<in0&&hash21(vec2(mod(k0,N)*3.+fj,sd+9.))>.12*fj) c=max(c,(1.-smoothstep(wd*.8,wd*.8+fw,dd))*min(1.,wd*1.5/fw)); if(r*cos(mid)>rj) ring=fj+1.; }
    float fr=smoothstep(.5,.12,r/R+(vnoise(q*.25+sd)-.5)*.35)*(.55+.45*vnoise(q*.9)); c=max(c,fr);
    if(r<in0){ vec2 h=vec2(hash21(vec2(mod(k0,N),ring+sd)),hash21(vec2(ring*5.+sd,mod(k0,N)+2.)))-.5; o.xy+=h*.16*smoothstep(in0,0.,r); }
    c*=c<1.?1.:.45+.55*vnoise(q*.07+sd); // a crack only shines where it faces the light
    if(s.w<0.){ float ra=R*(.55+.95*hash21(vec2(mod(k0,N),sd+21.))), rb=R*(.55+.95*hash21(vec2(mod(k0+1.,N),sd+21.))), da=(hi-lo)*6.28318/N, t=(a-lo)*6.28318/N, h=ra*rb*sin(da)/max(.01,ra*sin(t)+rb*sin(da-t)); if(r<h) c=2.; else if(r<h+RIM*(.5+.9*hash21(vec2(mod(k0,N),sd+5.)))) c=max(c,1.2+.2*hash21(vec2(floor(r-h),k0+sd))); }
    o.z=max(o.z,c*on); }
  return o; }
`;

// the damage, added to whatever material the thing already has. how: which families of material, and the rule between them
function patch(sh, u, how) {
  Object.assign(sh.uniforms, u); const { car, looks, rule, rule2, grain, thin } = how, glass = looks[0] === 'glass', cloth = looks[0] === 'cloth';
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VARY + 'float bDent;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWn=normalize(mat3(uRest)*objectNormal); vWp=(uRest*vec4(position,1.)).xyz; vLp=(uLoc*vec4(position,1.)).xyz; bDent=min(1.6,textureLod(uDam,dUv(vWp),2.5).g)*uLive;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nif(bDent>.001){ mvPosition.xyz+=mat3(viewMatrix)*vec3(0.,0.,-bDent*uMd[0].w); gl_Position=projectionMatrix*mvPosition; }');
  const has = sh.fragmentShader.includes('float vnoise('), noise = has ? '' : NOISE, spot = has ? 'void main() {' : '#include <common>', look = looks[1] ? [...new Set(looks)].map(l => `if(${looks.map((k, i) => k === l ? `bK==${i}` : '').filter(Boolean).join('||')}) ${LOOK[l]}`).join('\n else ') : LOOK[looks[0]];
  sh.fragmentShader = sh.fragmentShader.replace(spot, () => (has ? '' : spot) + `\n${thin ? '#define THIN\n' : ''}` + VARY + noise + 'float bFwG=1.;\n' + HELP + (glass ? `#define WD ${how.crt || how.inside ? '.10' : '.24'}\n#define RIM ${how.crt || how.inside ? '4.5' : '.8'}\n` + GLASS : '') + `
#define bBurn(k,col) { float bq=k; bB=mix(bB,col*(.6+vnoise(bMm*.3)),bq); bRo=mix(bRo,.95,bq); bRk=max(bRk,bq); bMt*=1.-bq; bMk=max(bMk,bq); }
${cloth ? '#define bH(x) (.20*smoothstep(.50,.60,x)+.80*smoothstep(.68,1.,x))' : '#define bH(x) smoothstep(mD.y,mD.z,x)'}
// how deep the floor lies: cloth is thin with a cushion right behind it
vec4 bSoft(sampler2D s,vec2 u,vec2 ts){ vec2 p=u*ts-.5,i=floor(p),f=p-i; vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.+3.*f*f*(f-2.))/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3,a=w0+w1,b=w2+w3; vec2 g0=(i-.5+w1/a)/ts,g1=(i+1.5+w3/b)/ts; return (textureLod(s,g0,0.)*a.x+textureLod(s,vec2(g1.x,g0.y),0.)*b.x)*a.y+(textureLod(s,vec2(g0.x,g1.y),0.)*a.x+textureLod(s,g1,0.)*b.x)*b.y; } // no steps when a map pixel is bigger than a screen pixel
` + (has ? spot : ''))
    .replace('#include <alphatest_fragment>', `vec2 bU=dUv(vWp), bMm=vWp.xy*1000., bMq=bMm; vec2 bTs=vec2(textureSize(uDam,0)), bPx=uBx.zw*1000./bTs; float bFw=max(.02,.5*length(fwidth(bMm))+.5*length(vec2(dFdx(bMm.x),dFdy(bMm.y)))); bFwG=bFw; int bK=0; float bGr=0.; ${rule || grain ? `{ vec3 p=vLp, c=diffuseColor.rgb; ${rule ? `bK=(${rule})?1:${rule2 ? `(${rule2})?2:` : ''}0;` : ''} ${grain ? `bGr=(${grain})?1.:0.;` : ''} }` : ''}
      vec4 mK=uMk[bK], mD=uMd[bK]; vec3 mA=uMa[bK], mB=uMb[bK]; ${looks.includes('wood') ? "bGr=mix(mK.x,1.-mK.x,bGr);" : ''}
      float bFr=smoothstep(.12,.34,vWn.z), bSide=bFr*step(0.,bU.x)*step(bU.x,1.)*step(0.,bU.y)*step(bU.y,1.)*uLive; vec4 bDm=vec4(0.), bPn=vec4(0.); vec2 bGr2=vec2(0.), bGg=vec2(0.), bGa=vec2(0.), bGc=vec2(0.), bHg=vec2(0.), bVt=vec2(0.); float bWt=0., bDark=0., bSh=1., bNr=clamp(1.6-bFw*.6,0.,1.); vec3 bB=diffuseColor.rgb; if(uLive>.5&&vWn.z<-.05&&textureLod(uDam,bU,4.).g>.002) discard; // the inside of a thin wall must not poke out through a dent in it
      ${cloth ? 'vec2 bQ=\n#ifdef USE_MAP\n vMapUv*uQs;\n#else\n bMm;\n#endif\n' : 'const vec2 bQ=vec2(0.);'} vec2 bQg=vec2(0.); vec2 bQw=bQ;
      float bDu0=(smoothstep(.95,.25,vWp.y+.22*fbm(bMm*.006))*.5+.25*smoothstep(.5,.8,fbm(bMm*.02)))*uOld; bB=mix(bB,vec3(.24,.22,.19),bDu0*.5); bB*=mix(1.,.94+.12*vnoise(bMm*.6)*bNr+.06*vnoise(bMm*2.3)*bNr,uOld);
      if(bSide>0.){ vec3 bV=normalize(vWp-cameraPosition); bVt=clamp(bV.xy/max(-bV.z,.25),-2.2,2.2);
        // into the cut: follow the view ray down to its floor, so near lips hide what lies behind them
        if(mD.x>.3&&textureLod(uDam,bU,4.).r>.002){ vec2 st=bVt*mD.x/(uBx.zw*1000.); float t0=0.,t1=1.; for(int i=1;i<=12;i++){ float t=float(i)/12.; if(bH(textureLod(uDam,bU+st*t,0.).r)<=t){ t1=t; break; } t0=t; } for(int i=0;i<4;i++){ float t=.5*(t0+t1); if(bH(textureLod(uDam,bU+st*t,0.).r)<=t) t1=t; else t0=t; } bU+=st*t1; bMm+=bVt*mD.x*t1; }
        vec4 raw=texture2D(uDam,bU); bDm=mix(raw,bSoft(uDam,bU,bTs),clamp(1.6-bFw/bPx.x,0.,1.))*bSide; bPn=mix(texture2D(uPnt,bU),bSoft(uPnt,bU,bTs*.5),clamp(1.6-bFw/bPx.x*.5,0.,1.))*bSide; bPn.rgb/=max(bPn.a,.004); bWt=texture2D(uWet,bU).r*bSide;
        if(max(raw.r,raw.a)>.001||textureLod(uDam,bU,2.).r>.001){ vec2 e=vec2(max(1.,bFw/bPx.x))/bTs; vec4 x1=textureLod(uDam,bU+vec2(e.x,0.),0.),x0=textureLod(uDam,bU-vec2(e.x,0.),0.),y1=textureLod(uDam,bU+vec2(0.,e.y),0.),y0=textureLod(uDam,bU-vec2(0.,e.y),0.); vec2 mm=2.*e*uBx.zw*1000.; bGr2=vec2(bH(x1.r)-bH(x0.r),bH(y1.r)-bH(y0.r))*mD.x/mm*bSide; bGa=vec2(x1.a-x0.a,y1.a-y0.a)/mm*bSide; bGc=vec2(x1.r-x0.r,y1.r-y0.r)/mm;
          // light: less of it reaches the floor of a narrow cut, and the sun only comes in from one side
          float dp=bH(bDm.r), av=bH(textureLod(uDam,bU,2.5).r)*.5+bH(textureLod(uDam,bU,4.).r)*.5; bDark=clamp((dp-av)*1.15+dp*.22,0.,.86)*smoothstep(.4,2.5,mD.x);
          #if NUM_DIR_LIGHTS > 0
            { vec3 l=(vec4(directionalLights[0].direction,0.)*viewMatrix).xyz; vec2 lt=clamp(l.xy/max(l.z,.12),-4.,4.)*mD.x/(uBx.zw*1000.); float s=0.; if(dp>.03) for(int i=1;i<=7;i++){ float t=float(i)/7.*dp; s=max(s,smoothstep(.02,.16,(dp-t)-bH(textureLod(uDam,bU+lt*t,0.).r))); } bSh=1.-s; }
          #endif
        } }
      float r=bDm.r, bu=bDm.a+(vnoise(bMm*.085+5.)*.65+vnoise(bMm*.23)*.35-.5)*.26*smoothstep(.02,.20,bDm.a), bRo=.85,bRk=0.,bMt=0.,bMk=0.,bSheen=0.,bSoak=-1.,bGlz=0.,bWv=1.;
      ${looks.map((l, i) => SKIN[how.crt ? 'crt' : l] ? `if(bK==${i}) ${SKIN[how.crt ? 'crt' : l]}` : '').join('\n')}
      ${cloth ? '' : 'if(max(r,bu)>.004)'} { ${look} }
      bHg+=bGr2*(${looks.includes('coat') ? '1.6' : '1.'});
      // paint lies over everything it was sprayed on, and is gone where something cut or burnt it since
      float bPv=bPn.a*mix(1.,smoothstep(.35,.62,bDm.b),max(smoothstep(.02,.07,bDm.r),smoothstep(.12,.42,bDm.a))); if(bPv>.002){ if(bSoak>=0.){ bPv=smoothstep(bSoak,bSoak+.62,bPv)*.93; bB=mix(bB,bPn.rgb*(.62+.30*clamp(dot(bB,vec3(1.6)),0.,1.))*bWv,bPv); bRk=max(bRk,bPv); bRo=mix(bRo,.95,bPv); } else { bB=mix(bB,bPn.rgb,bPv); bRo=mix(bRo,.42,bPv); bRk=max(bRk,bPv); } bMk=max(bMk,bPv); bMt*=1.-bPv; bSheen*=1.-.5*bPv; }
      if(bWt>.01){ float w=smoothstep(.04,.5,bWt+(vnoise(bMm*.12)-.5)*.2*step(.03,bWt)); if(bSoak>=0.||${looks.map((l, i) => `(bK==${i}&&${/wood|stone|card/.test(l)})`).join('||')}){ bB*=mix(1.,.42,w); bB=mix(vec3(dot(bB,vec3(.33))),bB,1.+.25*w); bRo=mix(mix(roughness,bRo,bRk),bSoak>.05?.72:.58,w); bRk=max(bRk,w); bSheen*=1.-w; } else { vec2 wp=bMm*vec2(1.,.86)+(vnoise2(bMm*.22)-.5)*2.2; vec3 v=bVor(wp*.16), v2=bVor(wp*.42+7.); float q1=.16+.22*fract(v.z*17.), q2=.18+.22*fract(v2.z*17.), d1=(1.-smoothstep(q1*.82,q1,v.x))*step(.5,v.z), d2=(1.-smoothstep(q2*.75,q2,v2.x))*step(.45,v2.z)*(1.-d1), dr=w*max(d1,d2); bHg-=(v.yz*d1/q1+v2.yz*d2/q2)*.75*w; bB*=1.+.25*(d1+d2)*w; bRo=mix(mix(roughness,bRo,bRk),.08,max(dr,w*.6)); bRk=max(bRk,w); bB*=1.-.18*w; } }
      if(uMd[0].w>0.&&bDm.g>.01&&${looks.map((l, i) => `(bK==${i}&&${/film|card/.test(l)}||uMk[0].w>.5&&${l === 'coat'})`).join('||')}){ vec3 v=bVor(bMm*.045+vnoise2(bMm*.02)); float k=smoothstep(.03,.35,bDm.g); bHg+=(vec2(fract(v.z*7.1),fract(v.z*13.7))-.5)*1.3*k*smoothstep(.0,.12,v.y)+bNg(bMm*.09)*k*.5; } // thin sheet folds into flat pieces
      diffuseColor.rgb=bB;
      ${glass ? `vec3 bGl=vec3(0.); if(uLive>.5){ bGl=stars(vWp,step(.2,abs(vWn.z))); if(bGl.z>1.5) ${how.inside ? '{ vec2 q=bMm; float fo=fbm(q*.045+3.), tr=smoothstep(.50,.52,fo+(vnoise(q*.5)-.5)*.05), dt=length(vec2(fract(q.x*1.1)-.5,fract(q.y*1.1+.5*mod(floor(q.x*1.1),2.))-.5)); vec3 mask=vec3(1.3,1.22,1.08)*(.45+.9*vnoise(q*.06+9.))*mix(.55,1.,smoothstep(.22,.32,dt)); diffuseColor.rgb=mix(mask,vec3(.004),tr); bHg+=bNg(q*.05)*1.6*(1.-tr); bRo=mix(.5,1.,tr); bRk=1.; bMk=1.; bMt=.4*(1.-tr); } bGl*=0.;' : 'discard;'} diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.88,.87),min(1.,bGl.z)*${how.crt ? '.55' : '.85'}); if(bGl.z>1.1){ diffuseColor.rgb=mix(vec3(.035,.05,.046),vec3(.36,.42,.40),smoothstep(1.2,1.4,bGl.z)*smoothstep(.35,.8,vnoise(bMm*vec2(.5,.8)))); bRo=.12; bRk=1.; diffuseColor.a=1.; bGl.xy+=(vnoise2(bMm*.5)-.5)*.9; } diffuseColor.a=max(diffuseColor.a,max(bGl.z*.95,max(bGlz,max(smoothstep(.12,.9,bu),bPv)))); }` : ''}
      #include <alphatest_fragment>`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor=mix(${cloth ? 'max(roughnessFactor,mK.w)' : 'min(1.,roughnessFactor+bDu0*.35)'},bRo,bRk);${glass ? ' roughnessFactor=mix(roughnessFactor,.6,bGl.z<1.?bGl.z:0.);' : ''}`)
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor,bMt,bMk);')
    .replace('#include <clearcoat_normal_fragment_begin>', `if(uLive>.5||uOld>0.){ vec2 op=vec2(vnoise(bMm*.35+vec2(.4,0.))-vnoise(bMm*.35),vnoise(bMm*.35+vec2(0.,.4))-vnoise(bMm*.35))*.05*bNr*uOld;
        if(uLive>.5&&bSide>0.){ vec2 e=vec2(max(5.,3./bPx.x))/bTs; bGg=vec2(textureLod(uDam,bU+vec2(e.x,0.),2.5).g-textureLod(uDam,bU-vec2(e.x,0.),2.5).g,textureLod(uDam,bU+vec2(0.,e.y),2.5).g-textureLod(uDam,bU-vec2(0.,e.y),2.5).g)/(2.*e*uBx.zw)*mD.w*2.2; } vec2 bT=bHg*bFr+op;
        normal=bBump(-vViewPosition,normal,bMq,bT,faceDirection); if(dot(bGg,bGg)>1e-7){ vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz); wn.xy+=bGg*bSide; normal=normalize((viewMatrix*vec4(normalize(wn),0.)).xyz); }
        ${cloth ? 'normal=bBump(-vViewPosition,normal,bQw,bQg,faceDirection);' : ''} ${glass ? '{ vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz); wn.xy+=bGl.xy*bSide; normal=normalize((viewMatrix*vec4(normalize(wn),0.)).xyz); }' : ''} }\n` + (car ? '#ifdef USE_CLEARCOAT\n vec3 clearcoatNormal=normal;\n#endif' : '#include <clearcoat_normal_fragment_begin>'))
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n { float s=bSh*(1.-bDark*.55); reflectedLight.directDiffuse*=s; reflectedLight.directSpecular*=s; reflectedLight.indirectDiffuse*=1.-bDark; reflectedLight.indirectSpecular*=1.-bDark; ${cloth ? 'float f=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.6); reflectedLight.directDiffuse*=1.+f*bSheen*1.6; reflectedLight.indirectDiffuse*=1.+f*bSheen*2.2; reflectedLight.directSpecular*=.25; reflectedLight.indirectSpecular*=.35;' : ''} }`);
  if (car) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat*=(1.-max(bRk,smoothstep(.05,.4,bDm.a)))*(1.-bDu0*.6);');
}
