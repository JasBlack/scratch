// Sculptures: a solid body of marble under a hundred coats of paint that the tools cut into in 3D.
// Cuts live in small bricks (16 voxels a side, 14 of its own and a border) that are only made where a tool went, all in one
// texture shared by every sculpture. A coarse copy on the processor tells the hand where the surface is, without waiting for the card.
import * as THREE from 'three';
import { MODE } from './sim.js';
import { clamp } from './space.js';
import { FIELD, COPY_V, COPY_F, LEFT_F, OP_V, OP_F, MARK_F } from './carve.glsl.js';
import { solidMaterial, solidShadow } from './marble.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), B = 14, C = 16; // a brick's own voxels, and with its border
const SIZES = { light: { vox: 2, grid: [16, 32, 8], undo: 4 }, high: { vox: 1.25, grid: [32, 32, 8], undo: 4 }, ultra: { vox: 1, grid: [32, 32, 14], undo: 6 } };
// how well each tool gets into stone, against how it does in paint
const STONE = { hammer: 1, chisel: .95, router: 1, grinder: 1, banger: 1.3, sander: 1, key: .3, coin: .25, knife: .3, claws: .15, scraper: .22, brush: .3, jet: .12 };
const GONE = new Set([0, 1, 3, 4, 6, 7, 10, 11, 2]); // passes that take material away

