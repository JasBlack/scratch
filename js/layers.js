// The stack of photographs: loads them, compresses them in workers, keeps them in one texture array,
// and works out how thick each coat of paint is from what the photo shows.
import * as THREE from 'three';

export const TW = 192, TH = 120;          // small copies used for thickness, colours and the list in the panel
const FW = 384, FH = 240;                 // resolution of the thickness field

export class Layers {
  constructor(gl, { w, h, slots, bare = 896 }) {
    this.gl = gl; this.slots = slots;
    const dx = gl.getExtension('WEBGL_compressed_texture_s3tc'), et = !dx && gl.getExtension('WEBGL_compressed_texture_etc'); // computers read the first, phones the second, both half a byte a pixel
    this.packed = dx ? 'bc1' : et ? 'etc' : ''; this.fmt = dx ? dx.COMPRESSED_RGB_S3TC_DXT1_EXT : et ? et.COMPRESSED_RGB8_ETC2 : gl.RGB565; if (!this.packed && w > bare) { w = bare; h = bare * .625; } if (this.packed === 'etc') { w = Math.min(w, 1024); h = Math.min(h, 640); }
    this.w = w; this.h = h; this.levels = Math.floor(Math.log2(Math.max(w, h))) + 1;
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, this.levels, this.fmt, w, h, slots);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    this.photo = new THREE.ExternalTexture(this.tex); this.photo.isDataArrayTexture = true;
    this.small = { value: null }; this.thumbs = []; this.info = []; this.ready = new Uint8Array(slots); this.pending = new Map(); this.id = 0; this.waiting = []; this.done = [];
    const nW = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
    this.workers = Array.from({ length: nW }, () => { const k = new Worker(new URL('./bc1.worker.js', import.meta.url)); k.busy = false; k.onmessage = e => { k.busy = false; this.pump(); this.pending.get(e.data.id)?.(e.data); this.pending.delete(e.data.id); }; return k; });
  }

  job(msg) { return new Promise(res => { const id = ++this.id; this.pending.set(id, res); this.waiting.push({ id, w: this.w, h: this.h, packed: this.packed, ...msg }); this.pump(); }); }
  pump() { for (const k of this.workers) if (!k.busy && this.waiting.length) { k.busy = true; k.postMessage(this.waiting.shift()); } }

  async load(slot, src) {
    const r = await this.job({ ...src, thumbW: TW, thumbH: TH }); if (r.error) throw new Error(r.error);
    if (!this.thumbs[slot]) this.thumbs[slot] = r.thumb;
    await new Promise(res => this.done.push({ slot, mips: r.mips, res }));   // the upload itself happens on the render loop, a little per frame
  }

  // upload finished pictures, at most a couple a frame so the tool never stutters
  tick(n = 1) {
    let any = false; const gl = this.gl;
    while (n-- > 0 && this.done.length) {
      const { slot, mips, res } = this.done.shift(); let w = this.w, h = this.h; any = true;
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 2);
      mips.forEach((m, l) => { if (this.packed) gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY, l, 0, 0, slot, w, h, 1, this.fmt, m);
        else gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, l, 0, 0, slot, w, h, 1, gl.RGB, gl.UNSIGNED_SHORT_5_6_5, m); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); });
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); this.ready[slot] = 1; res();
    }
    return any;
  }

  // the sheet of small copies that ships with the photos (10 across), so thickness and colours are known at once
  async sheet(url, count) {
    const bmp = await createImageBitmap(await (await fetch(url)).blob()), c = new OffscreenCanvas(TW, TH), g = c.getContext('2d', { willReadFrequently: true });
    const cw = bmp.width / 10, ch = cw * TH / TW;
    for (let i = 0; i < count; i++) { g.setTransform(1, 0, 0, -1, 0, TH); g.drawImage(bmp, (i % 10) * cw, Math.floor(i / 10) * ch, cw, ch, 0, 0, TW, TH); this.thumbs[i] = new Uint8Array(g.getImageData(0, 0, TW, TH).data.buffer); }
    // until a photo has arrived its slot is empty: the shaders fall back to this blurry copy
    const d = new Uint8Array(TW * TH * 4 * count); for (let i = 0; i < count; i++) d.set(this.thumbs[i], i * TW * TH * 4);
    const t = this.small.value = new THREE.DataArrayTexture(d, TW, TH, count); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  }
}

