// Sculptures to carve: the five that come with the tool, and any 3D model a visitor drops in.
// Both end up as a solid: distance in mm to the surface at every voxel, negative inside (see field.js).
export const SHAPES = ['hollow', 'ribbon', 'stones', 'knot', 'twist'].map(id => ({ id, name: id }));
export const MODEL_EXT = /\.(glb|gltf|obj|stl|ply|fbx)$/i;
export const isModel = f => MODEL_EXT.test(f?.name || '');
const NONE = 'That model has no surface to paint.', BAD = 'That model could not be read.';

// one worker per job, so its memory goes back when it is done
const work = (job, give = []) => new Promise((ok, no) => {
  const w = new Worker(new URL('./shape.worker.js', import.meta.url), { type: 'module' }), end = (f, v) => { w.terminate(); f(v); };
  w.onmessage = e => e.data.error ? end(no, new Error(e.data.error)) : end(ok, e.data.solid); w.onerror = w.onmessageerror = e => { e.preventDefault?.(); end(no, new Error(BAD)); };
  w.postMessage(job, give);
});

export async function bake(id, voxels) { const s = SHAPES.find(s => s.id === id); return { id, name: s?.name || id, ...await work({ form: id, voxels }) }; }

export async function readModel(files, voxels, longest = 720) {
  files = [...files]; const f = files.find(isModel); if (!f) throw new Error('That is not a 3D model. Use a glb, gltf, obj, stl, ply or fbx file.');
  if (!f.size) throw new Error('That file is empty.');
  const kind = f.name.split('.').pop().toLowerCase(), name = f.name.replace(/\.[^.]+$/, '').toLowerCase().slice(0, 40), who = { id: 'model-' + name, name }, buf = await f.arrayBuffer().catch(() => { throw new Error('That file could not be opened.'); });
  if (kind === 'obj' || kind === 'stl' || kind === 'ply') return { ...who, ...await work({ file: buf, kind, voxels, longest }, [buf]) };
  const root = await (kind === 'fbx' ? fbx(buf) : gltf(buf, files)).catch(e => { console.warn(e); throw e.plain ? e : new Error(BAD); }), m = await flatten(root);
  return { ...who, ...await work({ pos: m.pos, idx: m.idx, voxels, longest }, [m.pos.buffer, m.idx.buffer]) };
}

const plain = t => Object.assign(new Error(t), { plain: true });
const NEEDS = 'That model needs its .bin file too. Pick both files together.';

async function fbx(buf) {
  const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js'), { LoadingManager } = await import('three'), m = new LoadingManager(); m.setURLModifier(() => DOT); // no pictures
  const g = new FBXLoader(m).parse(buf, ''); g.updateMatrixWorld(true); return g;
}
const DOT = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

