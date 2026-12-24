// Which sculptures float in a place, and where. The gallery has them all, the other places have room for one.
import * as THREE from 'three';
import { Solid } from './carve.js';
import { SHAPES, bake, readModel } from './shapes.js';

const DETAIL = { light: 128, high: 192, ultra: 256 };

export function setupShapes(A) {
  const S = A.street, baked = new Map(), D = DETAIL[A.qName] || 192; let job = 0; A.SHAPES = SHAPES;
  const get = id => { if (!baked.has(id)) { const p = bake(id, D); p.catch(() => baked.delete(id)); baked.set(id, p); } return baked.get(id); };
  const many = () => S.stands.length > 1;
  A.takeAway = s => { if (A.on() === s) A.leave(); if (A.roam.focus === s) A.roam.focus = null; for (const k of A.hand.stuck.filter(k => k.on === s)) { A.scene.remove(k.m); A.hand.stuck.splice(A.hand.stuck.indexOf(k), 1); } A.solids.splice(A.solids.indexOf(s), 1); s.dispose(); A.renderer.resetState(); };
  function stand(d, i) { const s = new Solid(A, d); s.shape = d.id; s.part = Math.max(0, SHAPES.findIndex(q => q.id === d.id) + 1) * .17; s.slot = i; s.coats(A.sim.N, A.sim.T); s.home = S.stands[i].clone(); s.turn = i * 1.3; A.solids.push(s); A.scene.add(s.root); s.pose(); return s; }
  // on coming into a place
  A.setShapes = async () => {
    const me = ++job, id = A.store.get('shape', 'knot'), list = many() ? SHAPES.map((s, i) => [s.id, i]) : SHAPES.some(s => s.id === id) ? [[id, 0]] : [];
    for (const [id, i] of list) { try { const d = await get(id); if (me !== job) return; if (!A.solids.some(s => s.slot === i)) stand(d, i); } catch (e) { console.warn('shape', id, e); } A.ui?.places?.(); A.ui?.shapes?.(); }
  };
  // pick one: go to it where it is already there, else put it on the stand
  A.showShape = async id => {
    const there = A.solids.find(s => s.shape === id); if (there) return A.go(there); if (many()) { const i = SHAPES.findIndex(s => s.id === id); await swap(await get(id), i); } else { if (id) await swap(await get(id), 0); else { for (const s of [...A.solids]) A.takeAway(s); A.goto(-1); } A.store.set('shape', id); }
    A.ui?.places?.(); A.ui?.shapes?.();
  };
  async function swap(d, i) { ++job; for (const s of A.solids.filter(s => s.slot === i)) A.takeAway(s); const s = stand(d, i); A.ui?.places?.(); A.ui?.shapes?.(); A.go(s); return s; }
  A.addModel = async files => { const d = await readModel(files, D); d.id = 'mine'; d.name = 'yours'; const old = A.solids.find(s => s.shape === 'mine'), f = A.roam.focus; await swap(d, old ? old.slot : many() ? (f ? f.slot : 0) : 0); };
}