export class Bricks { // the store on the card
  constructor(A) {
    const gl = this.gl = A.sim.gl; this.A = A; const S = SIZES[A.qName] || SIZES.high; this.vox = S.vox; this.K = Math.min(8, gl.getParameter(gl.MAX_COLOR_ATTACHMENTS), gl.getParameter(gl.MAX_DRAW_BUFFERS)) >= 8 ? 8 : 4;
    this.none = this.tex3(gl.R8, [1, 1, 1]); this.none2 = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.none2); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, 1, 1); // stand-ins: every sampler needs something of its kind
    this.main = this.store(S.grid); this.spare = this.store([S.grid[0], S.grid[1], S.undo]); this.was = this.tex3(gl.R16F, S.grid.map(x => x * C)); this.wasF = this.fbos(this.was, S.grid[2] * C);
    const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); this.ib = gl.createBuffer(); this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); for (const i of [1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, (i - 1) * 12); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
    const K = this.K; this.pCopy = this.program(COPY_V, COPY_F(K, 16)); this.pCopy8 = this.program(COPY_V, COPY_F(K, 8)); this.pOp = this.program(OP_V, OP_F(K)); this.pMark = this.program(OP_V, MARK_F(K)); this.pLeft = this.program(COPY_V, LEFT_F);
    this.fill(this.main.paint, this.main.paintF, 8); this.fill(this.main.skin, this.main.skinF, 8);
  }
  store(grid) { const gl = this.gl, n = grid[0] * grid[1] * grid[2], free = []; for (let i = n - 1; i >= 0; i--) free.push(i); const o = { grid, n, free, cut: this.tex3(gl.R16F, grid.map(x => x * C)), paint: this.tex3(gl.RGBA8, grid.map(x => x * 8)), skin: this.tex3(gl.RGBA8, grid.map(x => x * 8)) }; o.cutF = this.fbos(o.cut, grid[2] * C); o.paintF = this.fbos(o.paint, grid[2] * 8); o.skinF = this.fbos(o.skin, grid[2] * 8); return o; }
  tex3(f, [w, h, d], filt = this.gl.LINEAR) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, 1, f, w, h, d); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, filt); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE); return t; }
  fbos(t, depth) { const gl = this.gl, K = this.K, r = []; for (let z = 0; z < depth; z += K) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); const l = []; for (let i = 0; i < K; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, t, 0, z + i); l.push(gl.COLOR_ATTACHMENT0 + i); } gl.drawBuffers(l); r.push(f); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); return r; }
  program(vs, fs) {
    const gl = this.gl, mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }, v = mk(gl.VERTEX_SHADER, vs), f = mk(gl.FRAGMENT_SHADER, fs), p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); ['a', 'iDst', 'iSrc'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('carve shader: ' + gl.getShaderInfoLog(v) + gl.getShaderInfoLog(f) + gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = [gl.getUniformLocation(p, a.name), a.type]; } return { p, u };
  }
  use(P, vals) {
    const gl = this.gl; gl.useProgram(P.p); gl.bindVertexArray(this.vao); let unit = 0;
    for (const k in vals) { const e = P.u[k]; if (!e) continue; const [l, t] = e, v = vals[k] ?? (t === gl.SAMPLER_3D ? this.none : this.none2);
      if (t === gl.SAMPLER_3D || t === gl.UNSIGNED_INT_SAMPLER_3D || t === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(t === gl.SAMPLER_2D ? gl.TEXTURE_2D : gl.TEXTURE_3D, v); gl.bindSampler?.(unit, null); gl.uniform1i(l, unit++); }
      else if (t === gl.FLOAT) gl.uniform1f(l, v); else if (t === gl.INT) gl.uniform1i(l, v); else if (t === gl.FLOAT_VEC2) gl.uniform2f(l, ...v); else if (t === gl.FLOAT_VEC3) v.isVector3 ? gl.uniform3f(l, v.x, v.y, v.z) : gl.uniform3f(l, ...v); else gl.uniform4f(l, ...v); }
  }
  begin() { const gl = this.gl; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.colorMask(true, true, true, true); }
  at(i, g) { return [i % g[0], Math.floor(i / g[0]) % g[1], Math.floor(i / g[0] / g[1])]; }
  // draw bricks: list of [brick, other three numbers]; one draw for each row of bricks and each part of them
  draw(P, fb, grid, S, list) {
    const gl = this.gl, rows = new Map(), n = S / this.K; for (const [i, s] of list) { const d = this.at(i, grid); (rows.get(d[2]) || rows.set(d[2], []).get(d[2])).push(...d, ...s); }
    gl.viewport(0, 0, grid[0] * S, grid[1] * S); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); for (const [z, a] of rows) { gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STREAM_DRAW); for (let k = 0; k < n; k++) { gl.bindFramebuffer(gl.FRAMEBUFFER, fb[z * n + k]); gl.uniform1i(P.u.uPart[0], k); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, a.length / 6); } }
  }
  copy(from, to, S, list, gridTo, gridFrom, fill) { if (!list.length) return; const P = S === 16 ? this.pCopy : this.pCopy8; this.use(P, { uFrom: from, uGrid: [gridTo[0], gridTo[1]], uFill: fill || [0, 0, 0, 0] }); this.draw(P, to, gridTo, S, list.map(([a, b]) => [a, fill ? [0, 0, 0] : this.at(b, gridFrom)])); }
  fill(t, f, S) { const gl = this.gl; gl.colorMask(true, true, true, true); gl.disable(gl.SCISSOR_TEST); for (const b of f) { gl.bindFramebuffer(gl.FRAMEBUFFER, b); for (let i = 0; i < this.K; i++) gl.clearBufferfv(gl.COLOR, i, [0, 0, 0, 0]); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
  // everything of a brick from one store to the other
  move(from, to, list) { this.copy(from.cut, to.cutF, 16, list, to.grid, from.grid); this.copy(from.paint, to.paintF, 8, list, to.grid, from.grid); this.copy(from.skin, to.skinF, 8, list, to.grid, from.grid); }
}

// three only knows textures it made itself, so ours are handed over by hand
const lend = (A, tex) => { const t = new THREE.Data3DTexture(null, 1, 1, 1); A.renderer.properties.get(t).__webglTexture = tex; t.dispose = () => {}; return t; };

export class Solid {
  constructor(A, d) {
    this.vol = true; this.A = A; this.name = d.name; this.d = d; this.K = { chip: [.86, .85, .82], metal: 0 }; this.chip = this.K.chip; this.bricks = A.bricks ||= new Bricks(A); const k = this.bricks, gl = this.gl = k.gl; this.vox = k.vox;
    this.box = V(d.nx, d.ny, d.nz).multiplyScalar(d.vox); this.lo = this.box.clone().multiplyScalar(-.5); this.r = this.box.length() / 2;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    this.tD = k.tex3(gl.R16F, [d.nx, d.ny, d.nz]); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, d.nx, d.ny, d.nz, gl.RED, gl.HALF_FLOAT, d.half);
    this.g = [this.box.x, this.box.y, this.box.z].map(x => Math.ceil(x / (B * this.vox))); this.tI = k.tex3(gl.RGBA8UI, this.g, gl.NEAREST); this.idx = new Uint8Array(this.g[0] * this.g[1] * this.g[2] * 4); this.map = new Int32Array(this.idx.length / 4).fill(-1); this.upload(); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    // the coarse copy
    this.c = [d.cnx, d.cny, d.cnz]; this.D = d.cpu; this.cut = null; this.cutWas = null; this.boxes = []; this.dirty = new Set(); this.marked = new Set(); this.undoList = []; this.stroke = null; this.take = null; this.wetUntil = 0;
    this.T = .55; this.N = 100; this.o = [0, 0]; this.p = V(0, 0, 0); this.n = V(0, 0, 1); this.x = V(1, 0, 0); this.y = V(0, 1, 0);
    const u = this.u = { uD0: { value: lend(A, this.tD) }, uCut: { value: lend(A, k.main.cut) }, uIdx: { value: lend(A, this.tI) }, uPaint: { value: lend(A, k.main.paint) }, uSkin: { value: lend(A, k.main.skin) }, uLo: { value: this.lo }, uBox: { value: this.box }, uAtl: { value: V(...k.main.grid).multiplyScalar(C) }, uVox: { value: this.vox }, uN: { value: 100 }, uT: { value: .55 }, uVoxD: { value: d.vox }, uMix: { value: new THREE.Vector2() } };
    this.root = new THREE.Group(); const m = this.mesh = new THREE.Mesh(new THREE.BoxGeometry(this.box.x, this.box.y, this.box.z), solidMaterial(A, u)); m.scale.setScalar(.001); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = solidShadow(A, u); m.userData.solid = this; this.root.add(m); this.spin = 0; this.turn = 0; this.bob = 0; this.rest = 0; A.renderer.resetState();
  }
  // new paint: how many coats and how thick
  coats(N, T) { T *= .42; /* thinner than on the wall, or the marble would be out of reach */ this.N = N; this.T = T; const keep = Math.min(N, this.A.mine?.length || 0), n = N - keep; (this.u.uMix ||= { value: new THREE.Vector2() }).value.set(n ? Math.round(n * (this.part || 0)) % n : 0, keep); this.u.uN.value = N; this.u.uT.value = T; }

  // ── where things are ──
  field(a, p) { const [nx, ny, nz] = this.c, v = this.d.cvox, x = clamp((p.x + nx * v / 2) / v - .5, 0, nx - 1.001), y = clamp((p.y + ny * v / 2) / v - .5, 0, ny - 1.001), z = clamp((p.z + nz * v / 2) / v - .5, 0, nz - 1.001), i = x | 0, j = y | 0, k = z | 0, f = x - i, g = y - j, h = z - k, o = (k * ny + j) * nx + i, sy = nx, sz = nx * ny;
    return ((a[o] * (1 - f) + a[o + 1] * f) * (1 - g) + (a[o + sy] * (1 - f) + a[o + sy + 1] * f) * g) * (1 - h) + ((a[o + sz] * (1 - f) + a[o + sz + 1] * f) * (1 - g) + (a[o + sz + sy] * (1 - f) + a[o + sz + sy + 1] * f) * g) * h; }
  dist(p, was) { const c = was ? this.cutWas : this.cut, d = this.field(this.D, p); return c ? Math.max(d, this.field(c, p)) : d; }
  normal(p, e = 9, was = true) { const q = V(), g = V(); for (const k of ['x', 'y', 'z']) { q.copy(p); q[k] += e; const a = this.dist(q, was); q[k] -= 2 * e; g[k] = a - this.dist(q, was); } return g.lengthSq() < 1e-9 ? V(0, 0, 1) : g.normalize(); }
  // first point of the surface along a ray, all in mm of the sculpture
  trace(o, d, was) { let t0 = 0, t1 = 1e9; for (const k of ['x', 'y', 'z']) { const h = this.box[k] / 2, a = (-h - o[k]) / d[k], b = (h - o[k]) / d[k]; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } if (t0 > t1) return null; const p = V(); let t = t0, near = 1e9, nt = 0; for (let i = 0; i < 160 && t < t1; i++) { p.copy(o).addScaledVector(d, t); const f = this.dist(p, was); if (f < .12) return { p, t, hit: true }; if (f < near) { near = f; nt = t; } t += Math.max(f * .9, .4); } return { p: p.copy(o).addScaledVector(d, nt), t: nt, hit: false, near }; }
  local(ray) { this.root.updateMatrixWorld(true); const M = this.mesh.matrixWorld.clone().invert(); return [ray.origin.clone().applyMatrix4(M), ray.direction.clone().transformDirection(M)]; }
  hit(ray) { const [o, d] = this.local(ray), r = this.trace(o, d); return r?.hit ? { ...r, distance: r.t / 1000, body: this } : null; }
  // while the tool is down it stays on the shape: past the edge it holds on to the nearest point
  pick3(ray) { const [o, d] = this.local(ray), r = this.trace(o, d, true); if (!r) return this.want || null; if (r.hit) return r.p; if (r.near > 60) return this.want || null; return this.snap(r.p, null, 6); }
  snap(p, n, k = 4) { const q = p.clone(); for (let i = 0; i < k; i++) { const f = this.dist(q, true); if (Math.abs(f) < .05) break; q.addScaledVector(n || this.normal(q, 4), -clamp(f, -14, 14) * (n ? .8 : .95)); } return q; }
  // the flat map round the tool: 2D points of the tools (mm) laid on the surface at p
  chart(p, xy, cam) { this.p.copy(p); this.o = [...xy]; this.n.copy(this.normal(p, 11)); const M = new THREE.Matrix3().setFromMatrix4(this.mesh.matrixWorld.clone().invert()), back = V(0, 0, 1).transformDirection(cam.matrixWorld).applyMatrix3(M).normalize(), up = V(0, 1, 0).transformDirection(cam.matrixWorld).applyMatrix3(M).normalize(); if (back.dot(this.n) < -.9) back.addScaledVector(up, .5).normalize(); up.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(back, this.n)); this.y.copy(up).addScaledVector(this.n, -up.dot(this.n)).normalize(); this.x.crossVectors(this.y, this.n); }
  coat(k) { const { x, y } = this.u.uMix.value, n = this.N - y; return k < n ? (k + x) % n : k; } // which coat of the wall's list this is
  frame(f) { if (!f) return { p: this.p.clone(), n: this.n.clone(), x: this.x.clone(), y: this.y.clone(), o: [...this.o] }; for (const k of ['p', 'n', 'x', 'y']) this[k].copy(f[k]); this.o = [...f.o]; }
  lay(q, z = 0) { return this.p.clone().addScaledVector(this.x, q[0] - this.o[0]).addScaledVector(this.y, q[1] - this.o[1]).addScaledVector(this.n, z); }
  world(p) { return p.clone().applyMatrix4(this.mesh.matrixWorld); }
  dirWorld(v) { return v.clone().transformDirection(this.mesh.matrixWorld); }
  // [height, coat] like the wall's, at a 2D point
  at(x, y) { const p = this.snap(this.lay([x, y]), this.n), d = Math.max(0, -this.field(this.D, p)); return [this.N * this.T, d > this.N * this.T ? -1 : Math.max(.03, this.N - .06 - d / this.T)]; }
  uv(q) { const p = this.lay(q), n = this.normal(p, 9), a = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)], m = Math.max(...a), s = m === a[2] ? [p.x * Math.sign(n.z), p.y] : m === a[0] ? [-p.z * Math.sign(n.x), p.y] : [p.x, -p.z * Math.sign(n.y)]; return [s[0] / 1150 + .5, s[1] / 719 + .5]; }

  // ── the store ──
  upload() { const gl = this.gl; gl.bindTexture(gl.TEXTURE_3D, this.tI); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, ...this.g, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, this.idx); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); this.stale = false; }
  put(g, i) { this.map[g] = i; if (i >= 0) this.idx.set([...this.bricks.at(i, this.bricks.main.grid), 1], g * 4); else this.idx.set([0, 0, 0, i === -2 ? 2 : 0], g * 4); this.stale = true; }
  cell(g) { return [g % this.g[0], Math.floor(g / this.g[0]) % this.g[1], Math.floor(g / this.g[0] / this.g[1])]; }
  free(g) { const i = this.map[g]; if (i >= 0) this.bricks.main.free.push(i); this.marked.delete(g); this.dirty.delete(g); this.put(g, -1); }
  // before a brick changes for the first time in a stroke (and in a take) it is copied aside
  keep(gs) { for (const H of [this.stroke, this.take]) { if (!H) continue; const k = this.bricks, list = []; for (const g of gs) { if (H.has.has(g)) continue; const i = this.map[g]; if (i < 0) { H.has.set(g, i); continue; } let s = k.spare.free.pop(); while (s === undefined && this.forget()) s = k.spare.free.pop(); if (s === undefined) { H.lost = true; H.has.set(g, i === -2 ? -2 : -1); continue; } H.has.set(g, [s, this.marked.has(g)]); list.push([s, i]); } if (list.length) k.move(k.main, k.spare, list); } }
  forget() { for (const s of this.A.solids || [this]) { const o = s.undoList.find(u => u !== s.stroke); if (o) { s.undoList.splice(s.undoList.indexOf(o), 1); s.drop(o); return true; } } return false; }
  drop(H) { for (const v of H.has.values()) if (Array.isArray(v)) this.bricks.spare.free.push(v[0]); H.has.clear(); }
  bring(H) { const k = this.bricks, list = []; this.sync(); for (const [g, v] of H.has) { if (!Array.isArray(v)) { this.free(g); if (v === -2) this.put(g, -2); continue; } let i = this.map[g]; if (i < 0) { i = k.main.free.pop(); if (i === undefined) continue; this.put(g, i); } list.push([i, v[0]]); if (v[1]) this.marked.add(g); else this.marked.delete(g); } if (list.length) { k.begin(); k.move(k.spare, k.main, list); k.copy(k.main.cut, k.wasF, 16, list.map(l => [l[0], l[0]]), k.main.grid, k.main.grid); } this.upload(); for (const [b, a] of H.cpu) { this.block(b, (o, i, n) => { this.cut.set(a.subarray(i, i + n), o); this.cutWas.set(a.subarray(i, i + n), o); }); } this.boxes = []; this.touched = true; }

  // ── passes: a cut is measured from the surface as it was when the pass began ──
  newPass() { this.sync(); }
  sync() { const k = this.bricks; if (this.dirty.size) { k.begin(); const l = [...this.dirty].map(g => this.map[g]).filter(i => i >= 0).map(i => [i, i]); k.copy(k.main.cut, k.wasF, 16, l, k.main.grid, k.main.grid); this.dirty.clear(); this.touched = true; } if (this.boxes.length) { const [nx, ny] = this.c; for (const [x0, y0, z0, x1, y1, z1] of this.boxes) for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) { const o = (z * ny + y) * nx; this.cutWas.set(this.cut.subarray(o + x0, o + x1 + 1), o + x0); } this.boxes = []; } }
  op(o) {
    const k = this.bricks, gl = this.gl, v = this.vox, mode = o.mode; if (mode === MODE.WIPE) return; if (!this.cut) { const n = this.D.length; this.cut = new Float32Array(n).fill(-99); this.cutWas = new Float32Array(n).fill(-99); }
    o = { ...o, a: o.a || o.b }; if (mode === MODE.SAND || mode === MODE.ACID) this.sync(); if (mode === MODE.GROOVE) { o.rad = Math.max(o.rad, v * .95); o.depth = Math.max(o.depth, v * .8); if (o.tine > 1) o.tine = Math.min(o.tine, Math.floor(o.rad * 2 / (v * 2.4))); } if (mode === MODE.BALL) o.rad = Math.max(o.rad, v * 1.5);
    const a = o.at ? o.at.p : this.snap(this.lay(o.a), this.n), b = o.at ? o.at.p : this.snap(this.lay(o.b), this.n), n = o.at ? o.at.n : a.distanceTo(b) < 3 && o.a[0] === this.o[0] && o.a[1] === this.o[1] ? this.n.clone() : this.normal(a.clone().add(b).multiplyScalar(.5), Math.max(6, Math.min(16, o.rad * .4))), ab = V().subVectors(b, a), y = this.y.clone().addScaledVector(n, -this.y.dot(n)).normalize(), x = V().crossVectors(y, n);
    let dx = o.b[0] - o.a[0], dy = o.b[1] - o.a[1]; const l = Math.hypot(dx, dy), dir = o.dir || (l > 1e-4 ? [dx / l, dy / l] : [1, 0]), rad = o.rad, R = { a, b, ab, n, l2: ab.lengthSq(), o, mode, T: this.T, rad, D: 0, stone: STONE[this.by || this.A.tool?.id] ?? .3 };
    // how far it reaches sideways and how deep
    const marks = mode === MODE.HEAT || mode === MODE.SPRAY, pow = o.pow ?? 1, side = mode === MODE.PIECE ? Math.max(o.maskBox[2], o.maskBox[3]) * .72 : mode === MODE.CHIP || mode === MODE.JET ? rad * 1.08 + 8 : mode === MODE.FLAP ? rad * 1.35 + (o.flake || 8) : mode === MODE.SPRAY ? rad * 1.5 : mode === MODE.ACID ? rad * 1.9 : rad * 1.25 + 1, deep = R.D = marks ? 3 : [MODE.CHIP, MODE.JET].includes(mode) ? pow * this.T * 1.6 + (mode === MODE.CHIP ? pow * this.T * R.stone : 0) : [MODE.LASER, MODE.FLAP, MODE.PIECE].includes(mode) ? (pow + 1) * this.T : (o.depth || 0) * 1.2;
    if (mode === MODE.JET && pow <= 0 || marks) R.none = true; const mid = a.clone().add(b).multiplyScalar(.5); if (mode === MODE.PIECE) { mid.copy(this.snap(this.lay([o.maskBox[0] + o.maskBox[2] / 2, o.maskBox[1] + o.maskBox[3] / 2]), this.n)); R.a = R.b = mid; R.l2 = 0; }
    const E = Math.max(side + deep, Math.hypot(side, rad * 1.1 + 12)) + 6, S = B * v, half = S * .866, lo = V(Math.min(R.a.x, R.b.x), Math.min(R.a.y, R.b.y), Math.min(R.a.z, R.b.z)).subScalar(E).sub(this.lo), hi = V(Math.max(R.a.x, R.b.x), Math.max(R.a.y, R.b.y), Math.max(R.a.z, R.b.z)).addScalar(E).sub(this.lo), list = [], fresh = [], q = V(), gx = this.g;
    for (let z = Math.max(0, Math.floor(lo.z / S)); z <= Math.min(gx[2] - 1, Math.floor(hi.z / S)); z++) for (let yy = Math.max(0, Math.floor(lo.y / S)); yy <= Math.min(gx[1] - 1, Math.floor(hi.y / S)); yy++) for (let xx = Math.max(0, Math.floor(lo.x / S)); xx <= Math.min(gx[0] - 1, Math.floor(hi.x / S)); xx++) {
      const g = (z * gx[1] + yy) * gx[0] + xx, i = this.map[g]; if (i === -2) continue; q.set((xx + .5) * S, (yy + .5) * S, (z + .5) * S).add(this.lo); if (this.away(R, q)[0] > side + half + 3) continue; const f = this.dist(q); if (f > half + 3 || this.dist(q, true) < -deep - half - 4) continue; if (i < 0) fresh.push(g); list.push(g); }
    if (!list.length) return; if (fresh.length > k.main.free.length) { this.full = true; fresh.length = 0; for (let i = list.length - 1; i >= 0; i--) if (this.map[list[i]] < 0) list.splice(i, 1); if (!list.length) return; }
    k.begin(); this.keep(list); if (fresh.length) { for (const g of fresh) this.put(g, k.main.free.pop()); const l = fresh.map(g => [this.map[g], 0]); k.copy(null, k.main.cutF, 16, l, k.main.grid, null, [-99, 0, 0, 1]); k.copy(null, k.wasF, 16, l, k.main.grid, null, [-99, 0, 0, 1]); k.copy(null, k.main.paintF, 8, l, k.main.grid, null, [0, 0, 0, 1]); k.copy(null, k.main.skinF, 8, l, k.main.grid, null, [0, 0, 0, 1]); }
    if (this.stale) this.upload();
    const U = { uD0: this.tD, uIdx: this.tI, uWas: k.was, uLo: this.lo, uBox: this.box, uAtl: k.main.grid.map(x => x * C), uVox: v, uN: this.N, uT: this.T, uGrid: [k.main.grid[0], k.main.grid[1]], uMode: mode, uA: a, uB: b, uUp: n, uXx: x, uYy: y, uB2: o.b, uDir: dir, uRad: rad, uPow: pow, uFlake: o.flake ?? 8, uSeed: o.seed ?? 0, uLen: o.len ?? 4, uDepth: o.depth ?? 0, uTine: o.tine ?? 1, uSoft: o.soft ?? 0, uShape: o.shape ?? 0, uStone: R.stone, uCol: o.col || [0, 0, 0, 0], uMask: o.mask, uMaskBox: o.maskBox || [0, 0, 1, 1] }, L = list.map(g => [this.map[g], this.cell(g)]);
    gl.enable(gl.BLEND); if (!R.none) { gl.blendEquation(gl.MAX); this.bricks.use(k.pOp, U); k.draw(k.pOp, k.main.cutF, k.main.grid, C, L); for (const g of list) this.dirty.add(g); }
    // paint, burns and water on the surface, and what a cut takes of them
    const own = marks || mode === MODE.JET || mode === MODE.ACID || mode === MODE.SAND, M = own ? L : list.filter(g => this.marked.has(g)).map(g => [this.map[g], this.cell(g)]);
    if (M.length) { gl.blendEquation(gl.FUNC_ADD); const W = { ...U, uGone: GONE.has(mode) ? 1 : 0 }; for (const [set, f] of [[0, k.main.paintF], [1, k.main.skinF]]) { gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, set || mode !== MODE.SPRAY ? gl.ZERO : gl.ONE, gl.ONE_MINUS_SRC_ALPHA); if (mode === MODE.HEAT && !set) continue; k.use(k.pMark, { ...W, uSet: set }); k.draw(k.pMark, f, k.main.grid, 8, M); } if (own) for (const g of list) this.marked.add(g); if (mode === MODE.JET || mode === MODE.ACID) this.wetUntil = this.A.sim.clock + 40000; }
    gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); if (!R.none) this.rough(R, side + 3, deep); this.touched = true; this.worked = true;
  }
  away(R, p) { const q = V().subVectors(p, R.a), t = R.l2 ? clamp(q.dot(R.ab) / R.l2, 0, 1) : 0; q.addScaledVector(R.ab, -t); const h = q.dot(R.n); return [q.addScaledVector(R.n, -h).length(), h, t]; }
  // the same cut on the coarse copy, without its rough edges
  rough(R, side, deep) {
    const { o, mode, rad, T } = R, v = this.d.cvox, [nx, ny, nz] = this.c, E = side + v, lim = (k, d, n) => [clamp(Math.floor((Math.min(R.a[k], R.b[k]) - E) / v + n / 2 - .5), 0, n - 1), clamp(Math.ceil((Math.max(R.a[k], R.b[k]) + E) / v + n / 2 - .5), 0, n - 1)], [x0, x1] = lim('x', 0, nx), [y0, y1] = lim('y', 0, ny), [z0, z1] = lim('z', 0, nz), p = V(), NT = this.N * T, D = o.depth || 0, pow = o.pow ?? 1; if (mode === MODE.GROOVE && rad < v * .5 && !(D > 3)) return;
    this.blocks(x0, y0, z0, x1, y1, z1);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      p.set((x + .5 - nx / 2) * v, (y + .5 - ny / 2) * v, (z + .5 - nz / 2) * v); const i = (z * ny + y) * nx + x, d0 = this.D[i]; if (d0 > v * 3) continue; const [w, h] = this.away(R, p), fb = Math.max(d0, this.cutWas[i]), stone = -d0 + fb > NT ? R.stone : 1; let c;
      if (mode === MODE.BALL) c = Math.min(o.len - Math.hypot(w, h - o.len + D * stone), rad + .5 - w); else if (mode === MODE.GROOVE) { if (o.tine > 1) c = Math.min(fb + D * .4 * stone, rad - w); else { const s = D * stone / rad; c = Math.min((h + D * stone * .85 - w * s) / Math.sqrt(1 + s * s), rad * 1.6 + 2 - w); } }
      else if (mode === MODE.SAND) { const f = clamp((1 - w / rad) * 3, 0, 1); c = Math.min(Math.max(fb + D * f * .8 * (stone < 1 ? .4 : 1) * clamp((h + 6) / 6, .08, 1), h + D * .35), (rad - w) * .6); } else if (mode === MODE.ACID) c = fb + D * Math.exp(-((w / rad) ** 2) * 2) * .8 * (stone < 1 ? .1 : 1);
      else if (mode === MODE.CHIP || mode === MODE.JET) { const f = Math.max(0, 1 - w / rad); c = Math.min(fb + pow * f * .62 * T * (stone === 1 ? 1 : R.stone * .9) - (f > .05 ? 0 : 1), h + rad * .7 + 9); } else c = w < rad ? Math.min(fb + Math.round(pow) * T * .95, (rad - w) + .5) : -99; if (c > this.cut[i]) this.cut[i] = c; }
    this.boxes.push([x0, y0, z0, x1, y1, z1]);
  }
  // the coarse copy is put aside in blocks of 16
  block(b, fn) { const [nx, ny, nz] = this.c, gx = Math.ceil(nx / 16), gy = Math.ceil(ny / 16), x = (b % gx) * 16, y = (Math.floor(b / gx) % gy) * 16, z = Math.floor(b / gx / gy) * 16, w = Math.min(16, nx - x); let i = 0; for (let k = z; k < Math.min(z + 16, nz); k++) for (let j = y; j < Math.min(y + 16, ny); j++, i += w) fn((k * ny + j) * nx + x, i, w); }
  blocks(x0, y0, z0, x1, y1, z1) { const gx = Math.ceil(this.c[0] / 16), gy = Math.ceil(this.c[1] / 16); for (const H of [this.stroke, this.take]) if (H) for (let z = z0 >> 4; z <= z1 >> 4; z++) for (let y = y0 >> 4; y <= y1 >> 4; y++) for (let x = x0 >> 4; x <= x1 >> 4; x++) { const b = (z * gy + y) * gx + x; if (H.cpu.has(b)) continue; const a = new Float32Array(4096); this.block(b, (o, i, n) => a.set(this.cut.subarray(o, o + n), i)); H.cpu.set(b, a); } }
  piece(pts, coats) { this.A.sim.mask(pts, (mask, maskBox) => this.op({ mode: MODE.PIECE, a: pts[0], b: pts[0], rad: Math.max(maskBox[2], maskBox[3]) * .4, pow: coats, mask, maskBox })); }

  // ── undo, a fresh one, a take ──
  save() { this.newPass(); this.beginStroke(); }
  beginStroke() { this.stroke = { has: new Map(), cpu: new Map() }; this.undoList.push(this.stroke); if (this.undoList.length > 40) this.drop(this.undoList.shift()); }
  endStroke() { if (this.stroke && !this.stroke.has.size) this.undoList.splice(this.undoList.indexOf(this.stroke), 1); this.stroke = null; this.sync(); if (this.full || this.bricks.main.free.length < this.bricks.main.n * .3) this.tidy(); if (this.full) { this.full = false; if (this.bricks.main.free.length < 200) this.A.ui?.say('That is all the carving this graphics card can hold. Take a fresh shape to go on'); } }
  undo() { const s = this.undoList.pop(); if (!s) return false; if (this.take) { this.keep([...s.has.keys()]); if (this.cut) for (const b of s.cpu.keys()) if (!this.take.cpu.has(b)) { const a = new Float32Array(4096); this.block(b, (o, i, n) => a.set(this.cut.subarray(o, o + n), i)); this.take.cpu.set(b, a); } } this.bring(s); this.drop(s); return true; }
  clear() { if (this.take) this.keep([...this.map.keys()].filter(g => this.map[g] !== -1)); if (this.take && this.cut) this.blocks(0, 0, 0, this.c[0] - 1, this.c[1] - 1, this.c[2] - 1); for (const s of this.undoList) this.drop(s); this.undoList = []; this.stroke = null; for (let g = 0; g < this.map.length; g++) if (this.map[g] !== -1) this.free(g); this.cut?.fill(-99); this.cutWas?.fill(-99); this.boxes = []; this.marked.clear(); this.upload(); this.touched = true; }
  hold() { this.take = { has: new Map(), cpu: new Map(), undo: [...this.undoList], wet: this.wetUntil }; this.pose0 = [this.spin, this.turn, this.bob, this.rest, this.p.clone(), this.n.clone(), [...this.o], this.want?.clone(), this.pos?.clone()]; }
  back() { const K = this.take; if (!K) return; this.take = null; for (const s of this.undoList) if (!K.undo.includes(s)) this.drop(s); this.undoList = K.undo.filter(s => s.has.size); this.stroke = null; this.dirty.clear(); this.boxes = []; this.bring(K); this.drop(K); this.wetUntil = K.wet; const q = this.pose0; [this.spin, this.turn, this.bob, this.rest] = q; this.p.copy(q[4]); this.n.copy(q[5]); this.o = [...q[6]]; this.want = q[7]; this.pos = q[8]; this.pose(); }
  // give back bricks where nothing is left, or nothing was cut
  tidy() { if (this.take || this.stroke) return; const k = this.bricks, gl = this.gl, gs = []; for (let g = 0; g < this.map.length; g++) if (this.map[g] >= 0) gs.push(g); if (!gs.length) return; const W = 128, H = Math.ceil(k.main.n / W); if (!k.leftT) { k.leftT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, k.leftT); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H); k.leftF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, k.leftF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, k.leftT, 0); }
    k.begin(); k.use(k.pLeft, { uFrom: k.main.cut, uGrid: [W, H], uVox: this.vox }); gl.bindFramebuffer(gl.FRAMEBUFFER, k.leftF); gl.viewport(0, 0, W, H); const a = []; gs.forEach((g, j) => a.push(j % W, Math.floor(j / W), 0, ...k.at(this.map[g], k.main.grid))); gl.bindBuffer(gl.ARRAY_BUFFER, k.ib); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STREAM_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, gs.length); const px = new Uint8Array(W * H * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gs.forEach((g, j) => { if (px[j * 4] > 128) { this.free(g); this.put(g, -2); } else if (px[j * 4 + 1] < 128 && !this.marked.has(g)) this.free(g); }); this.upload(); this.touched = true; }
  // water dries
  dry(now) { if (!this.wetUntil || now < (this.nextDry || 0)) return; this.nextDry = now + 700; const k = this.bricks, gl = this.gl, l = [...this.marked].map(g => [this.map[g], 0]).filter(x => x[0] >= 0); k.begin(); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT); gl.blendFunc(gl.ONE, gl.ONE); if (l.length) k.copy(null, k.main.skinF, 8, l, k.main.grid, null, [0, .018, 0, 1]); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); if (now > this.wetUntil) this.wetUntil = 0; this.touched = true; }
  flush(now) { this.dry(now); if (this.stale) { this.upload(); this.touched = true; } const t = this.touched; this.touched = false; if (t) { this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null); this.gl.bindVertexArray(null); } return t; }
  // it floats: turns slowly and rises and sinks a little, and keeps still while the tool is near
  update(dt, still) { this.rest += ((still ? 1 : 0) - this.rest) * (1 - Math.exp(-dt * (still ? 9 : .8))); this.turn += dt * .16 * (1 - this.rest); this.bob += dt * (1 - this.rest); this.pose(); }
  pose() { this.root.position.copy(this.home); this.root.position.y += Math.sin(this.bob * .8) * .012; this.root.rotation.set(Math.sin(this.bob * .37) * .012, this.turn + (this.face || 0), Math.sin(this.bob * .29 + 2) * .012); this.root.updateMatrixWorld(true); }
  dispose() { for (const s of this.undoList) this.drop(s); if (this.take) this.drop(this.take); for (let g = 0; g < this.map.length; g++) if (this.map[g] >= 0) this.bricks.main.free.push(this.map[g]); this.gl.deleteTexture(this.tD); this.gl.deleteTexture(this.tI); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.customDepthMaterial.dispose(); this.root.removeFromParent(); }
}
