// Turns one picture into a mip chain, cover-cropped to the wall, compressed as BC1 (DXT1) when the
// graphics card can read it: a hundred 2048 px layers then need ~180 MB of video memory instead of 1.4 GB.
// Phones read ETC2 instead (same size). Without either it returns plain RGB565 pixels at a smaller size.

function levels(w, h) { return Math.floor(Math.log2(Math.max(w, h))) + 1; }

function halve(src, w, h) {
  const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.min(w - 1, x * 2), x1 = Math.min(w - 1, x * 2 + 1), y0 = Math.min(h - 1, y * 2), y1 = Math.min(h - 1, y * 2 + 1);
    const a = (y0 * w + x0) * 4, b = (y0 * w + x1) * 4, c = (y1 * w + x0) * 4, d = (y1 * w + x1) * 4, o = (y * W + x) * 4;
    out[o] = (src[a] + src[b] + src[c] + src[d] + 2) >> 2;
    out[o + 1] = (src[a + 1] + src[b + 1] + src[c + 1] + src[d + 1] + 2) >> 2;
    out[o + 2] = (src[a + 2] + src[b + 2] + src[c + 2] + src[d + 2] + 2) >> 2;
    out[o + 3] = 255;
  }
  return [out, W, H];
}

const to565 = (r, g, b) => ((r * 31 + 127) / 255 | 0) << 11 | ((g * 63 + 127) / 255 | 0) << 5 | ((b * 31 + 127) / 255 | 0);

// range fit along the block's longest colour axis
function bc1(px, w, h) {
  const bw = (w + 3) >> 2, bh = (h + 3) >> 2, out = new Uint8Array(bw * bh * 8), dv = new DataView(out.buffer);
  const R = new Uint8Array(16), G = new Uint8Array(16), B = new Uint8Array(16);
  let o = 0;
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++, o += 8) {
    let mr = 0, mg = 0, mb = 0;
    for (let i = 0; i < 16; i++) {
      const x = Math.min(w - 1, bx * 4 + (i & 3)), y = Math.min(h - 1, by * 4 + (i >> 2)), p = (y * w + x) * 4;
      mr += R[i] = px[p]; mg += G[i] = px[p + 1]; mb += B[i] = px[p + 2];
    }
    mr /= 16; mg /= 16; mb /= 16;
    let rr = 0, rg = 0, rb = 0, gg = 0, gb = 0, bb = 0;
    for (let i = 0; i < 16; i++) {
      const r = R[i] - mr, g = G[i] - mg, b = B[i] - mb;
      rr += r * r; rg += r * g; rb += r * b; gg += g * g; gb += g * b; bb += b * b;
    }
    let ax = 1, ay = 1, az = 1;
    for (let k = 0; k < 3; k++) {
      const x = ax * rr + ay * rg + az * rb, y = ax * rg + ay * gg + az * gb, z = ax * rb + ay * gb + az * bb;
      const m = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) || 1; ax = x / m; ay = y / m; az = z / m;
    }
    let lo = 1e9, hi = -1e9; const il = ax * ax + ay * ay + az * az || 1;
    for (let i = 0; i < 16; i++) { const t = ((R[i] - mr) * ax + (G[i] - mg) * ay + (B[i] - mb) * az) / il; if (t < lo) lo = t; if (t > hi) hi = t; }
    const inset = (hi - lo) / 32; lo += inset; hi -= inset;
    const cl = v => v < 0 ? 0 : v > 255 ? 255 : v;
    let c0 = to565(cl(mr + ax * hi), cl(mg + ay * hi), cl(mb + az * hi)), c1 = to565(cl(mr + ax * lo), cl(mg + ay * lo), cl(mb + az * lo));
    if (c0 < c1) { const t = c0; c0 = c1; c1 = t; }
    dv.setUint16(o, c0, true); dv.setUint16(o + 2, c1, true);
    if (c0 === c1) continue;
    const r0 = (c0 >> 11) * 255 / 31, g0 = (c0 >> 5 & 63) * 255 / 63, b0 = (c0 & 31) * 255 / 31;
    const dr = (c1 >> 11) * 255 / 31 - r0, dg = (c1 >> 5 & 63) * 255 / 63 - g0, db = (c1 & 31) * 255 / 31 - b0;
    const s = 3 / (dr * dr + dg * dg + db * db || 1);
    let bits = 0;
    for (let i = 15; i >= 0; i--) {
      const t = ((R[i] - r0) * dr + (G[i] - g0) * dg + (B[i] - b0) * db) * s;
      bits = bits << 2 | (t < .5 ? 0 : t < 1.5 ? 2 : t < 2.5 ? 3 : 1);
    }
    dv.setUint32(o + 4, bits >>> 0, true);
  }
  return out;
}