// Only the shape is kept: colours, pictures and movement are thrown out before the loader sees them.
async function gltf(buf, files) {
  const D = new DataView(buf); let json, bin = null;
  if (buf.byteLength > 20 && D.getUint32(0, true) === 0x46546C67) { if (D.getUint32(4, true) !== 2) throw plain('That glb file is an old version. Save it again as glTF 2.');
    for (let p = 12; p + 8 <= buf.byteLength;) { const n = D.getUint32(p, true), t = D.getUint32(p + 4, true), part = buf.slice(p + 8, p + 8 + n); if (t === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(part)); else if (t === 0x004E4942) bin ||= part; p += 8 + n + (-n & 3); } }
  else json = JSON.parse(new TextDecoder().decode(buf));
  if (!json?.meshes?.length) throw plain(NONE);
  for (const k of ['materials', 'textures', 'images', 'samplers', 'animations', 'cameras']) delete json[k];
  for (const m of json.meshes) for (const p of m.primitives) { delete p.material; const a = p.attributes; for (const k in a) if (!/^(POSITION|JOINTS_0|WEIGHTS_0)$/.test(k)) delete a[k]; const d = p.extensions?.KHR_draco_mesh_compression; if (d) for (const k in d.attributes) if (!(k in a)) delete d.attributes[k]; if (p.extensions) delete p.extensions.KHR_materials_variants; for (const t of p.targets || []) for (const k in t) if (k !== 'POSITION') delete t[k]; }
  const uses = JSON.stringify(json.extensionsRequired || []) + JSON.stringify(json.extensionsUsed || []), keep = /^(KHR_draco_mesh_compression|EXT_meshopt_compression|KHR_meshopt_compression|KHR_mesh_quantization|EXT_mesh_gpu_instancing)$/;
  for (const k of ['extensionsUsed', 'extensionsRequired']) if (json[k]) json[k] = json[k].filter(e => keep.test(e)); delete json.extensions?.KHR_lights_punctual; for (const n of json.nodes || []) { delete n.camera; if (n.extensions) delete n.extensions.KHR_lights_punctual; }
  const urls = [], url = d => { const u = URL.createObjectURL(new Blob([d])); urls.push(u); return u; };
  try {
    (json.buffers || []).forEach((b, i) => { if (b.extensions?.EXT_meshopt_compression?.fallback || b.extensions?.KHR_meshopt_compression?.fallback) return; if (!b.uri) { if (i || !bin) throw plain(BAD); b.uri = url(bin); return; } if (/^data:/i.test(b.uri)) return;
      const want = decodeURIComponent(b.uri).split(/[\\/]/).pop().toLowerCase(), f = files.find(f => f.name.toLowerCase() === want); if (!f) throw plain(NEEDS); b.uri = url(f); });
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), L = new GLTFLoader(); let draco = null;
    if (/meshopt/.test(uses)) L.setMeshoptDecoder((await import('three/addons/libs/meshopt_decoder.module.js')).MeshoptDecoder);
    if (/draco/.test(uses)) { const { DRACOLoader } = await import('three/addons/loaders/DRACOLoader.js'); L.setDRACOLoader(draco = new DRACOLoader().setDecoderPath(new URL('../vendor/addons/libs/draco/', import.meta.url).href)); }
    const g = await L.parseAsync(JSON.stringify(json), ''); draco?.dispose(); const s = g.scene || g.scenes[0]; if (!s) throw plain(NONE); s.updateMatrixWorld(true); return s;
  } finally { urls.forEach(u => URL.revokeObjectURL(u)); }
}

// every visible mesh, posed, placed and repeated as in the file, as one heap of triangles
async function flatten(root) {
  const { Vector3, Matrix4 } = await import('three'), v = new Vector3(), M = new Matrix4(), parts = []; let nv = 0, ni = 0, last = performance.now();
  root.traverseVisible(o => { const g = o.geometry, p = g?.attributes?.position; if (!o.isMesh || !p?.count) return; const n = g.index ? g.index.count : p.count, k = o.isInstancedMesh ? o.count : 1; if (n < 3 || !k) return; parts.push([o, p, g.index, n, k]); nv += p.count * k; ni += (n - n % 3) * k; });
  if (!ni) throw new Error(NONE); if (ni > 12e6) throw new Error('That model is too heavy. Try one with fewer than 4 million triangles.');
  const pos = new Float32Array(3 * nv), idx = new Uint32Array(ni); let a = 0, b = 0;
  for (const [o, p, index, n, k] of parts) { const posed = o.isSkinnedMesh || o.morphTargetInfluences?.some(Boolean);
    for (let i = 0; i < k; i++) { M.copy(o.matrixWorld); if (o.isInstancedMesh) { const L = new Matrix4(); o.getMatrixAt(i, L); M.multiply(L); } const base = a / 3;
      for (let j = 0; j < p.count; j++) { if (posed) o.getVertexPosition(j, v); else v.fromBufferAttribute(p, j); v.applyMatrix4(M); pos[a++] = v.x; pos[a++] = v.y; pos[a++] = v.z; if (!(j & 16383) && performance.now() - last > 30) { await new Promise(r => setTimeout(r)); last = performance.now(); } }
      for (let j = 0; j < n - n % 3; j++) idx[b++] = base + (index ? index.getX(j) : j); } }
  return { pos, idx };
}
