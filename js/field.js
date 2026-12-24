// Turns a formula or a triangle mesh into a solid: the distance in mm to the surface at every point of a box,
// negative inside. Coats of paint are contour lines of it, so it has to be a true distance and smooth.
// Everything in here counts in voxels, only solid() turns it into mm.
const FAR = 1e9, { sqrt, abs, min, max, floor, ceil, round, cbrt } = Math;

// a box round a shape of this size in mm, with air on every side, that spends the voxel budget
export function room(size, budget) {
  const n = [0, 0, 0], total = budget ** 3; let h = 1;
  for (let i = 0; i < 40; i++) h = cbrt(size.reduce((v, s) => v * (s + 2 * max(12, 3 * h)), 1) / total);
  for (h = max(h, (max(...size) + 24) / 640); ; h *= 1.004) { for (let a = 0; a < 3; a++) n[a] = 2 * ceil((size[a] + 2 * max(12, 3 * h)) / (2 * h) - 1e-6); if (n[0] * n[1] * n[2] <= total) break; }
  return { nx: n[0], ny: n[1], nz: n[2], h, N: n[0] * n[1] * n[2], X: n[0], XY: n[0] * n[1] };
}

// value and slope of a grid at any point: lin between 8 voxels, cub between 64 (smooth across voxels)
let V = 0, GX = 0, GY = 0, GZ = 0;
function lin(g, f, x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z); if (i < 0 || j < 0 || k < 0 || i > g.nx - 2 || j > g.ny - 2 || k > g.nz - 2) return false;
  const u = x - i, v = y - j, w = z - k, p = i + j * g.X + k * g.XY, q = p + g.XY, X = g.X;
  const a = f[p], b = f[p + 1], c = f[p + X], d = f[p + X + 1], e = f[q], l = f[q + 1], m = f[q + X], n = f[q + X + 1];
  const x00 = a + (b - a) * u, x10 = c + (d - c) * u, x01 = e + (l - e) * u, x11 = m + (n - m) * u, y0 = x00 + (x10 - x00) * v, y1 = x01 + (x11 - x01) * v;
  V = y0 + (y1 - y0) * w; GZ = y1 - y0; GY = (x10 - x00) * (1 - w) + (x11 - x01) * w;
  GX = ((b - a) * (1 - v) + (d - c) * v) * (1 - w) + ((l - e) * (1 - v) + (n - m) * v) * w;
  return a < 4 && a > -4 && n < 4 && n > -4;
}
const wx = new Float64Array(8), wy = new Float64Array(8), wz = new Float64Array(8);
const rom = (o, t) => { const s = t * t, c = s * t; o[0] = (2 * s - t - c) / 2; o[1] = (3 * c - 5 * s + 2) / 2; o[2] = (4 * s + t - 3 * c) / 2; o[3] = (c - s) / 2; o[4] = (4 * t - 1 - 3 * s) / 2; o[5] = (9 * s - 10 * t) / 2; o[6] = (8 * t + 1 - 9 * s) / 2; o[7] = (3 * s - 2 * t) / 2; };
function cub(g, f, x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z); if (i < 1 || j < 1 || k < 1 || i > g.nx - 3 || j > g.ny - 3 || k > g.nz - 3) return false;
  rom(wx, x - i); rom(wy, y - j); rom(wz, z - k); V = GX = GY = GZ = 0;
  for (let c = 0; c < 4; c++) { let v = 0, dx = 0, dy = 0;
    for (let b = 0; b < 4; b++) { const p = i - 1 + (j - 1 + b) * g.X + (k - 1 + c) * g.XY, f0 = f[p], f1 = f[p + 1], f2 = f[p + 2], f3 = f[p + 3], s = f0 * wx[0] + f1 * wx[1] + f2 * wx[2] + f3 * wx[3];
      v += s * wy[b]; dy += s * wy[b + 4]; dx += (f0 * wx[4] + f1 * wx[5] + f2 * wx[6] + f3 * wx[7]) * wy[b]; }
    V += v * wz[c]; GZ += v * wz[c + 4]; GY += dy * wz[c]; GX += dx * wz[c]; }
  return abs(V) < 50;
}