// ── thickness of every coat ──
// order[k] = slot of the photo on layer k (k = 0 is the oldest coat, on the wall).
// Bright, saturated areas went on thicker and dark outlines thinner (or the other way round, coat by coat), plus slow
// roller-like unevenness. Summed over a hundred coats this gives the winding contour bands you see when real
// layered paint is sanded flat.
export function buildField(layers, order, T, rough = 1, wide = 1) { // wide = how many small panels fit across the wall
  const N = order.length, n = FW * FH, acc = new Float32Array(n), out = new Uint16Array(n * (N + 1)), v = new Float32Array(n), tmp = new Float32Array(n);
  const half = halfTable(), hash = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  for (let k = 0; k <= N; k++) {
    const o = k * n; for (let i = 0; i < n; i++) out[o + i] = half(acc[i]); if (k === N) break;
    const th = layers.thumbs[order[k]], a = hash(k + 1), sg = hash(k + 77) > .5 ? 1 : -1, ws = hash(k + 31), ph = hash(k + 5) * 100, f1 = (2 + 4 * hash(k + 9)) * wide;
    let sum = 0;
    for (let y = 0, i = 0; y < FH; y++) {
      const ty = Math.min(TH - 1.001, y * TH / FH), y0 = ty | 0, fy = ty - y0;
      for (let x = 0; x < FW; x++, i++) {
        const tx = Math.min(TW - 1.001, x * TW / FW), x0 = tx | 0, fx = tx - x0, p = (y0 * TW + x0) * 4, q = p + TW * 4;
        let L = .5, S = .5;
        if (th) {
          const w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy;
          const R = th[p] * w0 + th[p + 4] * w1 + th[q] * w2 + th[q + 4] * w3, G = th[p + 1] * w0 + th[p + 5] * w1 + th[q + 1] * w2 + th[q + 5] * w3, B = th[p + 2] * w0 + th[p + 6] * w1 + th[q + 2] * w2 + th[q + 6] * w3;
          const mx = Math.max(R, G, B), mn = Math.min(R, G, B); L = (R * .3 + G * .59 + B * .11) / 255; S = (mx - mn) / (mx + 1);
        }
        const roll = Math.sin(x / FW * f1 * 6.28 + ph + Math.sin(y / FH * 5 * wide + ph) * 1.4) * Math.cos(y / FH * f1 * 4.1 + ph * 1.7);
        const t = sg * ((L * (1 - ws) + S * ws) - .5) * (1.1 + a) + roll * .22; v[i] = t; sum += t;
      }
    }
    blur(v, tmp, FW, FH);
    const m = sum / n; for (let i = 0; i < n; i++) acc[i] += T * Math.max(-.62, Math.min(.75, (v[i] - m) * rough));
  }
  return { data: out, w: FW, h: FH };
}

function blur(a, t, w, h) {
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) t[i] = (a[i - (x > 0)] + 2 * a[i] + a[i + (x < w - 1)]) * .25;
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) a[i] = (t[y > 0 ? i - w : i] + 2 * t[i] + t[y < h - 1 ? i + w : i]) * .25;
}
function halfTable() { const f = new Float32Array(1), u = new Uint32Array(f.buffer);
  return x => { f[0] = x; const b = u[0], s = b >>> 16 & 0x8000, e = (b >>> 23 & 255) - 112; if (e <= 0) return s; if (e > 30) return s | 0x7bff; return s | e << 10 | b >>> 13 & 1023; }; }

// per-layer facts for the shader: slot, gloss, undercoat colour
export function layerTable(layers, order) {
  const W = 128, d = new Uint8Array(W * 2 * 4), hash = i => { const x = Math.sin(i * 91.7 + 3.1) * 24634.6345; return x - Math.floor(x); };
  const under = [[236, 233, 226], [222, 219, 210], [198, 196, 190], [240, 238, 234], [150, 150, 148], [226, 214, 188], [38, 38, 40], [246, 244, 240]];
  order.forEach((slot, k) => {
    d.set([slot, hash(k) * 255, hash(k + 40) * 255, 255], k * 4);
    let c = under[Math.floor(hash(k + 9) * under.length)];
    const th = layers.thumbs[slot]; if (th && hash(k + 3) > .72) { const p = (Math.floor(hash(k) * TH) * TW + Math.floor(hash(k + 2) * TW)) * 4; c = [th[p], th[p + 1], th[p + 2]]; }
    d.set([...c, 255], (W + k) * 4);
  });
  const t = new THREE.DataTexture(d, W, 2, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}
