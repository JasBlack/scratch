// Getting a graphics card and keeping it. Phones have little memory for pictures: when a page takes too much, the browser
// drops its 3D, and after two losses within two minutes Chromium refuses this site any 3D until the two minutes are over.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const $ = s => document.querySelector(s);
export const boot = msg => { const e = $('#bootText'); if (e) e.textContent = msg; };
export const fail = (msg, why = '') => { document.body.classList.remove('ready'); document.body.classList.add('failed'); boot(msg); const w = $('#bootWhy'); if (w) w.textContent = why && 'the browser says: ' + why; const b = $('#again'); if (b) b.onclick = () => location.reload(); };

// ── how much a phone gets. Step 0 is where every phone starts, 1 and 2 follow when that was still too much ──
// sim: wall texture. photo: with and without a compressed format. tex: longest side of any other picture. MB for undo on the wall (undo) and on things (snap). px: map of a thing
const POCKET = [
  { sim: 2048, photo: [1024, 640], tex: 1024, dpr: 1.25, shadowMap: 1024, undo: 48, snap: 24, px: 8e5 },
  { sim: 1536, photo: [768, 512], tex: 512, dpr: 1.1, shadowMap: 1024, undo: 28, snap: 12, px: 5e5 },
  { sim: 1280, photo: [512, 384], tex: 512, dpr: 1, shadowMap: 512, undo: 16, snap: 8, px: 3e5 }];
export const pocket = lean => POCKET[Math.min(lean, 2)];

// a visit that ended without a goodbye while the page was in front died of memory: start one step lighter
export function visit(store) {
  const died = store.get('alive', 0), mark = () => store.set('alive', gone || document.hidden ? 0 : 1); let gone = false; if (died) store.set('lean', Math.min(2, store.get('lean', 0) + 1));
  mark(); document.addEventListener('visibilitychange', mark); addEventListener('pagehide', () => { gone = true; mark(); }); addEventListener('pageshow', () => { gone = false; mark(); });
}

// why there is no 3D, asked on a canvas of its own
function reason(store) {
  const c = document.createElement('canvas'); let says = ''; c.addEventListener('webglcontextcreationerror', e => says = e.statusMessage || says);
  const g = c.getContext('webgl2'); if (g) { const n = g.getParameter(g.MAX_TEXTURE_SIZE); g.getExtension('WEBGL_lose_context')?.loseContext(); return { kind: n ? 'odd' : 'hidden', says }; }
  if (!window.WebGL2RenderingContext) return { kind: 'none', says };
  return { kind: /block|context loss/i.test(says) || Date.now() - store.get('lost', 0) < 3e5 ? 'paused' : 'off', says };
}
const TEXT = (kind, phone, brave) => ({
  none: 'This browser has no WebGL2, which the wall needs. Update it, or open the page in a current Chrome, Edge, Firefox or Safari.',
  hidden: brave ? 'Brave is hiding 3D from this page. Tap the lion next to the address and set fingerprinting to standard, or turn Shields off for this page. Then try again.' : 'A privacy setting or extension is hiding 3D from this page. Allow it here, then try again.',
  paused: 'The browser paused 3D here because the graphics crashed, most likely from too little memory. The pause ends after about two minutes and this page keeps trying by itself. Closing other tabs helps.',
  off: 'The browser did not start 3D. Close other tabs, then close the browser completely and open it again. ' + (phone ? 'If that changes nothing, restart the phone.' : 'If that changes nothing, turn on graphics acceleration in its settings.'),
})[kind];

export async function openCard(canvas, store, phone) {
  const make = soft => new THREE.WebGLRenderer({ canvas, stencil: false, antialias: !soft, powerPreference: soft ? 'default' : 'high-performance' }), brave = !!navigator.brave;
  for (let n = 0, t0 = Date.now(); ; n++) {
    for (const soft of [false, true]) try { const r = make(soft); document.body.classList.remove('failed'); boot('building the wall'); return r; } catch (e) { /* asked again, for less */ }
    const { kind, says } = reason(store); fail(TEXT(kind === 'odd' ? 'off' : kind, phone, brave), says); if (kind === 'none' || kind === 'hidden' || Date.now() - t0 > 6e5) return null;
    await new Promise(res => { const go = () => { if (document.hidden) return; clearTimeout(t); document.removeEventListener('visibilitychange', go); res(); }, t = setTimeout(go, 6000); document.addEventListener('visibilitychange', go); });
  }
}

// the card was taken away. In the background that is normal on a phone; in front it means too much memory, so the next start is lighter
export function onLoss(canvas, store, qName) {
  let shown = 0; document.addEventListener('visibilitychange', () => { if (!document.hidden) shown = Date.now(); });
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault(); if (canvas.dataset.lost) return; canvas.dataset.lost = 1; document.body.classList.remove('ready');
    const again = () => { const u = new URL(location.href), had = u.searchParams.has('q'); u.searchParams.delete('q'); had && next ? location.replace(u) : location.reload(); }, away = document.hidden || shown && Date.now() - shown < 2000; let next = null;
    if (away) { boot('the browser took the graphics back while you were away, starting again'); if (!document.hidden) return setTimeout(again, 700); return document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); }); }
    const lean = store.get('lean', 0); store.set('lost', Date.now()); next = { ultra: 'high', high: 'light' }[qName]; if (!next && lean >= 2) return fail('The graphics stopped, even on the lightest wall. Close other tabs and try again.');
    boot('lighter wall for this graphics card'); if (next) store.set('quality', next); else store.set('lean', lean + 1); if (next ? store.get('quality', null) !== next : store.get('lean', 0) !== lean + 1) return fail('The graphics card ran out of memory. Close other tabs and try again.');
    setTimeout(again, 700);
  });
}

// ── pictures no larger than the plan allows ──
export const LIMIT = { tex: 0 }; const seen = new WeakSet();
export function fit(t) {
  const m = t.image, w = m?.width, h = m?.height, k = LIMIT.tex / Math.max(w, h); if (!LIMIT.tex || !(k < 1) || seen.has(t.source)) return t; seen.add(t.source);
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(m, 0, 0, c.width, c.height); t.image = c; m.close?.(); t.needsUpdate = true; return t;
}
export const models = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(p => ({ name: 'fit', afterRoot: async () => { for (const o of p.associations.keys()) if (o.isTexture) fit(o); } }));
