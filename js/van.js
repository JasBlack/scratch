// The parked van. Its street side takes damage too: clear coat, primer, bare metal, dents, burns and fresh paint,
// kept in one map projected flat onto that side.
import * as THREE from 'three';
import { NOISE } from './noise.glsl.js';
import { toWorld, toMM, rnd, clamp } from './space.js';

const X0 = 1.35, W = 5.6, H = 2.6; // the window of street side the map covers, metres
const VS = 'varying vec2 vP; uniform vec4 uBox; void main(){ vP=mix(uBox.xy,uBox.zw,position.xy+.5); gl_Position=vec4(vP/vec2(5600.,2600.)*2.-1.,0.,1.); }';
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

export class Van {
  constructor(A, root, size) {
    this.A = A; this.root = root; const w = size, h = size / 2, o = { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4 };
    this.dam = new THREE.WebGLRenderTarget(w, h, o); this.paint = new THREE.WebGLRenderTarget(w / 2, h / 2, o); this.back = [new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }), new THREE.WebGLRenderTarget(w / 2, h / 2, { depthBuffer: false })];
    this.u = { uA: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2() }, uR: { value: 1 }, uS: { value: 1 }, uSeed: { value: 0 }, uK: { value: 0 }, uC: { value: new THREE.Vector4() }, uBox: { value: new THREE.Vector4() } };
    this.sc = new THREE.Scene(); this.cam = new THREE.Camera(); const g = new THREE.PlaneGeometry(1, 1), mk = b => { const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.u, depthTest: false, depthWrite: false, transparent: true, ...b }); return m; };
    const C = THREE.CustomBlending, one = THREE.OneFactor; this.mats = { max: mk({ blending: C, blendEquation: THREE.MaxEquation, blendSrc: one, blendDst: one }), add: mk({ blending: C, blendSrc: one, blendDst: one }), over: mk({ blending: C, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: one, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }), cut: mk({ blending: C, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor }) };
    this.q = new THREE.Mesh(g, this.mats.max); this.q.frustumCulled = false; this.sc.add(this.q); this.clear(); this.skin(); this.measure();
  }
  // everything that repaints a target leaves three's state as it found it
  target(rt, fn) { const r = this.A.renderer, p = r.getRenderTarget(), ac = r.autoClear, tm = r.toneMapping; r.autoClear = false; r.setRenderTarget(rt); fn(r); r.setRenderTarget(p); r.autoClear = ac; r.toneMapping = tm; }
  clear() { const c = new THREE.Color(), r = this.A.renderer, a = r.getClearAlpha(); r.getClearColor(c); for (const t of [this.dam, this.paint]) this.target(t, r => { r.setClearColor(0, 0); r.clear(); }); r.setClearColor(c, a); this.saved = false; }
  op(k, a, b, R, S, o = {}) {
    const u = this.u, f = p => { const v = [p[0] - 960 - X0 * 1000, p[1] - 600 + 1320]; return v; }, A = f(a), B = f(b), m = R * (k === 6 ? 3 : 1.6) + (k === 0 ? 8 : 2); u.uA.value.set(...A); u.uB.value.set(...B); u.uR.value = R; u.uS.value = S; u.uSeed.value = o.seed ?? 1; u.uK.value = k; if (o.col) u.uC.value.set(...o.col, 1);
    u.uBox.value.set(Math.min(A[0], B[0]) - m, Math.min(A[1], B[1]) - m, Math.max(A[0], B[0]) + m, Math.max(A[1], B[1]) + m); this.q.material = this.mats[o.mode || 'max']; this.target(o.paint ? this.paint : this.dam, r => r.render(this.sc, this.cam)); this.used = true;
  }
  skin() {
    this.root.traverse(m => { if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const old = m.material, glass = /glass|wind/i.test(old.name || ''); const mat = m.material = new THREE.MeshPhysicalMaterial({ map: old.map, normalMap: old.normalMap, roughness: glass ? .12 : .55, metalness: 0, clearcoat: glass ? 1 : .42, clearcoatRoughness: .28, side: THREE.DoubleSide, transparent: glass, opacity: glass ? .55 : 1 }); if (old.map) old.map.anisotropy = 8; if (glass) return;
      mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uDam: { value: this.dam.texture }, uPnt: { value: this.paint.texture } }); const head = `varying vec3 vWp; varying vec3 vWn; uniform sampler2D uDam,uPnt; vec2 dUv(vec3 p){ return vec2((p.x-${X0})/${W.toFixed(2)},p.y/${H.toFixed(2)}); }\n`;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + head).replace('#include <begin_vertex>', `#include <begin_vertex>
          vWn=normalize(mat3(modelMatrix)*objectNormal); vec3 w0=(modelMatrix*vec4(position,1.)).xyz; float dnt=textureLod(uDam,dUv(w0),2.).g*step(.3,vWn.z); transformed+=normalize(inverse(mat3(modelMatrix))*vec3(0.,0.,-1.))*0.; vWp=w0; mvDent=dnt;`).replace('varying vec3 vWp;', 'varying vec3 vWp; float mvDent;').replace('#include <project_vertex>', 'vec4 mvPosition=modelViewMatrix*vec4(transformed,1.); mvPosition=viewMatrix*(inverse(viewMatrix)*mvPosition-vec4(0.,0.,mvDent*.030,0.)); gl_Position=projectionMatrix*mvPosition;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + head + NOISE)
          .replace('#include <map_fragment>', `#include <map_fragment>
            vec2 du=dUv(vWp), mm=vWp.xy*1000.; { vec2 ts=vec2(textureSize(uDam,0)); vec2 m0=du*ts; float cl=clamp(1.6-length(fwidth(m0)),0.,1.); du+=((vnoise2(m0*.9)-.5)*1.1+(vnoise2(m0*2.6+9.)-.5)*.5)/ts*cl; } float side=smoothstep(.25,.5,vWn.z)*step(0.,du.x)*step(du.x,1.); vec4 dm=texture2D(uDam,du)*side, pn=texture2D(uPnt,du); pn*=side; pn.rgb/=max(pn.a,.004);
            float fw=length(fwidth(mm)), nr=clamp(1.6-fw*.6,0.,1.); vec3 base=diffuseColor.rgb;
            // years of street: dust low down, hairline scratches, water marks
            float dust=smoothstep(.95,.25,vWp.y+.22*fbm(mm*.006))*.5+.25*smoothstep(.5,.8,fbm(mm*.02)); base=mix(base,vec3(.24,.22,.19),dust*.5); base*=.94+.12*vnoise(mm*.6)*nr+.06*vnoise(mm*2.3)*nr;
            float r=dm.r+(vnoise(mm*.55)-.5)*.10*step(.02,dm.r)+(vnoise(mm*2.)-.5)*.05*step(.02,dm.r); float scf=smoothstep(.03,.22,r),pri=smoothstep(.30,.33,r),met=smoothstep(.60,.64,r);
            base=mix(base,base*1.35+.07,scf*.7); vec3 primer=vec3(.36,.345,.33)*(.85+.3*vnoise(mm*.4)); vec3 bare=vec3(.60,.60,.61)*(.8+.35*vnoise(vec2(mm.x*.08,mm.y*2.2)));
            base=mix(base,pn.rgb,pn.a*(1.-pri)); base=mix(base,primer,pri); float rst=smoothstep(.52,.75,fbm(mm*.05+5.))*smoothstep(.30,.36,r)*(1.-smoothstep(.60,.72,r)); base=mix(base,vec3(.24,.095,.035),rst*.55); base=mix(base,bare,met);
            float bn=smoothstep(.12,.9,dm.a+(vnoise(mm*.05)-.5)*.3*step(.02,dm.a)); base=mix(base,vec3(.018,.015,.013)*(.6+vnoise(mm*.3)),bn); diffuseColor.rgb=base; met*=1.-bn;`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(roughness+dust*.35,.85,max(scf*.5,pri)),.33,met); roughnessFactor=mix(roughnessFactor,.4,pn.a*(1.-pri)); roughnessFactor=mix(roughnessFactor,.95,bn);')
          .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=met*.95;')
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            { vec2 px=vec2(1.)/vec2(textureSize(uDam,0)); vec2 e=px*3.; float g0=texture2D(uDam,du+vec2(e.x,0.)).g-texture2D(uDam,du-vec2(e.x,0.)).g, g1=texture2D(uDam,du+vec2(0.,e.y)).g-texture2D(uDam,du-vec2(0.,e.y)).g; vec2 dg=vec2(g0/(e.x*${(W * 2).toFixed(2)}),g1/(e.y*${(H * 2).toFixed(2)}))*.030;
              float r0=texture2D(uDam,du+vec2(px.x,0.)).r-texture2D(uDam,du-vec2(px.x,0.)).r, r1=texture2D(uDam,du+vec2(0.,px.y)).r-texture2D(uDam,du-vec2(0.,px.y)).r; vec2 peel=vec2(vnoise(mm*.35+vec2(.4,0.))-vnoise(mm*.35),vnoise(mm*.35+vec2(0.,.4))-vnoise(mm*.35))*.05*nr;
              vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz); wn.xy+=(dg*2.2+vec2(r0,r1)*.7+peel)*side; normal=normalize((viewMatrix*vec4(normalize(wn),0.)).xyz); }`)
          .replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\n vec3 clearcoatNormal=normal;\n#endif')
          .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat*=(1.-max(scf*.8,max(pri,bn)))*(1.-dust*.6);'); }; });
  }
  // how far out the side stands at every point, read once from a flat render
  measure() {
    const w = 448, h = 208, r = this.A.renderer, rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType }), cam = new THREE.OrthographicCamera(0, W, H, 0, 0, 8); cam.position.set(X0, 0, 6); cam.updateMatrixWorld(); const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float z; void main(){ vec4 p=modelMatrix*vec4(position,1.); z=p.z; gl_Position=projectionMatrix*viewMatrix*p; }', fragmentShader: 'varying float z; void main(){ gl_FragColor=vec4(z,1.,0.,1.); }' });
    const sc = new THREE.Scene(), par = this.root.parent; sc.overrideMaterial = m; sc.add(this.root); const c = new THREE.Color(), a = r.getClearAlpha(); r.getClearColor(c); r.setClearColor(0, 0); this.target(rt, r => { r.clear(); r.render(sc, cam); }); r.setClearColor(c, a); par.add(this.root);
    const b = new Float32Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, b); this.D = { w, h, b }; rt.dispose();
  }
  z(p) { const D = this.D, x = ((p[0] - 960) / 1000 - X0) / W * D.w - .5, y = ((p[1] - 600) / 1000 + 1.32) / H * D.h - .5, i = Math.floor(x), j = Math.floor(y); if (i < 0 || j < 0 || i >= D.w - 1 || j >= D.h - 1) return null; const f = (a, b) => { const o = (b * D.w + a) * 4; return D.b[o + 1] > .5 ? D.b[o] : null; }; const v = [f(i, j), f(i + 1, j), f(i, j + 1), f(i + 1, j + 1)], ok = v.filter(q => q !== null); if (!ok.length) return null; const mx = Math.max(...ok), u = v.map(q => q === null || q < mx - .25 ? mx : q), fx = x - i, fy = y - j; return ((u[0] * (1 - fx) + u[1] * fx) * (1 - fy) + (u[2] * (1 - fx) + u[3] * fx) * fy) * 1000; }
  // where a view ray meets the side (mm), or null
  pick(ray) { let z = 2.4, p = null; const o = ray.ray.origin, d = ray.ray.direction; if (d.z > -.05) return null; for (let i = 0; i < 6; i++) { const t = (z - o.z) / d.z; if (t < 0) return null; const v = new THREE.Vector3().copy(o).addScaledVector(d, t); p = toMM(v); const zz = this.z(p); if (zz === null) return i > 1 ? null : null; z = zz / 1000; } p.z = z * 1000; return p; }

  save() { const r = this.A.renderer; [[this.dam, 0], [this.paint, 1]].forEach(([t, i]) => { r.initRenderTarget(this.back[i]); r.copyTextureToTexture(t.texture, this.back[i].texture); }); this.saved = true; }
  undo() { if (!this.saved) return false; const r = this.A.renderer; [[this.dam, 0], [this.paint, 1]].forEach(([t, i]) => { r.copyTextureToTexture(this.back[i].texture, t.texture); r.initTexture(t.texture); }); this.op(0, [-1e4, -1e4], [-1e4, -1e4], 1, 0); this.saved = false; return true; }

  // what each tool does to sheet metal
  work(c, id) {
    const s = c.st, P = c.press, a = c.a, b = c.b, line = (r, d, x = a, y = b, o) => this.op(0, x, y, r, d, { seed: s.sd ??= rnd(90), ...o }), tick = (k, gap, fn) => { s[k] = (s[k] ?? gap) + c.dt; if (s[k] >= gap) { s[k] = 0; fn(); } }, step = (k, gap, fn) => { s[k] = (s[k] ?? 0) + c.len; if (s[k] >= gap) { s[k] = 0; fn(); } };
    const R = c.size, chip = (p, n, sp, f, x0, x1) => { for (let i = 0; i < n; i++) if (n > 1 || rnd() < .7) this.A.chipAt(p, sp, f, x0, x1, rnd() < .7 ? [.10, .27, .25] : [.55, .53, .5]); };
    switch (id) {
      case 'key': line(R * .55, .50 * Math.min(1.5, c.pow / 3.4) * P); step('n', 12, () => chip(b, 1, 3, .4, .002, .007)); c.loop('scratch_key', c.spd * 1.1, 1.25 + c.spd * .5); break;
      case 'knife': line(R * .7, .74 * P); c.loop('scratch_key', c.spd * .8, 1.6 + c.spd * .4); break;
      case 'coin': line(R * .5, .36 * P); c.loop('scratch_key', c.spd * .8, .9 + c.spd * .3); break;
      case 'claws': { const n = [-c.dir[1], c.dir[0]]; for (let i = 0; i < 4; i++) { const o = (i - 1.5) / 1.5 * R; line(1.4, .26, [a[0] + n[0] * o, a[1] + n[1] * o], [b[0] + n[0] * o, b[1] + n[1] * o], { seed: i + (s.sd ??= rnd(90)) }); } c.loop('scratch_key', c.spd, 1.7); break; }
      case 'scraper': this.op(1, a, b, R, .62 * P, { seed: s.sd ??= rnd(90) }); step('n', 12, () => chip(b, 2, R, .5, .003, .012)); c.loop('scrape_metal', c.spd * 1.1, 1.05 + c.spd * .35); break;
      case 'brush': this.op(1, a, b, R, .34 * P, { seed: s.sd ??= rnd(90) }); c.loop('wire_brush', c.spd * 1.1, 1.1); break;
      case 'chisel': tick('t', .15, () => { this.op(3, b, b, 20, .35, { mode: 'add', seed: rnd(90) }); line(2.2, .85, [b[0] - 9, b[1] - 3], [b[0] + 9, b[1] + 3], { seed: rnd(90) }); c.kick(.5); chip(b, 4, 8, 1, .004, .014); c.hit('chisel_tap', .8, 1.2); }); break;
      case 'hammer': tick('t', .46, () => c.swing(() => { this.op(3, c.b, c.b, R * 1.15, .55, { mode: 'add', seed: rnd(90) }); c.kick(1); c.shake(5); chip(c.b, 14, 26, 1.6, .004, .02); c.hit('metal_hit', 1); c.hit('hammer_wall', .5, 1.5); })); break;
      case 'sander': this.op(2, a, b, R, c.dt * .5 * c.pow * P, { mode: 'add', seed: rnd(90) }); tick('d', .05, () => c.dust(c.edge(R), 1, .05, .2, [.45, .55, .53])); break;
      case 'grinder': line(R * .8, 1); this.op(4, a, b, R * 3, .05, { mode: 'add' }); for (let i = 0; i < 9; i++) c.spark(b, 1.2); break;
      case 'router': line(R * .4, .9); for (let i = 0; i < 3; i++) c.spark(b, .6); break;
      case 'heat': this.op(4, a, b, R, c.dt * .45 * c.pow, { mode: 'add' }); s.hot = (s.hot || 0) + c.dt; tick('sm', .09, () => c.smoke(b, s.hot)); break;
      case 'laser': this.op(5, a, b, R, .70); this.op(7, a, b, R, 1, { mode: 'cut', paint: true }); for (let i = 0; i < 4; i++) c.spark([b[0] + rnd(-R, R) * .6, b[1] + rnd(-R, R) * .6], .35); break;
      case 'jet': this.op(7, a, b, R * 1.2, c.dt * 5, { mode: 'cut', paint: true }); this.op(7, a, b, R * 1.2, c.dt * .6, { mode: 'cut' }); for (let i = 0; i < 5; i++) c.spray(b); break;
      case 'acid': tick('t', .1, () => { const p = c.edge(24, 1), q = [p[0] + rnd(-4, 4), p[1] - rnd(20, 120)]; line(rnd(3, 8), rnd(.3, .62), p, q, { seed: rnd(90) }); c.spray(p, [.8, .85, .6]); }); break;
      case 'spray': this.op(6, a, b, R, clamp(c.dt * 9 + c.len / R * .4, 0, .9) * c.pow, { mode: 'over', paint: true, col: c.colour.map(x => x ** 2.2), seed: rnd(90) }); if (rnd() < .4) c.dust(b, 1, .05, .14, c.colour); break;
      case 'peel': if (!s.said) { s.said = 1; this.A.ui?.say('factory paint, a nail gets nowhere. try the key'); } line(.8, .2); break;
    }
  }
  bang(p, R, c) { this.op(3, p, p, R * 1.3, 1, { mode: 'add', seed: rnd(90) }); this.op(4, p, p, R * .9, .9, { mode: 'add' }); for (let i = 0; i < 9; i++) { const t = rnd(6.28), l = R * rnd(.3, .9); this.op(0, p, [p[0] + Math.cos(t) * l, p[1] + Math.sin(t) * l], rnd(2, 5), .8, { seed: rnd(90) }); } }
}