// the nearest point (CX, CY, CZ) on the zero surface of a grid that is only roughly a distance; returns the distance squared
let CX = 0, CY = 0, CZ = 0;
function foot(g, F, i, j, k) {
  let x = i, y = j, z = k, best = FAR;
  for (let it = 0; it < 5; it++) {
    let ok = true; for (let r = 0; r < (it ? 1 : 2) && ok; r++) { ok = cub(g, F, x, y, z); const q = GX * GX + GY * GY + GZ * GZ; if (!ok || q < .02) { ok = false; break; } x -= V * GX / q; y -= V * GY / q; z -= V * GZ / q; }
    if (!ok || !cub(g, F, x, y, z)) break; const l = sqrt(GX * GX + GY * GY + GZ * GZ); if (abs(V) < .02 * l) { const e = (i - x) ** 2 + (j - y) ** 2 + (k - z) ** 2; if (e < best) { best = e; CX = x; CY = y; CZ = z; } }
    const a = GX / l, b = GY / l, c = GZ / l, u = i - x, w = j - y, t = k - z, n = u * a + w * b + t * c, tx = u - n * a, ty = w - n * b, tz = t - n * c; if (tx * tx + ty * ty + tz * tz < 1e-5) break;
    x += tx; y += ty; z += tz;
  }
  return best;
}

// From the voxels next to the surface to the whole box. d: distance where src >= 0, src: which entry of c (nearest points
// on the surface) it came from, neg: 1 inside. Hands the nearest points on from voxel to voxel, then slides each one to the exact spot
// (not in the air far outside, where nobody sees the difference).
function spread(g, d, src, c, neg) {
  const { nx, ny, nz, X, XY, N } = g, band = src.slice();
  for (let p = 0; p < N; p++) d[p] = src[p] < 0 ? FAR : d[p] * d[p];
  for (let pass = 0; pass < 4; pass++) {
    const dz = pass & 2 ? -1 : 1, dy = pass & 1 ? -1 : 1, oz = -dz * XY, oy = -dy * X;
    for (let kk = 0, k = dz > 0 ? 0 : nz - 1; kk < nz; kk++, k += dz) for (let jj = 0, j = dy > 0 ? 0 : ny - 1; jj < ny; jj++, j += dy) {
      const row = j * X + k * XY;
      for (let i = 0, p = row; i < nx; i++, p++) { if (band[p] >= 0) continue;
        let s = src[p], b = d[p], q, u, v, w, e;
        if (kk && (q = src[p + oz]) >= 0 && q !== s && (u = c[3 * q] - i, v = c[3 * q + 1] - j, w = c[3 * q + 2] - k, e = u * u + v * v + w * w) < b) { b = e; s = q; }
        if (jj && (q = src[p + oy]) >= 0 && q !== s && (u = c[3 * q] - i, v = c[3 * q + 1] - j, w = c[3 * q + 2] - k, e = u * u + v * v + w * w) < b) { b = e; s = q; }
        if (i && (q = src[p - 1]) >= 0 && q !== s && (u = c[3 * q] - i, v = c[3 * q + 1] - j, w = c[3 * q + 2] - k, e = u * u + v * v + w * w) < b) { b = e; s = q; }
        src[p] = s; d[p] = b;
      }
      for (let i = nx - 2, p = row + i; i >= 0; i--, p--) { if (band[p] >= 0) continue;
        const q = src[p + 1]; if (q < 0 || q === src[p]) continue;
        const u = c[3 * q] - i, v = c[3 * q + 1] - j, w = c[3 * q + 2] - k, e = u * u + v * v + w * w; if (e < d[p]) { d[p] = e; src[p] = q; } }
    }
  }
  for (let p = 0; p < N; p++) d[p] = neg[p] ? -sqrt(d[p]) : sqrt(d[p]);
  const M = c.length / 3, n = new Float32Array(3 * M);
  for (let q = 0; q < M; q++) if (lin(g, d, c[3 * q], c[3 * q + 1], c[3 * q + 2])) { const l = sqrt(GX * GX + GY * GY + GZ * GZ); if (l > .3) { n[3 * q] = GX / l; n[3 * q + 1] = GY / l; n[3 * q + 2] = GZ / l; } }
  for (let k = 0, p = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, p++) { if (band[p] >= 0) continue;
    const s = src[p]; if (s < 0 || d[p] > 8) continue; let a = n[3 * s], b = n[3 * s + 1], e = n[3 * s + 2], x = c[3 * s], y = c[3 * s + 1], z = c[3 * s + 2], best = d[p] * d[p];
    if (!a && !b && !e) continue;
    for (let it = 0; it < 2; it++) {
      const u = i - x, v = j - y, w = k - z, h = u * a + v * b + w * e, tx = u - h * a, ty = v - h * b, tz = w - h * e, t = sqrt(tx * tx + ty * ty + tz * tz); if (t < .01) break;
      const m = t > 1.5 ? 1.5 / t : 1; let X2 = x + tx * m, Y2 = y + ty * m, Z2 = z + tz * m;
      if (!lin(g, d, X2, Y2, Z2)) break; const l = GX * GX + GY * GY + GZ * GZ; if (l < .2) break;
      X2 -= V * GX / l; Y2 -= V * GY / l; Z2 -= V * GZ / l; const r = (i - X2) ** 2 + (j - Y2) ** 2 + (k - Z2) ** 2; if (r >= best) break;
      best = r; x = X2; y = Y2; z = Z2; const o = 1 / sqrt(l); a = GX * o; b = GY * o; e = GZ * o;
    }
    d[p] = neg[p] ? -sqrt(best) : sqrt(best);
  }
}