// ETC1 blocks, which every ETC2 chip reads: two halves, each one colour with four brightness steps
const STEPS = [[2, 8], [5, 17], [9, 29], [13, 42], [18, 60], [24, 80], [33, 106], [47, 183]];
const HALVES = [0, 1].map(f => [0, 1].map(s => Array.from({ length: 16 }, (_, i) => i).filter(i => (f ? i >> 3 : (i & 3) >> 1) === s))); // pixels of each half, side by side (0) or on top of each other (1)
function etc(px, w, h) {
  const bw = (w + 3) >> 2, bh = (h + 3) >> 2, out = new Uint8Array(bw * bh * 8), P = [new Float32Array(16), new Float32Array(16), new Float32Array(16)], m = new Float32Array(12), q = new Int32Array(6), c = new Int32Array(6); let o = 0;
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++, o += 8) {
    for (let i = 0; i < 16; i++) { const p = (Math.min(h - 1, by * 4 + (i >> 2)) * w + Math.min(w - 1, bx * 4 + (i & 3))) * 4; for (let k = 0; k < 3; k++) P[k][i] = px[p + k]; }
    // the split whose halves differ most in colour leaves the least inside each half
    let flip = 0, best = -1; for (let f = 0; f < 2; f++) { let e = 0; for (let k = 0; k < 3; k++) { for (let s = 0; s < 2; s++) { let t = 0; for (const i of HALVES[f][s]) t += P[k][i]; m[f * 6 + s * 3 + k] = t / 8; } e += (m[f * 6 + k] - m[f * 6 + 3 + k]) ** 2; } if (e > best) { best = e; flip = f; } }
    let near = 1; for (let j = 0; j < 6; j++) q[j] = Math.round(m[flip * 6 + j] * 31 / 255); for (let k = 0; k < 3; k++) { const d = q[k + 3] - q[k]; if (d < -4 || d > 3) near = 0; }
    if (!near) for (let j = 0; j < 6; j++) q[j] = Math.round(m[flip * 6 + j] / 17);
    for (let j = 0; j < 6; j++) c[j] = near ? q[j] << 3 | q[j] >> 2 : q[j] * 17;
    for (let k = 0; k < 3; k++) out[o + k] = near ? q[k] << 3 | (q[k + 3] - q[k] & 7) : q[k] << 4 | q[k + 3];
    let hi = 0, lo = 0, tab = 0;
    for (let s = 0; s < 2; s++) {
      let bt = 0, be = 1e9; const H = HALVES[flip][s], d = i => (P[0][i] - c[s * 3] + P[1][i] - c[s * 3 + 1] + P[2][i] - c[s * 3 + 2]) / 3;
      for (let t = 0; t < 8; t++) { const [a, b] = STEPS[t]; let e = 0; for (const i of H) { const x = Math.abs(d(i)), y = Math.min(Math.abs(x - a), Math.abs(x - b)); e += y * y; } if (e < be) { be = e; bt = t; } }
      const [a, b] = STEPS[bt]; tab |= bt << (s ? 2 : 5);
      for (const i of H) { const x = d(i), n = (i & 3) * 4 + (i >> 2); if (x < 0) hi |= 1 << n; if (Math.abs(x) > (a + b) / 2) lo |= 1 << n; }
    }
    out[o + 3] = tab | near << 1 | flip; out[o + 4] = hi >> 8; out[o + 5] = hi; out[o + 6] = lo >> 8; out[o + 7] = lo;
  }
  return out;
}

function rgb565(px, w, h) {
  const out = new Uint16Array(w * h);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) out[i] = to565(px[p], px[p + 1], px[p + 2]);
  return out;
}

onmessage = async e => {
  const { id, blob, url, w, h, packed, thumbW, thumbH } = e.data;
  try {
    const b = blob || await (await fetch(url)).blob();
    const bmp = await createImageBitmap(b);
    const cover = (W, H) => {
      const k = Math.max(W / bmp.width, H / bmp.height), c = new OffscreenCanvas(W, H), g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingQuality = 'high'; g.fillStyle = '#ddd'; g.fillRect(0, 0, W, H);
      g.translate(0, H); g.scale(1, -1);                                   // GL reads bottom row first
      g.drawImage(bmp, (W - bmp.width * k) / 2, (H - bmp.height * k) / 2, bmp.width * k, bmp.height * k);
      return g.getImageData(0, 0, W, H).data;
    };
    let px = cover(w, h), W = w, H = h; const mips = [], n = levels(w, h);
    for (let l = 0; l < n; l++) { mips.push(packed === 'bc1' ? bc1(px, W, H) : packed === 'etc' ? etc(px, W, H) : rgb565(px, W, H)); if (l < n - 1) [px, W, H] = halve(px, W, H); }
    const thumb = thumbW ? new Uint8Array(cover(thumbW, thumbH).buffer) : null;
    bmp.close();
    postMessage({ id, mips, thumb }, [...mips.map(m => m.buffer), ...(thumb ? [thumb.buffer] : [])]);
  } catch (err) { postMessage({ id, error: String(err && err.message || err) }); }
};
