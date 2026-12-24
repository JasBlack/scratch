// The bit of street round the wall.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { brickMaterial } from './wall.js';
import { Van } from './van.js';
import { WALL_Y } from './space.js';

export function makeStreet(scene, A) {
  const U = A.wall.userData.u, S = { props: [] }, tl = new THREE.TextureLoader(), R = A.renderer, L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const tex = (f, srgb, rep) => { const t = tl.load('assets/tex/' + f, () => 0, undefined, () => 0); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.repeat.set(...rep); return t; };
  U.uBrick.value = tex('brick_albedo.webp'); U.uBrickN.value = tex('brick_normal.webp');
  const W = 70, plane = (w, h, m) => { const x = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); x.receiveShadow = true; scene.add(x); return x; };
  const back = S.back = plane(W, 7.5, brickMaterial(U, WALL_Y)); back.position.set(0, 3.75, -.0565); back.castShadow = true;
  const ground = (n, size, w, d, x) => { const rep = [w / size, d / size], m = new THREE.MeshStandardMaterial({ map: tex(n + '_albedo.webp', 1, rep), normalMap: tex(n + '_normal.webp', 0, rep), roughness: .93, ...x }); return m; };
  const pave = plane(W, 2.6, ground('pavement', 1.5, W, 2.6)); pave.rotation.x = -Math.PI / 2; pave.position.set(0, 0, 1.24);
  const kerb = new THREE.Mesh(new THREE.BoxGeometry(W, .16, .15), new THREE.MeshStandardMaterial({ color: 0x8d8b86, roughness: .95 })); kerb.position.set(0, -.081, 2.61); kerb.receiveShadow = kerb.castShadow = true; scene.add(kerb);
  const road = plane(W, 9, ground('asphalt_cracked', 2.4, W, 9)); road.rotation.x = -Math.PI / 2; road.position.set(0, -.13, 7.18);
  const load = async (n, fn) => { try { const g = (await L.loadAsync('assets/models/' + n + '.glb')).scene; g.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); fn(g); return g; } catch (e) { return null; } };
  S.load = async () => {
    await load('van', g => { const root = new THREE.Group(); root.add(g); root.rotation.y = Math.PI / 2; root.position.set(4.12, 0, 1.36); scene.add(root); root.updateMatrixWorld(true); S.van = new Van(A, root, A.qName === 'light' ? 2048 : 4096); R.resetState(); A.ui?.places?.(); });
    // name, height in metres, x, z, turn, lift
    const P = [['dumpster', 1.62, -2.35, .92, .06], ['trashbag', .56, -1.28, .42, .7], ['trashbag', .46, -1.02, .74, 2.4], ['shutter_graffiti', 3.05, -4.95, .19, 0], ['cardboard', .66, .55, .62, -.25], ['painttin_open', .19, -.52, .30, .4], ['painttin', .156, -.33, .44, 2.6], ['can', .122, -.12, .36, 1.1], ['can_beer', .122, .98, 1.25, .2], ['can_crushed', .059, -.7, 1.02, .9], ['can_crushed_b', .066, .1, 1.35, 2.2], ['cone', .50, 1.22, 2.05, .3], ['drainpipe', 2.61, 1.62, .06, 0], ['drainpipe', 2.61, 1.62, .06, 0, 2.6], ['door', 2.05, 7.2, .03, 0], ['shutter', 2.6, 11.6, .02, 0], ['shutter_graffiti', 3.05, 15.2, .19, 0], ['dumpster', 1.62, -8.6, .92, .1]];
    const seen = {}, box = new THREE.Box3(); for (const [n, h, x, z, ry, up] of P) { const g = seen[n] ? seen[n].clone() : await load(n, () => 0); if (!g) continue; if (!seen[n]) { box.setFromObject(g); g.scale.multiplyScalar(h / (box.max.y - box.min.y)); seen[n] = g; } const o = new THREE.Group(); o.add(g); o.position.set(x, up || 0, z); o.rotation.y = ry; scene.add(o); S.props.push(o); await new Promise(r => setTimeout(r, 30)); }
    { const o = seen.painttin?.clone(); if (o) { const k = new THREE.Group(); k.add(o); k.rotation.set(0, .6, Math.PI / 2); k.position.set(.18, .066, .55); scene.add(k); } }
  };
  return S;
}