const fbuf = new Float32Array(1), ibuf = new Uint32Array(fbuf.buffer);
export function toHalf(v) {
  fbuf[0] = v; const x = ibuf[0], s = x >>> 16 & 0x8000, e = (x >>> 23 & 255) - 112; let m = x & 0x7fffff;
  if (e >= 31) return s | 0x7bff; if (e <= 0) { if (e < -10) return s; m |= 0x800000; const t = 14 - e; return s + (m + (1 << t - 1) >> t); }
  return s + ((e << 10) + (m + 0x1000 >> 13));
}

// what the renderer gets
function solid(g, d) {
  const { nx, ny, nz, h, N, X, XY } = g, half = new Uint16Array(N), cnx = nx / 2, cny = ny / 2, cnz = nz / 2, cpu = new Float32Array(cnx * cny * cnz);
  for (let p = 0; p < N; p++) { d[p] *= h; half[p] = toHalf(d[p]); }
  for (let k = 0, o = 0; k < cnz; k++) for (let j = 0; j < cny; j++) for (let i = 0; i < cnx; i++, o++) { const p = 2 * (i + j * X + k * XY); cpu[o] = (d[p] + d[p + 1] + d[p + X] + d[p + X + 1] + d[p + XY] + d[p + XY + 1] + d[p + XY + X] + d[p + XY + X + 1]) / 8; }
  return { nx, ny, nz, vox: h, half, cnx, cny, cnz, cvox: 2 * h, cpu };
}

// ---- from a formula: f(x, y, z) in mm, about a distance (its slope between .5 and 1.5), zero on the surface ----
export function fromFormula(f, budget) {
  const lo = [FAR, FAR, FAR], hi = [-FAR, -FAR, -FAR], S = 14;
  for (let z = -434; z <= 434; z += S) for (let y = -434; y <= 434; y += S) for (let x = -434; x <= 434; x += S) { const v = f(x, y, z); if (v < 0) [x, y, z].forEach((q, a) => { lo[a] = min(lo[a], q + v); hi[a] = max(hi[a], q - v); }); }
  const g = room(hi.map((v, a) => v - lo[a]), budget), { nx, ny, nz, h, N, X, XY } = g, d = new Float32Array(N), neg = new Uint8Array(N), src = new Int32Array(N).fill(-1);
  const ox = (lo[0] + hi[0]) / 2 - (nx - 1) * h / 2, oy = (lo[1] + hi[1]) / 2 - (ny - 1) * h / 2, oz = (lo[2] + hi[2]) / 2 - (nz - 1) * h / 2, B = 4;
  for (let K = 0; K < nz; K += B) for (let J = 0; J < ny; J += B) for (let I = 0; I < nx; I += B) {
    const m = f(ox + (I + 1.5) * h, oy + (J + 1.5) * h, oz + (K + 1.5) * h) / h, all = abs(m) < 9;
    for (let k = K; k < min(nz, K + B); k++) for (let j = J; j < min(ny, J + B); j++) for (let i = I, p = i + j * X + k * XY; i < min(nx, I + B); i++, p++) { const v = all ? f(ox + i * h, oy + j * h, oz + k * h) / h : m; d[p] = v; if (v < 0) neg[p] = 1; }
  }
  const F = d.slice(); let pts = new Float32Array(3e5), M = 0;
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1, p = i + j * X + k * XY; i < nx - 1; i++, p++) {
    const v = F[p]; if (abs(v) > 4) continue;
    const l = sqrt((F[p + 1] - F[p - 1]) ** 2 + (F[p + X] - F[p - X]) ** 2 + (F[p + XY] - F[p - XY]) ** 2) / 2; if (abs(v) > 2.3 * max(l, .3)) continue;
    const best = foot(g, F, i, j, k);
    if (best < 9) { if (3 * M + 3 > pts.length) { const o = pts; pts = new Float32Array(2 * o.length); pts.set(o); } src[p] = M; pts[3 * M] = CX; pts[3 * M + 1] = CY; pts[3 * M++ + 2] = CZ; d[p] = sqrt(best); }
  }
  spread(g, d, src, pts.subarray(0, 3 * M), neg);
  return solid(g, d);
}

