// Off the main thread: makes a sculpture solid from its formula, from triangles, or from an .obj, .stl or .ply file.
import { fromFormula, fromMesh } from './field.js';
import { FORMS } from './forms.js';

// a long list of numbers that grows
const list = Type => ({ a: new Type(1 << 16), n: 0, add(v) { if (this.n === this.a.length) { const o = this.a; this.a = new Type(2 * o.length); this.a.set(o); } this.a[this.n++] = v; }, done() { return this.a.subarray(0, this.n); } });

// reads words and numbers straight from the bytes of a text file, which is much faster than splitting strings
function reader(b, p = 0) {
  const space = c => c === 32 || c === 9 || c === 13 || c === 11 || c === 12, E = b.length;
  const R = { get end() { return p >= E; }, get at() { return p; },
    gap() { for (;;) { while (p < E && space(b[p])) p++; if (b[p] === 92 && (b[p + 1] === 10 || b[p + 1] === 13)) p += b[p + 1] === 13 && b[p + 2] === 10 ? 3 : 2; else return; } },
    line() { while (p < E && b[p] !== 10) p++; p++; },
    eol() { R.gap(); return p >= E || b[p] === 10; },
    any() { for (;;) { R.gap(); if (b[p] === 10) p++; else return; } },
    word() { R.gap(); const s = p; while (p < E && b[p] > 32) p++; return String.fromCharCode(...b.subarray(s, Math.min(p, s + 64))); },
    skip() { while (p < E && b[p] > 32) p++; },
    byte: () => b[p], step() { p++; },
    num() { R.gap(); let s = 1, v = 0, e = 0, seen = false, c = b[p]; if (c === 45) { s = -1; c = b[++p]; } else if (c === 43) c = b[++p];
      while (c >= 48 && c <= 57) { v = v * 10 + c - 48; c = b[++p]; seen = true; } if (c === 46) { c = b[++p]; while (c >= 48 && c <= 57) { v = v * 10 + c - 48; e--; c = b[++p]; seen = true; } }
      if (seen && (c === 101 || c === 69)) { let t = 1, q = 0; c = b[++p]; if (c === 45) { t = -1; c = b[++p]; } else if (c === 43) c = b[++p]; while (c >= 48 && c <= 57) { q = q * 10 + c - 48; c = b[++p]; } e += t * q; }
      if (!seen) { R.skip(); return NaN; } return s * (e < 0 ? v / 10 ** -e : v * 10 ** e); } };
  return R;
}

// a face with any number of corners into triangles, by cutting off ears, so a hollow outline stays hollow
function face(at, ring, idx) {
  let n = ring.length; if (n < 3) return; if (n === 3) { idx.add(ring[0]); idx.add(ring[1]); idx.add(ring[2]); return; }
  const P = ring.map(i => [at[3 * i], at[3 * i + 1], at[3 * i + 2]]), N = [0, 0, 0]; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; for (let k = 0; k < 3; k++) { const u = (k + 1) % 3, v = (k + 2) % 3; N[k] += (a[u] - b[u]) * (a[v] + b[v]); } }
  const m = [0, 1, 2].reduce((a, b) => Math.abs(N[b]) > Math.abs(N[a]) ? b : a), u = (m + 1) % 3, v = (m + 2) % 3, s = N[m] < 0 ? -1 : 1, turn = (a, b, c) => s * ((P[b][u] - P[a][u]) * (P[c][v] - P[a][v]) - (P[b][v] - P[a][v]) * (P[c][u] - P[a][u]));
  const left = ring.map((_, i) => i); if (n > 400) left.length = 0; else for (let miss = 0, i = 0; left.length > 3 && miss <= left.length;) { const L = left.length, a = left[(i + L - 1) % L], b = left[i % L], c = left[(i + 1) % L];
    if (turn(a, b, c) > 0 && !left.some(q => q !== a && q !== b && q !== c && turn(a, b, q) >= 0 && turn(b, c, q) >= 0 && turn(c, a, q) >= 0)) { idx.add(ring[a]); idx.add(ring[b]); idx.add(ring[c]); left.splice(i % L, 1); miss = 0; } else { i++; miss++; } i %= left.length; }
  if (!left.length) left.push(...ring.keys()); for (let i = 1; i < left.length - 1; i++) { idx.add(ring[left[0]]); idx.add(ring[left[i]]); idx.add(ring[left[i + 1]]); }
}

function obj(buf) {
  const b = new Uint8Array(buf), R = reader(b), pos = list(Float32Array), idx = list(Uint32Array);
  while (!R.end) { R.gap(); const c = R.byte(), next = b[R.at + 1];
    if (c === 118 && next <= 32) { R.step(); pos.add(R.num()); pos.add(R.num()); pos.add(R.num()); }
    else if (c === 102 && next <= 32) { R.step(); const ring = []; while (!R.eol()) { const i = R.num(); R.skip(); if (i) ring.push(i < 0 ? pos.n / 3 + i : i - 1); } face(pos.a, ring, idx); }
    R.line(); }
  return { pos: pos.done(), idx: idx.done() };
}

function stl(buf) {
  const D = new DataView(buf), n = buf.byteLength > 84 ? D.getUint32(80, true) : 0, b = new Uint8Array(buf), pos = list(Float32Array);
  const text = String.fromCharCode(...b.subarray(0, 512)); if (84 + 50 * n !== buf.byteLength && /^\s*solid\b/i.test(text) && /facet|\n/.test(text)) {
    const R = reader(b); while (!R.end) { R.any(); if (R.end) break; if (R.word().toLowerCase() === 'vertex') { pos.add(R.num()); pos.add(R.num()); pos.add(R.num()); } }
    if (pos.n) return { pos: pos.done(), idx: null }; }
  const T = Math.min(n, Math.floor((buf.byteLength - 84) / 50)), out = new Float32Array(9 * Math.max(0, T)); for (let t = 0, p = 96, o = 0; t < T; t++, p += 14) for (let c = 0; c < 9; c++, p += 4) out[o++] = D.getFloat32(p, true);
  return { pos: out, idx: null };
}

