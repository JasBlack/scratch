// Everything that comes off the wall: flakes that carry the piece of photo they were painted with, curled
// shavings, dust, smoke, water and sparks.
import * as THREE from 'three';
import { rnd, clamp, GROUND, MM_W } from './space.js';

const MAX = 1400, PUFF = 420, SPARK = 260;

function chipGeometry(kind) {
  // an irregular plate, slightly dished; kind 1 is a rolled shaving
  if (kind === 1) {
    const g = new THREE.PlaneGeometry(1, 1, 3, 12), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = p.getY(i) + .5, a = v * 5.2, r = .34 - v * .13; p.setXYZ(i, p.getX(i) * .8 + Math.sin(v * 9 + p.getX(i) * 5) * .03, -r * Math.sin(a), r * (1 - Math.cos(a)) - .2); }
    g.computeVertexNormals(); return g;
  }
  // a dished disc: the fragment shader breaks a different outline out of it for every flake
  const n = 14, R = 3, pos = [0, 0, .06], uv = [.5, .5], idx = [];
  for (let j = 1; j <= R; j++) for (let i = 0; i < n; i++) { const a = i / n * 6.283, r = j / R * .62, x = Math.cos(a) * r, y = Math.sin(a) * r; pos.push(x, y, .06 - .34 * x * x - .1 * y * y + .035 * Math.sin(x * 7 + y * 5)); uv.push(x + .5, y + .5); const c = 1 + (j - 1) * n + i, d = 1 + (j - 1) * n + (i + 1) % n; if (j === 1) idx.push(0, c, d); else idx.push(c - n, c, d, c - n, d, d - n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export class Debris {
  constructor(scene, layers, wallU) {
    this.group = new THREE.Group(); scene.add(this.group); this.kinds = [];
    for (let k = 0; k < 2; k++) {
      const g = chipGeometry(k), n = k ? 300 : MAX - 300;
      const o = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), c = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('iO', o); g.setAttribute('iC', c);
      const mat = new THREE.MeshStandardMaterial({ roughness: .75, side: THREE.DoubleSide });
      mat.onBeforeCompile = sh => {
        sh.uniforms.uPhotos = { value: layers.photo }; sh.uniforms.uSmall = layers.small;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iO; attribute vec3 iC; flat varying vec4 vO; flat varying vec3 vC; varying vec2 vL; flat varying float vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=iO; vC=iC; vL=position.xy; vS=fract(sin(iO.x*91.7+iO.y*47.3+float(gl_InstanceID)*.73)*4375.5);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uPhotos,uSmall; flat varying vec4 vO; flat varying vec3 vC; varying vec2 vL; flat varying float vS;\nfloat h1(float x){ return fract(sin(x*127.1)*43758.5); } float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float a=h1(i.x+i.y*57.),b=h1(i.x+1.+i.y*57.),c=h1(i.x+i.y*57.+57.),d=h1(i.x+i.y*57.+58.); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }\nfloat shard(vec2 p,float s){ float d=9.; for(int i=0;i<6;i++){ float k=float(i), a=(k+h1(s*31.+k)*.9)/6.*6.283, r=.20+.30*h1(s*17.+k*3.1); d=min(d,r-dot(p,vec2(cos(a),sin(a)))); } return d+(n2(p*9.+s*50.)-.5)*.09+(n2(p*31.+s*90.)-.5)*.03; }\nvec3 snap(vec3 c,vec2 uv,float slot){ return c.r+c.g+c.b<.004? texture(uSmall,vec3(uv,slot)).rgb : c; }')
          .replace('#include <map_fragment>', '%SH% vec3 cc=gl_FrontFacing&&vO.w>=0.? snap(texture(uPhotos,vec3(vO.xy+vL*vO.z*vec2(1.,1.6),vO.w)).rgb,vO.xy,vO.w) : vC; %RIM% diffuseColor.rgb=pow(cc,vec3(2.2));'.replace('%SH%', k ? 'float sd=1.;' : 'float sd=shard(vL,vS); if(sd<0.) discard;').replace('%RIM%', k ? '' : 'float rim=1.-smoothstep(.0,.075,sd+(n2(vL*14.+vS*9.)-.5)*.05); if(vO.w>=0.&&rim>.02){ float b=floor(rim*4.); if(b>0.) cc=texture(uSmall,vec3(vO.xy,mod(vO.w+b*(7.+floor(vS*40.)),float(textureSize(uSmall,0).z)))).rgb*(.95-.1*b); } if(!gl_FrontFacing) cc*=.78+.3*n2(vL*7.+vS*20.);'));
      };
      const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = false; if (!k) { const dm = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.customDepthMaterial = dm; } m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0;
      this.group.add(m); this.kinds.push({ m, n, o, c, next: 0, p: new Float32Array(n * 3), v: new Float32Array(n * 3), q: Array.from({ length: n }, () => new THREE.Quaternion()), w: new Float32Array(n * 3), s: new Float32Array(n), rest: new Uint8Array(n).fill(1), live: 0 });
    }
    // soft puffs
    const pg = this.pg = new THREE.BufferGeometry(); this.pp = new Float32Array(PUFF * 3); this.pc = new Float32Array(PUFF * 4); this.ps = new Float32Array(PUFF);
    pg.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); pg.setAttribute('c', new THREE.BufferAttribute(this.pc, 4)); pg.setAttribute('s', new THREE.BufferAttribute(this.ps, 1));
    this.puffs = Array.from({ length: PUFF }, () => ({ t: 1, life: 1, v: [0, 0, 0], s0: 0, s1: 0, a: 0, c: [1, 1, 1], g: 0 })); this.pn = 0;
    this.points = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uPx: { value: 1000 } },
      vertexShader: 'attribute vec4 c; attribute float s; uniform float uPx; varying vec4 vC; void main(){ vC=c; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=clamp(s*uPx/-m.z,0.,420.); }',
      fragmentShader: 'varying vec4 vC; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; float a=exp(-r*3.2)-.04; gl_FragColor=vec4(vC.rgb,vC.a*max(a,0.)); }' }));
    this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points);
    // sparks: short bright streaks
    const sg = this.sg = new THREE.BufferGeometry(); this.sp = new Float32Array(SPARK * 6); this.sc = new Float32Array(SPARK * 6);
    sg.setAttribute('position', new THREE.BufferAttribute(this.sp, 3)); sg.setAttribute('color', new THREE.BufferAttribute(this.sc, 3));
    this.sparks = Array.from({ length: SPARK }, () => ({ t: 1, life: 1, p: [0, -9, 0], v: [0, 0, 0] })); this.sn = 0;
    this.lines = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })); this.lines.frustumCulled = false; scene.add(this.lines);
    this.floor = GROUND; this._m = new THREE.Matrix4(); this._s = new THREE.Vector3(); this._p = new THREE.Vector3(); this._dq = new THREE.Quaternion(); this._ax = new THREE.Vector3();
  }

  // pos: world vector, size metres, slot/uv: the picture this flake carries
  chip(pos, vel, size, uv, slot, back, kind = 0) {
    const K = this.kinds[kind], i = K.next; K.next = (K.next + 1) % K.n; K.live = Math.max(K.live, i + 1); K.m.count = K.live;
    K.p.set([pos.x, pos.y, pos.z], i * 3); K.v.set(vel, i * 3); K.w.set([rnd(-14, 14), rnd(-14, 14), rnd(-9, 9)], i * 3); K.s[i] = size; K.rest[i] = 0;
    K.q[i].setFromEuler(new THREE.Euler(rnd(-.4, .4), rnd(-.4, .4), rnd(6.28))); K.o.setXYZW(i, uv[0], uv[1], size / (MM_W / 1000), slot); K.c.setXYZ(i, ...back); K.o.needsUpdate = K.c.needsUpdate = true;
  }
  puff(pos, vel, { s0 = .02, s1 = .12, life = 1.2, a = .3, c = [.8, .78, .74], g = 0 } = {}) { const p = this.puffs[this.pn], i = this.pn; this.pn = (this.pn + 1) % PUFF; Object.assign(p, { t: 0, life, v: vel, s0, s1, a, c, g }); this.pp.set([pos.x, pos.y, pos.z], i * 3); }
  spark(pos, vel, life = .5) { const s = this.sparks[this.sn]; this.sn = (this.sn + 1) % SPARK; s.t = 0; s.life = life * rnd(.5, 1.2); s.p = [pos.x, pos.y, pos.z]; s.v = vel; }

  update(dt) {
    for (const K of this.kinds) {
      let moved = false;
      for (let i = 0; i < K.live; i++) {
        if (K.rest[i]) { if (K.rest[i] === 1) continue; K.rest[i] = 1; }
        moved = true; const a = i * 3, s = K.s[i]; if (!K.rest[i]) {
          const drag = Math.exp(-dt * (1.1 + .012 / (s + .004))); K.v[a + 1] -= 9.81 * dt; K.v[a] *= drag; K.v[a + 1] *= Math.exp(-dt * .9); K.v[a + 2] *= drag;
          K.v[a] += rnd(-1, 1) * dt * 1.6; K.p[a] += K.v[a] * dt; K.p[a + 1] += K.v[a + 1] * dt; K.p[a + 2] += K.v[a + 2] * dt;
          if (K.p[a + 2] < s * .3 + .004) { K.p[a + 2] = s * .3 + .004; K.v[a + 2] = Math.abs(K.v[a + 2]) * .3; }
          this._ax.set(K.w[a], K.w[a + 1], K.w[a + 2]); const l = this._ax.length(); if (l > .01) { this._dq.setFromAxisAngle(this._ax.multiplyScalar(1 / l), l * dt); K.q[i].premultiply(this._dq); }
          const fy = this.floor + .002 + (i % 7) * .0006;
          if (K.p[a + 1] < fy + s * .1) {
            if (K.v[a + 1] < -.9) { K.v[a + 1] *= -rnd(.12, .32); K.v[a] += rnd(-.25, .25); K.v[a + 2] += rnd(-.1, .3); K.p[a + 1] = fy + s * .1; K.w[a] *= .5; }
            else { K.p[a + 1] = fy + (K === this.kinds[1] ? s * .2 : 0); K.q[i].setFromEuler(new THREE.Euler(-Math.PI / 2 * (rnd() < .5 ? 1 : -1) + rnd(-.16, .16), rnd(-.16, .16), rnd(6.28))); K.rest[i] = 2; }
          }
        }
        this._m.compose(this._p.set(K.p[a], K.p[a + 1], K.p[a + 2]), K.q[i], this._s.set(s, s, s)); K.m.setMatrixAt(i, this._m);
      }
      if (moved) K.m.instanceMatrix.needsUpdate = true;
    }
    let any = false;
    for (let i = 0; i < PUFF; i++) {
      const p = this.puffs[i], a = i * 3; if (p.t >= 1) { this.pc[i * 4 + 3] = 0; this.ps[i] = 0; continue; } any = true;
      p.t += dt / p.life; const d = Math.exp(-dt * 2.2); p.v[0] *= d; p.v[1] = p.v[1] * d - p.g * dt; p.v[2] *= d;
      this.pp[a] += p.v[0] * dt; this.pp[a + 1] += p.v[1] * dt; this.pp[a + 2] += p.v[2] * dt;
      this.ps[i] = p.s0 + (p.s1 - p.s0) * Math.sqrt(clamp(p.t, 0, 1)); this.pc.set([...p.c, p.a * (1 - p.t) * Math.min(1, p.t * 12)], i * 4);
    }
    if (any || this.hadPuffs) for (const k of ['position', 'c', 's']) this.pg.attributes[k].needsUpdate = true; this.hadPuffs = any; this.points.visible = any;
    let sp = false;
    for (let i = 0; i < SPARK; i++) {
      const s = this.sparks[i], o = i * 6; if (s.t >= 1) { this.sp.fill(-9, o, o + 6); continue; } sp = true; s.t += dt / s.life; s.v[1] -= 9.81 * dt;
      for (let k = 0; k < 3; k++) { s.p[k] += s.v[k] * dt; this.sp[o + k] = s.p[k]; this.sp[o + 3 + k] = s.p[k] - s.v[k] * .014; }
      if (s.p[1] < this.floor) { s.v[1] = Math.abs(s.v[1]) * .4; s.p[1] = this.floor; }
      const h = 1 - s.t; this.sc.set([4 * h + .4, 2.1 * h * h, .7 * h * h * h, .6 * h, .15 * h, 0], o);
    }
    this.lines.visible = sp; if (sp) { this.sg.attributes.position.needsUpdate = true; this.sg.attributes.color.needsUpdate = true; }
  }
  // everything in the air and on the ground, for a take
  snapshot() { const f = a => a.slice(); return { kinds: this.kinds.map(K => ({ next: K.next, live: K.live, p: f(K.p), v: f(K.v), w: f(K.w), s: f(K.s), rest: f(K.rest), q: K.q.map(q => q.clone()), o: f(K.o.array), c: f(K.c.array), m: f(K.m.instanceMatrix.array) })), puffs: this.puffs.map(p => ({ ...p, v: [...p.v] })), pn: this.pn, pp: f(this.pp), sparks: this.sparks.map(s => ({ ...s, p: [...s.p], v: [...s.v] })), sn: this.sn }; }
  restore(S) {
    S.kinds.forEach((s, i) => { const K = this.kinds[i]; for (const k of ['p', 'v', 'w', 's', 'rest']) K[k].set(s[k]); s.q.forEach((q, j) => K.q[j].copy(q)); K.next = s.next; K.live = K.m.count = s.live; for (const [a, b] of [[K.o, s.o], [K.c, s.c], [K.m.instanceMatrix, s.m]]) { a.array.set(b); a.needsUpdate = true; } });
    S.puffs.forEach((p, i) => Object.assign(this.puffs[i], p)); this.pn = S.pn; this.pp.set(S.pp); S.sparks.forEach((s, i) => Object.assign(this.sparks[i], s)); this.sn = S.sn; this.hadPuffs = true;
  }
  clear() { for (const K of this.kinds) { K.live = K.next = 0; K.m.count = 0; K.rest.fill(1); } for (const p of this.puffs) p.t = 1; for (const s of this.sparks) s.t = 1; }
}