// ---- from triangles: pos (x, y, z in any unit), idx (three per triangle, or null) ----
function nearest(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) { // nearest point of a triangle, returns the distance squared
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; let v = 0, w = 0;
  if (d1 > 0 || d2 > 0) {
    const bpx = px - bx, bpy = py - by, bpz = pz - bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) v = 1;
    else { const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3 || 1);
      else { const cpx = px - cx, cpy = py - cy, cpz = pz - cz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
        if (d6 >= 0 && d5 <= d6) w = 1;
        else { const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6 || 1);
          else { const va = d3 * d6 - d5 * d4;
            if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + d5 - d6 || 1); v = 1 - w; }
            else { const q = 1 / (va + vb + vc || 1); v = vb * q; w = vc * q; } } } } }
  }
  CX = ax + abx * v + acx * w; CY = ay + aby * v + acy * w; CZ = az + abz * v + acz * w;
  return (px - CX) ** 2 + (py - CY) ** 2 + (pz - CZ) ** 2;
}

const pow2 = n => 1 << 32 - Math.clz32(max(1, n - 1));
const mix = (a, b, c) => { let h = Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca6b) ^ Math.imul(c, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ h >>> 13) >>> 0; };

// which corner is which: corners that round to the same step of 1/q get the same number. first: one corner of each
function weld(tri, T, q) {
  const C = 3 * T, id = new Int32Array(C), mask = pow2(C * 1.6) - 1, table = new Int32Array(mask + 1).fill(-1), kx = new Int32Array(C), ky = new Int32Array(C), kz = new Int32Array(C), first = new Int32Array(C); let W = 0;
  for (let c = 0; c < C; c++) { const x = round(tri[3 * c] * q), y = round(tri[3 * c + 1] * q), z = round(tri[3 * c + 2] * q); let s = mix(x, y, z) & mask, w;
    while ((w = table[s]) >= 0 && (kx[w] !== x || ky[w] !== y || kz[w] !== z)) s = s + 1 & mask;
    if (w < 0) { w = table[s] = W++; kx[w] = x; ky[w] = y; kz[w] = z; first[w] = c; } id[c] = w; }
  return { id, first, W, mask };
}

// a scan with millions of triangles far smaller than a voxel: corners closer than .7 voxel are averaged into one
function thinOut(tri, T) {
  const { id, W } = weld(tri, T, 1 / .7), m = new Float64Array(4 * W); let n = 0;
  for (let c = 0; c < 3 * T; c++) { const w = 4 * id[c]; for (let a = 0; a < 3; a++) m[w + a] += tri[3 * c + a]; m[w + 3]++; }
  for (let t = 0; t < T; t++) { const i = id[3 * t], j = id[3 * t + 1], k = id[3 * t + 2]; if (i === j || j === k || i === k) continue; for (const w of [i, j, k]) for (let a = 0; a < 3; a++) tri[n++] = m[4 * w + a] / m[4 * w + 3]; }
  return n ? tri.slice(0, n) : tri;
}