const KIND = { char: ['Int8', 1], int8: ['Int8', 1], uchar: ['Uint8', 1], uint8: ['Uint8', 1], short: ['Int16', 2], int16: ['Int16', 2], ushort: ['Uint16', 2], uint16: ['Uint16', 2], int: ['Int32', 4], int32: ['Int32', 4], uint: ['Uint32', 4], uint32: ['Uint32', 4], float: ['Float32', 4], float32: ['Float32', 4], double: ['Float64', 8], float64: ['Float64', 8] };
function ply(buf) {
  const b = new Uint8Array(buf), R = reader(b), parts = []; let form = 'ascii';
  for (;;) { if (R.end) throw new Error('That .ply file could not be read.'); const w = R.word();
    if (w === 'format') form = R.word(); else if (w === 'element') parts.push({ name: R.word(), n: R.num(), props: [] });
    else if (w === 'property') { let t = R.word(), many = null; if (t === 'list') { many = R.word(); t = R.word(); } parts[parts.length - 1].props.push({ t, many, name: R.word() }); }
    R.line(); if (w === 'end_header') break; }
  const D = new DataView(buf), le = form !== 'binary_big_endian', pos = list(Float32Array), idx = list(Uint32Array); let p = R.at;
  const get = form === 'ascii' ? () => { R.any(); return R.num(); } : t => { const k = KIND[t], v = D['get' + k[0]](p, le); p += k[1]; return v; };
  for (const e of parts) { const want = e.props.map(q => e.name === 'vertex' ? ['x', 'y', 'z'].indexOf(q.name) : /^vert(ex|ices)/.test(q.name) ? 3 : q.name === 'vertex_index' ? 3 : -1), at = [0, 0, 0], strip = e.name === 'tristrips';
    for (let i = 0; i < e.n; i++) { for (let k = 0; k < want.length; k++) { const q = e.props[k], w = want[k];
        if (!q.many) { const v = get(q.t); if (w >= 0 && w < 3) at[w] = v; continue; }
        const n = get(q.many), ring = []; for (let c = 0; c < n; c++) { const v = get(q.t); if (w === 3) ring.push(v); }
        if (w === 3) { if (strip) { for (let c = 2, s = 0; c < n; c++, s++) { if (ring[c] < 0) { c += 2; s = -1; continue; } idx.add(ring[c - 2]); idx.add(ring[c - 1]); idx.add(ring[c]); } } else face(pos.a, ring, idx); } }
      if (e.name === 'vertex') { pos.add(at[0]); pos.add(at[1]); pos.add(at[2]); } } }
  return { pos: pos.done(), idx: idx.done() };
}

// Which way is up? .stl files come from printing and stand on z. The others are y-up unless the model clearly stands on a flat foot in z.
function stands(m) {
  const { pos, idx } = m, n = (idx ? idx.length : pos.length / 3) / 3, lo = [1e30, 1e30, 1e30], hi = [-1e30, -1e30, -1e30], foot = [0, 0, 0], v = (t, c, a) => pos[3 * (idx ? idx[3 * t + c] : 3 * t + c) + a];
  for (let i = 0; i < pos.length; i++) { const a = i % 3; if (pos[i] < lo[a]) lo[a] = pos[i]; if (pos[i] > hi[a]) hi[a] = pos[i]; }
  for (let t = 0; t < n; t++) for (const a of [1, 2]) { const e = lo[a] + .004 * (hi[a] - lo[a]); if (v(t, 0, a) > e || v(t, 1, a) > e || v(t, 2, a) > e) continue; const b = (a + 1) % 3, c = (a + 2) % 3; foot[a] += Math.abs((v(t, 1, b) - v(t, 0, b)) * (v(t, 2, c) - v(t, 0, c)) - (v(t, 1, c) - v(t, 0, c)) * (v(t, 2, b) - v(t, 0, b))) / 2; }
  const X = hi[0] - lo[0], Y = hi[1] - lo[1], Z = hi[2] - lo[2]; return foot[2] / (X * Y) > .08 && foot[1] / (X * Z) < .02;
}
const LIMIT = 4e6;

function make(job) {
  if (job.form) { if (!FORMS[job.form]) throw new Error('There is no sculpture with that name.'); return fromFormula(FORMS[job.form](), job.voxels); }
  const m = job.file ? { obj, stl, ply }[job.kind](job.file) : job; if (!m.pos.length || m.idx && !m.idx.length) throw new Error('That model has no surface to paint.');
  if ((m.idx ? m.idx.length : m.pos.length / 3) / 3 > LIMIT) throw new Error('That model is too heavy. Try one with fewer than 4 million triangles.');
  if (job.kind === 'stl' || job.file && stands(m)) for (let i = 1; i < m.pos.length; i += 3) { const y = m.pos[i]; m.pos[i] = m.pos[i + 1]; m.pos[i + 1] = -y; }
  return fromMesh(m.pos, m.idx, job.voxels, job.longest);
}
self.onmessage = e => { try { const s = make(e.data); self.postMessage({ solid: s }, [s.half.buffer, s.cpu.buffer]); } catch (x) { console.warn(x); self.postMessage({ error: x instanceof RangeError ? 'There is not enough memory for that model.' : x?.message?.endsWith('.') ? x.message : 'That model could not be read.' }); } };