// Corners in the same place become one corner. Then openings are closed where that clearly leaves a body: a scan with an open base,
// a head cut off at the neck. A bowl, a cloth or a plate with holes stays the sheet it is.
function close(tri, T, diag) {
  const { id, first, W, mask } = weld(tri, T, 1e5 / diag), size = mask + 1;
  const ea = new Int32Array(size).fill(-1), eb = new Int32Array(size), en = new Uint8Array(size), up = new Int32Array(W).map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < T; t++) { const i = id[3 * t], j = id[3 * t + 1], k = id[3 * t + 2]; if (i === j || j === k || i === k) continue;
    up[root(i)] = root(j); up[root(k)] = root(j);
    for (let e = 0; e < 3; e++) { const u = e ? e > 1 ? k : j : i, v = e ? e > 1 ? i : k : j, a = min(u, v), b = max(u, v); let s = mix(a, b, 7) & mask; while (ea[s] >= 0 && (ea[s] !== a || eb[s] !== b)) s = s + 1 & mask; ea[s] = a; eb[s] = b; en[s] ^= 1; } }
  const open = new Map(); let E = 0; for (let s = 0; s < size; s++) if (en[s]) { E++; const a = ea[s], b = eb[s]; (open.get(a) || open.set(a, []).get(a)).push(b); (open.get(b) || open.set(b, []).get(b)).push(a); if (E > 3e5) return tri; }
  if (!E) return tri;
  const part = new Map(), P = w => { const r = root(w); return part.get(r) || part.set(r, { area: 0, lo: FAR, hi: -FAR, loops: [] }).get(r); }, xyz = w => { const c = 3 * first[w]; return [tri[c], tri[c + 1], tri[c + 2]]; };
  for (const [a0] of open) { if (open.get(a0).length) P(a0); }
  for (let t = 0; t < T; t++) { const o = part.get(root(id[3 * t])); if (!o) continue; const c = 9 * t, ux = tri[c + 3] - tri[c], uy = tri[c + 4] - tri[c + 1], uz = tri[c + 5] - tri[c + 2], vx = tri[c + 6] - tri[c], vy = tri[c + 7] - tri[c + 1], vz = tri[c + 8] - tri[c + 2];
    o.area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; for (let k = 1; k < 9; k += 3) { o.lo = min(o.lo, tri[c + k]); o.hi = max(o.hi, tri[c + k]); } }
  const cut = (a, b) => { const l = open.get(a), i = l.indexOf(b); l[i] = l[l.length - 1]; l.pop(); };
  for (const [a0, l0] of open) while (l0.length) { const loop = []; let a = a0; for (;;) { const l = open.get(a); if (!l.length) break; const b = l[l.length - 1]; cut(a, b); cut(b, a); loop.push(xyz(a)); a = b; if (a === a0) break; } P(a0).loops.push({ loop, shut: a === a0 }); }
  const add = [];
  for (const o of part.values()) { let sum = 0;
    const all = o.loops.every(l => { const L = l.loop, m = [0, 0, 0], A = [0, 0, 0]; if (!l.shut || L.length < 3) return L.length < 3;
      for (const p of L) for (let a = 0; a < 3; a++) m[a] += p[a] / L.length;
      for (let i = 0; i < L.length; i++) { const p = L[i], r = L[(i + 1) % L.length]; for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3; A[a] += ((p[b] - m[b]) * (r[c] - m[c]) - (p[c] - m[c]) * (r[b] - m[b])) / 2; } }
      const S = Math.hypot(...A); l.m = m; sum += S; return S < .12 * o.area || S < .35 * o.area && abs(A[1]) > .8 * S && m[1] < o.lo + .2 * (o.hi - o.lo); });
    if (all && sum < .4 * o.area) for (const { loop: L, m } of o.loops) if (m) for (let i = 0; i < L.length; i++) add.push(...L[i], ...L[(i + 1) % L.length], ...m);
  }
  if (!add.length) return tri; const out = new Float32Array(9 * T + add.length); out.set(tri); out.set(add, 9 * T); return out;
}

export function fromMesh(pos, idx, budget, longest) {
  const T0 = floor((idx ? idx.length : pos.length / 3) / 3), I = Infinity, lo = [I, I, I], hi = [-I, -I, -I]; let tri = new Float32Array(9 * T0), T = 0;
  for (let t = 0; t < T0; t++) { let ok = true; for (let c = 0; c < 3; c++) { const v = 3 * (idx ? idx[3 * t + c] : 3 * t + c); for (let a = 0; a < 3; a++) { const q = pos[v + a]; if (!(abs(q) < 1e30)) ok = false; tri[9 * T + 3 * c + a] = q; } }
    if (!ok) continue; for (let c = 0; c < 9; c++) { const q = tri[9 * T + c], a = c % 3; if (q < lo[a]) lo[a] = q; if (q > hi[a]) hi[a] = q; } T++; }
  const span = max(...hi.map((v, a) => v - lo[a])); if (!T || !(span > 0)) throw new Error('That model has no surface to paint.');
  const scale = longest / span, g = room(hi.map((v, a) => (v - lo[a]) * scale), budget), { nx, ny, nz, h, N, X, XY } = g, dim = [nx, ny, nz], s0 = scale / h;
  for (let c = 0; c < 9 * T; c++) { const a = c % 3; tri[c] = (tri[c] - (lo[a] + hi[a]) / 2) * s0 + (dim[a] - 1) / 2; }
  if (T < T0) tri = tri.slice(0, 9 * T); if (T > 5e5) { tri = thinOut(tri, T); T = tri.length / 9; } tri = close(tri, T, span * s0); T = tri.length / 9;

  // distance to every triangle near it, and which grid lines a triangle cuts between two voxels (wall: bit 0 x, 1 y, 2 z)
  const B = 2.3, d = new Float32Array(N).fill(B * B), src = new Int32Array(N).fill(-1), wall = new Uint8Array(N), step = [1, X, XY], n = [0, 0, 0], A = [0, 0, 0], q = new Float64Array(9);
  for (let t = 0; t < T; t++) {
    for (let c = 0; c < 9; c++) q[c] = tri[9 * t + c]; const [ax, ay, az, bx, by, bz, cx, cy, cz] = q;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az; n[0] = uy * vz - uz * vy; n[1] = uz * vx - ux * vz; n[2] = ux * vy - uy * vx;
    const l = sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]), flat = l > 1e-9, a = flat ? n[0] / l : 0, b = flat ? n[1] / l : 0, c = flat ? n[2] / l : 0, o = a * ax + b * ay + c * az;
    const mx = (ax + bx + cx) / 3, my = (ay + by + cy) / 3, mz = (az + bz + cz) / 3, R = max((ax - mx) ** 2 + (ay - my) ** 2 + (az - mz) ** 2, (bx - mx) ** 2 + (by - my) ** 2 + (bz - mz) ** 2, (cx - mx) ** 2 + (cy - my) ** 2 + (cz - mz) ** 2);
    const x0 = max(0, ceil(min(ax, bx, cx) - B)), x1 = min(nx - 1, floor(max(ax, bx, cx) + B)), y0 = max(0, ceil(min(ay, by, cy) - B)), y1 = min(ny - 1, floor(max(ay, by, cy) + B)), z0 = max(0, ceil(min(az, bz, cz) - B)), z1 = min(nz - 1, floor(max(az, bz, cz) + B)), steep = abs(a) > .02;
    for (let k = z0; k <= z1; k++) for (let j = y0; j <= y1; j++) { const e = b * j + c * k - o; let i0 = x0, i1 = x1;
      if (steep) { const r = (-B - e) / a, s = (B - e) / a; i0 = max(i0, ceil(min(r, s))); i1 = min(i1, floor(max(r, s))); } else if (abs(e) > B + .02 * nx) continue;
      const yz = 2 * R - (j - my) ** 2 - (k - mz) ** 2;
      for (let i = i0, p = i0 + j * X + k * XY; i <= i1; i++, p++) { const cur = d[p], w = a * i + e; if (w * w >= cur || (i - mx) ** 2 - yz > 2 * cur) continue; const r = nearest(i, j, k, ax, ay, az, bx, by, bz, cx, cy, cz); if (r < cur) { d[p] = r; src[p] = t; } } }
    if (flat) for (let m = 0; m < 3; m++) { if (abs(n[m]) < 1e-10) continue; const u = (m + 1) % 3, v = (m + 2) % 3, au = q[u], av = q[v], bu = q[3 + u], bv = q[3 + v], cu = q[6 + u], cv = q[6 + v], sg = n[m] < 0 ? -1 : 1, ep = -1e-5 * (1 + sqrt(R));
      const u0 = max(0, ceil(min(au, bu, cu) - 1e-4)), u1 = min(dim[u] - 1, floor(max(au, bu, cu) + 1e-4)), v0 = max(0, ceil(min(av, bv, cv) - 1e-4)), v1 = min(dim[v] - 1, floor(max(av, bv, cv) + 1e-4)); A[0] = a; A[1] = b; A[2] = c;
      for (let k = v0; k <= v1; k++) for (let j = u0; j <= u1; j++) { if (sg * ((bu - au) * (k - av) - (bv - av) * (j - au)) < ep || sg * ((cu - bu) * (k - bv) - (cv - bv) * (j - bu)) < ep || sg * ((au - cu) * (k - cv) - (av - cv) * (j - cu)) < ep) continue;
        const w = floor(max(min(q[m], q[3 + m], q[6 + m]), min(max(q[m], q[3 + m], q[6 + m]), (o - A[u] * j - A[v] * k) / A[m]))); if (w >= 0 && w < dim[m] - 1) wall[w * step[m] + j * step[u] + k * step[v]] |= 1 << m; } }
  }

  // Outside (1) is what the air reaches from the edge of the box without squeezing through gaps of a voxel and a half, the rest is inside (2).
  // Voxels against the surface then join whichever side they touch with no triangle between them.
  const side = new Uint8Array(N), Q = new Int32Array(N), NEAR = .75 * .75; let head = 0, tail = 0;
  const go = (from, to, keep) => { head = from; while (head < tail) { const p = Q[head++], s = side[p], i = p % X, k = floor(p / XY), j = (p - k * XY) / X | 0;
    if (i) keep(p - 1, s, wall[p - 1] & 1); if (i < nx - 1) keep(p + 1, s, wall[p] & 1); if (j) keep(p - X, s, wall[p - X] & 2); if (j < ny - 1) keep(p + X, s, wall[p] & 2); if (k) keep(p - XY, s, wall[p - XY] & 4); if (k < nz - 1) keep(p + XY, s, wall[p] & 4); } };
  side[0] = 1; Q[tail++] = 0; go(0, 0, p => { if (!side[p] && d[p] > NEAR) { side[p] = 1; Q[tail++] = p; } });
  for (let p = 0; p < N; p++) if (!side[p] && d[p] > NEAR) { side[p] = 2; Q[tail++] = p; }
  go(0, 0, (p, s, w) => { if (!side[p] && !w) { side[p] = s; Q[tail++] = p; } });
  for (let p = 0; p < N; p++) if (!side[p]) side[p] = 2;

  // nearest points of the voxels near the surface
  let M = 0; for (let p = 0; p < N; p++) if (src[p] >= 0) M++;
  const at = new Int32Array(M), c = new Float32Array(3 * M), out = new Float32Array(3 * M), T1 = new Float32Array(M); M = 0;
  for (let k = 0, p = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, p++) { const t = src[p]; if (t < 0) continue; const a = 9 * t;
    const r = sqrt(nearest(i, j, k, tri[a], tri[a + 1], tri[a + 2], tri[a + 3], tri[a + 4], tri[a + 5], tri[a + 6], tri[a + 7], tri[a + 8])), s = side[p] === 1 ? 1 : -1;
    c[3 * M] = CX; c[3 * M + 1] = CY; c[3 * M + 2] = CZ; d[p] = r;
    if (r > 1e-3) { out[3 * M] = s * (i - CX) / r; out[3 * M + 1] = s * (j - CY) / r; out[3 * M + 2] = s * (k - CZ) / r; }
    else { const ux = tri[a + 3] - tri[a], uy = tri[a + 4] - tri[a + 1], uz = tri[a + 5] - tri[a + 2], vx = tri[a + 6] - tri[a], vy = tri[a + 7] - tri[a + 1], vz = tri[a + 8] - tri[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = sqrt(x * x + y * y + z * z) || 1; out[3 * M] = x / l; out[3 * M + 1] = y / l; out[3 * M + 2] = z / l; }
    src[p] = M; at[M++] = p; }
  // where inside meets air with no triangle between (a crack, a tiny hole) the surface runs halfway
  for (let k = 0, p = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, p++) for (let m = 0; m < 3; m++) { if ((m ? m > 1 ? k : j : i) === dim[m] - 1) continue;
    const r = p + step[m]; if (side[p] === side[r] || wall[p] & 1 << m) continue;
    for (const [v, w] of [[p, .5], [r, -.5]]) { const s = src[v], e = v === p ? 0 : 1; if (s < 0 || d[v] <= .5) continue; d[v] = .5; c[3 * s] = i; c[3 * s + 1] = j; c[3 * s + 2] = k; c[3 * s + m] += e + w; out[3 * s] = out[3 * s + 1] = out[3 * s + 2] = 0; out[3 * s + m] = (side[p] === 1 ? -1 : 1); } }

  // Anything thinner than two voxels would fall through the grid or look ragged: find air on two opposite sides of the same bit of surface
  // and push the surface out by what is missing, fading into the thicker parts.
  const THIN = 2, off = []; for (let z = -3; z <= 3; z++) for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y + z * z <= 11 && (x || y || z)) off.push(x, y, z);
  let thin = false;
  for (let m = 0; m < M; m++) { const p = at[m]; if (side[p] !== 1 || d[p] > .9 || d[p] < 1e-3) continue; const i = p % X, k = floor(p / XY), j = (p - k * XY) / X | 0, a = out[3 * m], b = out[3 * m + 1], e = out[3 * m + 2]; if (i < 3 || j < 3 || k < 3 || i > nx - 4 || j > ny - 4 || k > nz - 4) continue;
    let s = THIN; for (let o = 0; o < off.length; o += 3) { const x = off[o], y = off[o + 1], z = off[o + 2]; if (x * a + y * b + z * e > .3) continue; const r = p + x + y * X + z * XY; if (side[r] !== 1 || d[r] > .9 || d[r] < 1e-3) continue; const w = src[r];
      if (out[3 * w] * a + out[3 * w + 1] * b + out[3 * w + 2] * e > -.5) continue; const u = c[3 * m] - c[3 * w], v = c[3 * m + 1] - c[3 * w + 1], t = c[3 * m + 2] - c[3 * w + 2], f = u * a + v * b + t * e; if (f < -1e-3) continue; const q = f + .5 * sqrt(max(0, u * u + v * v + t * t - f * f)); if (q < s) s = q; }
    if (s < THIN) { T1[m] = (THIN - s) / 2; thin = true; } }
  if (thin) {
    const T2 = new Float32Array(M), ring = off.length; for (let pass = 0; pass < 4; pass++) { const from = pass & 1 ? T2 : T1, to = pass & 1 ? T1 : T2;
      for (let m = 0; m < M; m++) { const p = at[m]; if (d[p] > 1.3) continue; let s = from[m], w = 1; for (let o = 0; o < ring; o += 3) { const x = off[o], y = off[o + 1], z = off[o + 2]; if (abs(x) > 1 || abs(y) > 1 || abs(z) > 1) continue; const r = p + x + y * X + z * XY; if (r < 0 || r >= N) continue; const v = src[r]; if (v < 0 || d[r] > 1.3) continue; if (pass < 2) s = max(s, from[v]); else { s += from[v]; w++; } } to[m] = s / w; } }
  }

  // inside a joint of two parts the hidden walls do not count: a voxel inside keeps its nearest point only if there is air next to it
  const neg = new Uint8Array(N), keep = new Float32Array(3 * M), to = new Int32Array(M).fill(-1); let K = 0; for (let p = 0; p < N; p++) neg[p] = side[p] === 2 ? 1 : 0;
  for (let m = 0; m < M; m++) { const p = at[m], x = c[3 * m], y = c[3 * m + 1], z = c[3 * m + 2], i = min(nx - 2, max(0, floor(x))), j = min(ny - 2, max(0, floor(y))), k = min(nz - 2, max(0, floor(z))); let air = side[p] === 1, t = 0, w = 0;
    for (let o = 0; o < 8; o++) { const u = o & 1, v = o >> 1 & 1, e = o >> 2, r = i + u + (j + v) * X + (k + e) * XY; if (side[r] === 1) air = true; const s = thin ? src[r] : -1; if (s >= 0) { const q = (1 - abs(x - i - u)) * (1 - abs(y - j - v)) * (1 - abs(z - k - e)) + 1e-6; t += T1[s] * q; w += q; } }
    if (!air) continue;
    t = w ? t / w : 0; const f = (neg[p] ? -d[p] : d[p]) - t; neg[p] = f < 0 ? 1 : 0; d[p] = abs(f); keep[3 * K] = x + out[3 * m] * t; keep[3 * K + 1] = y + out[3 * m + 1] * t; keep[3 * K + 2] = z + out[3 * m + 2] * t; to[m] = K++; }
  for (let m = 0; m < M; m++) src[at[m]] = to[m];
  if (!K) throw new Error('That model has no surface to paint.');
  // Along such a joint the surface is ragged by half a voxel. There it is smoothed a little and measured again.
  const seam = []; for (let m = 0; m < M; m++) if (to[m] < 0) { const p = at[m], i = p % X, k = floor(p / XY), j = (p - k * XY) / X | 0; let b = 9; if (i < 4 || j < 4 || k < 4 || i > nx - 5 || j > ny - 5 || k > nz - 5) continue;
    for (let o = 0; o < off.length; o += 3) { const q = 3 * src[p + off[o] + off[o + 1] * X + off[o + 2] * XY]; if (q >= 0) { const e = (i - keep[q]) ** 2 + (j - keep[q + 1]) ** 2 + (k - keep[q + 2]) ** 2; if (e < b) b = e; } } d[p] = sqrt(b); if (b < 4) seam.push(p); }
  let pts = keep.subarray(0, 3 * K);
  if (seam.length) { const F = new Float32Array(N), near = new Uint8Array(N), zone = []; for (let p = 0; p < N; p++) F[p] = (neg[p] ? -1 : 1) * min(3, d[p]);
    for (const p of seam) for (let o = 0; o < off.length; o += 3) { const q = p + off[o] + off[o + 1] * X + off[o + 2] * XY; if (!near[q]) { near[q] = 1; zone.push(q); } }
    const soft = new Float32Array(zone.length), was = Float32Array.from(zone, q => F[q]), more = [], edge = q => { const i = q % X, k = floor(q / XY), j = (q - k * XY) / X | 0; return i < 1 || j < 1 || k < 1 || i > nx - 2 || j > ny - 2 || k > nz - 2; };
    for (let pass = 0; pass < 3; pass++) { zone.forEach((q, n) => { if (edge(q)) { soft[n] = F[q]; return; } let s = 0; for (let z = -1; z < 2; z++) for (let y = -1; y < 2; y++) { const r = q + y * X + z * XY; s += (2 * F[r] + F[r - 1] + F[r + 1]) * (2 - abs(y)) * (2 - abs(z)); } soft[n] = min(s / 64, was[n] + .1); }); // may fill a groove, may not wear a thin part away
      zone.forEach((q, n) => { F[q] = soft[n]; }); }
    for (const p of zone) { const k = floor(p / XY), j = (p - k * XY) / X | 0, b = abs(F[p]) < 2.3 ? foot(g, F, p % X, j, k) : FAR; neg[p] = F[p] < 0 ? 1 : 0; if (b < 9) { src[p] = K + more.length / 3; more.push(CX, CY, CZ); d[p] = sqrt(b); } else src[p] = -1; }
    const all = new Float32Array(3 * K + more.length); all.set(pts); all.set(more, 3 * K); pts = all; }
  spread(g, d, src, pts, neg);
  return solid(g, d);
}
