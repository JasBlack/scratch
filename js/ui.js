// Panels, keys, file drops, picture and video export.
import { TOOLS } from './tools.js';
import { setupRecord } from './record.js';
import { clamp } from './space.js';
import { PLACES } from './places.js';
import { isModel } from './shapes.js';

const NAMES = { wall: 'bare wall', painttin: 'paint tin', painttin_open: 'paint tin', trashbag: 'rubbish bag', drainpipe: 'drainpipe' };

const I = { // 24 px line icons
  peel: 'M4 20h9l7-7V4H4zM13 20v-7h7', scraper: 'M12 3v8M9.5 3h5v8h-5zM6 21l1.5-10h9L18 21z', key: 'M8 8m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M11 11l9 9M16 16l2-2M18.500 18.500l2-2', coin: 'M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 8v8M10 10h3M10 16h4', knife: 'M4 20l7-7M9 11l4 4M11 13L20 3l-3.500 10-3.500 2',
  claws: 'M6 4c1 6-1 11-2 16M11 3c1 7 0 12-1 18M16 4c0 7 0 11-1 16M20 6c0 5 0 9-1 13', chisel: 'M10 3h4v8h-4zM9 11h6l-1 7-2 3-2-3z', hammer: 'M4 8h11l4-3v7l-4-2H4zM9 10v11', brush: 'M4 5h16v5H4zM6 10v8M9 10v9M12 10v9M15 10v9M18 10v8', sander: 'M4 18h16M5 15h14v3H5zM8 15v-4a4 4 0 0 1 8 0v4', grinder: 'M7 16m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M10 13l7-8 3 2.500-7 8M7 16h.01',
  router: 'M8 3h8v9H8zM10 12h4v5h-4zM12 17v4M5 6h3M16 6h3', heat: 'M3 5h11v6H8l1 9H5L4 11H3zM17 6c2 1-1 2 1 4M20 5c2 1-1 3 1 5', laser: 'M3 8h9v5H3zM5 13v6M12 10.500h9M17 7l1.500 3.500L17 14', jet: 'M3 12h7M10 9v6M13 12h2M17 12h1M13 9l3-3M13 15l3 3M18 8l2-1M18 16l2 1M20.500 12h.01', acid: 'M8 9h8l1 12H7zM10 9V5h5M15 5h3M10 5V3M5 5h.01M19 3h.01', spray: 'M8 10h8v11H8zM9.500 10V7h5v3M11 7V4h2v3M17 4h.01M19.500 3h.01M19.500 5.500h.01', banger: 'M8 9h8v12H8zM8 13h8M8 17h8M12 9c0-4 4-2 4-6' };
const COLS = ['#f4f4f2', '#111113', '#39ff88', '#b36bff', '#ff2fa8', '#ff3b30', '#ff8a1e', '#ffe21e', '#1ea7ff'];

export function setupUI(A) {
  const $ = s => document.querySelector(s), canvas = $('#view'), hintEl = $('#hint'); let hintT = 0;
  const say = m => window.JB?.toast(m); const lin = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  // tools
  const box = $('#tools'); TOOLS.forEach((t, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = t.id; b.title = t.name; b.setAttribute('aria-label', t.name); b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${I[t.id] || I.key}"/></svg>`; b.onclick = () => A.setTool(t.id); box.append(b); });
  COLS.forEach((h, i) => { const b = document.createElement('button'); b.type = 'button'; b.style.background = h; b.setAttribute('aria-label', 'paint ' + h); b.setAttribute('aria-pressed', i === 2); b.onclick = () => { A.colour = lin(h); for (const o of $('#colours').children) o.setAttribute('aria-pressed', o === b); }; $('#colours').append(b); });
  const size = $('#size'), pow = $('#pow'), map = (lo, hi) => ({ to: x => lo * (hi / lo) ** x, from: v => Math.log(v / lo) / Math.log(hi / lo) });
  const paint = el => window.JB?.paintRange(el);
  function sliders() { const t = A.tool, s = map(...t.sizes), p = map(...t.pows); size.value = s.from(A.size()); pow.value = p.from(A.pow()); paint(size); paint(pow); const w = A.size() * 2; $('#sizeName').textContent = t.what || 'size'; $('#sizeVal').textContent = w < 20 ? w.toFixed(1) + ' mm' : (w / 10).toFixed(1) + ' cm'; $('#powName').textContent = t.powName || 'force'; $('#powVal').textContent = t.powName ? Math.round(A.pow()) : Math.round(A.pow() / t.pow * 100) + '%'; }
  size.oninput = () => { A.sizes[A.tool.id] = map(...A.tool.sizes).to(+size.value); sliders(); A.store.set('sizes2', A.sizes); }; pow.oninput = () => { A.pows[A.tool.id] = map(...A.tool.pows).to(+pow.value); sliders(); A.store.set('pows', A.pows); };
  for (const [el, k] of [[size, 'sizes'], [pow, 'pows']]) el.addEventListener('contextmenu', e => { e.preventDefault(); delete A[k][A.tool.id]; sliders(); A.store.set(k === 'sizes' ? 'sizes2' : k, A[k]); });
  const hint = (html, ms = 6000) => { hintEl.innerHTML = html; hintEl.classList.remove('off'); clearTimeout(hintT); hintT = setTimeout(() => hintEl.classList.add('off'), ms); };

  // the stack drawn as a strip, newest coat on the left
  const strip = $('#strip'), sc = document.createElement('canvas'), mark = document.createElement('i'); strip.append(sc, mark);
  function stack() { if (!A.order) return; const n = A.order.length, w = sc.width = strip.clientWidth * 2 || 440, h = sc.height = strip.clientHeight * 2 || 92, g = sc.getContext('2d'), tmp = document.createElement('canvas'); tmp.width = 192; tmp.height = 120; const tg = tmp.getContext('2d');
    for (let i = 0; i < n; i++) { const th = A.layers.thumbs[A.order[n - 1 - i]]; if (!th) continue; tg.putImageData(new ImageData(new Uint8ClampedArray(th.buffer), 192, 120), 0, 0); const x = i * w / n, ww = w / n + 1, sw = 120 * ww / h; g.save(); g.translate(0, h); g.scale(1, -1); g.drawImage(tmp, 96 - sw / 2, 0, Math.max(1, sw), 120, x, 0, ww, h); g.restore(); } }

  // photos
  const file = $('#file'); $('#add').onclick = () => file.click(); file.onchange = () => { add([...file.files]); file.value = ''; };
  const busy = () => A.rec?.busy && (say(A.rec.writing ? 'Writing the video, one moment' : 'Stop the recording first'), true); // these can't be done over in a take
  async function add(files) {
    if (busy()) return;
    if (files.some(isModel)) return addModel(files);
    files = files.filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|avif|bmp|heic)$/i.test(f.name)); if (!files.length) return say('That will not work here. Photos can be JPG, PNG or WebP, 3D models GLB, OBJ, STL, PLY or FBX.');
    const room = A.layers.slots - A.DEF; if (files.length > room) { say(`Painting the first ${room}: that is the most the wall takes at once.`); files = files.slice(0, room); }
    say(files.length > 1 ? `Painting ${files.length} photos on` : 'Painting it on'); const got = [];
    await Promise.all(files.map(async (f, i) => { const slot = A.DEF + ((A.nextMine = (A.nextMine ?? -1) + 1) % room); A.layers.thumbs[slot] = null; try { await A.layers.load(slot, { blob: f }); got.push({ slot, i }); } catch (e) { say(`${f.name} could not be read. Try saving it as JPG or PNG.`); } }));
    got.sort((a, b) => a.i - b.i); const slots = new Set(got.map(g => g.slot)); A.mine = [...got, ...A.mine.filter(m => !slots.has(m.slot))]; if (!got.length) return; $('#onlyMine').hidden = false; A.repaint();
  }
  // sculptures
  const mf = $('#modelFile'); $('#addModel').onclick = () => { if (!busy()) mf.click(); }; mf.onchange = () => { const f = [...mf.files]; mf.value = ''; if (f.length) add(f); };
  async function addModel(files) { say('Turning your model into marble and paint'); $('#addModel').disabled = true; try { await A.addModel(files); hint('<b>your model</b> · painted like the wall, marble inside. walk round it with <kbd>A</kbd> <kbd>D</kbd>', 9000); } catch (e) { console.warn(e); say(e.message || 'That model could not be read.'); } finally { $('#addModel').disabled = false; } }
  $('#shapes').onclick = async e => { const b = e.target.closest('button'); if (!b || busy() || A.moving) return; b.classList.add('busy'); try { await A.showShape(b.dataset.s || null); if (b.dataset.s) hint('<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the arrow keys walk round it <kbd>right drag</kbd>turn <kbd>wheel</kbd>closer', 9000); } catch (e) { console.warn(e); say('That shape could not be made.'); } finally { b.classList.remove('busy'); } };
  A.addPhotos = add;
  let dragN = 0; addEventListener('dragenter', e => { e.preventDefault(); dragN++; document.body.classList.add('dropping'); }); addEventListener('dragleave', () => { if (--dragN <= 0) document.body.classList.remove('dropping'); }); addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => { e.preventDefault(); dragN = 0; document.body.classList.remove('dropping'); add([...e.dataTransfer.files]); }); addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])]; if (f.length) add(f); });
  $('#onlyMine').onclick = e => { A.onlyMine = !A.onlyMine; e.currentTarget.setAttribute('aria-pressed', A.onlyMine); A.repaint(); };
  $('#shuffle').onclick = () => { const a = Array.from({ length: A.DEF }, (_, i) => i); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } A.shuffled = a; A.repaint(); };
  const thick = $('#thick'); thick.value = A.thick; const tv = () => $('#thickVal').textContent = (+thick.value).toFixed(2) + ' mm'; tv(); thick.oninput = tv; thick.onchange = () => { A.thick = +thick.value; A.store.set('thick', A.thick); A.repaint(); };

  // light
  const az = $('#az'), el = $('#el'); const lv = () => { $('#azVal').textContent = az.value + '°'; $('#elVal').textContent = el.value + '°'; $('#azName').textContent = A.street.P.lamp ? 'lamp from' : 'sun from'; $('#elName').textContent = (A.street.P.lamp ? 'lamp' : 'sun') + ' height off the wall'; }; const light = () => { az.value = A.az; el.value = A.el; lv(); }; light(); az.oninput = el.oninput = () => { A.setSun(+az.value, +el.value); lv(); A.store.set('sun-' + A.street.id, [A.az, A.el]); };

  // more
  for (const p of document.querySelectorAll('button.panel-title')) p.onclick = () => { const s = p.parentElement.classList.toggle('shut'); p.querySelector('span').textContent = s ? '▸' : '▾'; };
  const seg = (root, val) => { for (const b of root.children) b.setAttribute('aria-pressed', (b.dataset.q || b.dataset.s || b.dataset.p) === val); };
  seg($('#quality'), A.qName); $('#quality').onclick = e => { const q = e.target.closest('button')?.dataset.q; if (!q || q === A.qName && !A.store.get('lean', 0)) return; if (busy()) return seg($('#quality'), A.qName); A.store.set('quality', q); A.store.set('lean', 0); say('Rebuilding the wall in ' + q + ' detail'); setTimeout(() => location.reload(), 500); };
  const skins = A.hand.skins || []; $('#skin').parentElement.hidden = skins.length < 2; if (skins.length < 2) $('#skin').parentElement.style.display = 'none'; for (const s of skins) { const b = document.createElement('button'); b.type = 'button'; b.dataset.s = s; b.textContent = s; b.onclick = () => { A.hand.setSkin(s); A.store.set('skin', s); seg($('#skin'), s); }; $('#skin').append(b); } seg($('#skin'), A.hand.skin);
  const mute = () => { const m = A.sound.on; A.sound.mute(m); $('#mute').textContent = m ? 'sound off' : 'sound on'; $('#mute').setAttribute('aria-pressed', m); }; $('#mute').onclick = mute;
  const full = () => { document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.().catch(() => say('Full screen is blocked here')); }; $('#full').onclick = full;
  $('#foldAll').onclick = () => { const s = $('#side').classList.toggle('small'); $('#foldAll').textContent = s ? '▴' : '▾'; }; if (innerWidth <= 850) { $('#side').classList.add('small'); $('#foldAll').textContent = '▴'; }
  $('#credits').onclick = async () => { const d = $('#dlg'), t = $('#credText'); d.showModal(); if (t.childElementCount) return; const line = (p, c) => { const a = document.createElement('a'); a.textContent = c.title || c.name || 'untitled'; const src = (c.source || '').match(/^https:[^\s;]+/); if (src) { a.href = src[0]; a.target = '_blank'; a.rel = 'noopener'; } p.append(a, ` by ${c.author || 'unknown'}, `); const by = /^CC.BY ([\d.]+)/.exec(c.license || ''), url = c.licenseUrl || (by && `https://creativecommons.org/licenses/by/${by[1]}/`); if (url) { const l = document.createElement('a'); l.textContent = c.license; l.href = url; l.target = '_blank'; l.rel = 'noopener'; p.append(l); } else p.append(c.license || ''); if (c.changes) p.append('. ' + c.changes); p.append(document.createElement('br')); };
    const sec = (n, l) => { const h = document.createElement('h3'), p = document.createElement('div'); h.textContent = n; l.forEach(c => line(p, c)); t.append(h, p); }; const intro = document.createElement('p'); intro.textContent = 'Sounds were trimmed and mixed. ' + 'The photos, models and sounds were shared by these people. The photos were cropped and resized to fit the wall.'; t.append(intro);
    sec('graffiti photos', A.photos); try { sec('models and textures', await (await fetch('assets/models/credits.json')).json()); } catch (e) { /* none */ } try { sec('sounds', Object.values(await (await fetch('assets/audio/audio.json')).json()).flatMap(m => (m.credits || [m]))); } catch (e) { /* none */ } };
  $('#dlgClose').onclick = () => $('#dlg').close();

  // out
  const saveFile = A.saveFile = async (blob, name) => { try { const d = window.claude?.use && await window.claude.use('downloads'); if (d) { await d.save({ filename: name, data: blob }); return; } } catch (e) { if (e?.code !== 'unavailable') return; } const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  const save = () => { const { renderer, scene, cam } = A; const h = A.hand.group; if (h) h.visible = false; const d = renderer.getPixelRatio(); renderer.setPixelRatio(Math.min(3, 3200 / innerWidth)); renderer.setSize(innerWidth, innerHeight, false); renderer.render(scene, cam); canvas.toBlob(b => { saveFile(b, 'scratch.png'); say('Picture saved, without the hand'); }, 'image/png'); if (h) h.visible = true; renderer.setPixelRatio(d); renderer.setSize(innerWidth, innerHeight, false); };
  $('#save').onclick = save; $('#undo').onclick = () => A.undo(); $('#fresh').onclick = () => { A.fresh(); say('Fresh paint, all ' + A.order.length + ' coats, and everything round it mended'); };
  setupRecord(A, { say, saveFile, btn: $('#record'), text: $('#recText'), led: $('#ledRec') }); $('#record').onclick = () => A.rec.toggle();

  addEventListener('keydown', e => {
    if (e.target.closest?.('input,select,textarea') && e.target.type !== 'range' || e.ctrlKey && e.key.toLowerCase() !== 'z' || e.metaKey && e.key.toLowerCase() !== 'z') return; const k = e.key.toLowerCase();
    const step = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', arrowleft: 'l', d: 'r', arrowright: 'r', shift: 'run' }[k];
    if (step && !e.ctrlKey && !e.metaKey && !e.altKey) { if (k.startsWith('arrow') && e.target.type === 'range') return; if (document.querySelector('dialog[open]')) return; A.roam.keys.add(step); if (k !== 'shift') e.preventDefault(); return; }
    if (k === ' ') { A.spaceDown = true; if (!e.target.closest?.('button')) e.preventDefault(); return; }
    if (/^[1-9]$/.test(k)) return A.setTool(TOOLS[k - 1].id); const i = TOOLS.indexOf(A.tool), t = A.tool;
    const go = { z: A.undo, r: () => $('#fresh').click(), i: save, v: () => A.rec.toggle(), f: full, m: mute, h: () => document.body.classList.toggle('hideui'), q: () => A.setTool(TOOLS[(i + TOOLS.length - 1) % TOOLS.length].id), e: () => A.setTool(TOOLS[(i + 1) % TOOLS.length].id), home: () => A.goto(-1), '0': () => A.goto(-1), x: () => A.goto(A.spot + 1 >= A.spots().length ? -1 : Math.max(-1, A.spot) + 1), p: () => { const k = Object.keys(PLACES); go2(k[(k.indexOf(A.street.id) + 1) % k.length]); },
      '[': () => { A.sizes[t.id] = clamp(A.size() / 1.15, ...t.sizes); sliders(); }, ']': () => { A.sizes[t.id] = clamp(A.size() * 1.15, ...t.sizes); sliders(); } }[k]; if (go) { e.preventDefault(); go(); }
  }); addEventListener('keyup', e => { if (e.key === ' ') A.spaceDown = false; const s = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', arrowleft: 'l', d: 'r', arrowright: 'r', shift: 'run' }[e.key.toLowerCase()]; if (s) A.roam.keys.delete(s); }); addEventListener('blur', () => { A.spaceDown = false; A.roam.keys.clear(); });

  $('#place').onclick = e => { const p = e.target.closest('button')?.dataset.p; if (p) A.goto(+p); };
  // places and wall size
  const go2 = async id => { if (id === A.street.id || A.moving) return; if (busy()) return seg($('#where'), A.street.id); document.body.classList.add('moving'); seg($('#where'), id); await new Promise(r => setTimeout(r, 260)); try { await A.enter(id); } finally { document.body.classList.remove('moving'); seg($('#where'), A.street.id); } };
  for (const [id, p] of Object.entries(PLACES)) { const b = document.createElement('button'); b.type = 'button'; b.dataset.p = id; b.textContent = p.name; $('#where').append(b); } seg($('#where'), A.street.id); $('#where').onclick = e => { const p = e.target.closest('button')?.dataset.p; if (p) go2(p); };
  seg($('#wallSize'), A.wallName); $('#wallSize').onclick = e => { const s = e.target.closest('button')?.dataset.s; if (!s || s === A.wallName) return; if (busy()) return seg($('#wallSize'), A.wallName); A.store.set('wall', s); say('Building a new wall'); const u = new URL(location.href); u.searchParams.delete('wall'); setTimeout(() => u.href === location.href ? location.reload() : location.replace(u), 500); };
  let lcdT = 0;
  const ui = {
    say, stack, light,
    places() { const q = $('#place'), s = A.spots(); q.hidden = !s.length; q.replaceChildren(...['wall', ...s.map(x => x.name)].map((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.p = i - 1; b.textContent = n; return b; })); seg(q, String(A.spot)); },
    shapes() { const q = $('#shapes'), many = A.street.stands.length > 1, now = A.solids.find(s => !many)?.shape, f = A.roam.focus?.shape; q.replaceChildren(...[...(many ? [] : [{ id: '', name: 'none' }]), ...A.SHAPES, ...(A.solids.some(s => s.shape === 'mine') ? [{ id: 'mine', name: 'yours' }] : [])].map(s => { const b = document.createElement('button'); b.type = 'button'; b.dataset.s = s.id; b.textContent = s.name; b.setAttribute('aria-pressed', many ? f === s.id : (now || '') === s.id); return b; })); },
    tool() { const t = A.tool; for (const b of box.children) { const on = b.dataset.id === t.id; b.setAttribute('aria-pressed', on); if (on && innerWidth <= 850) b.scrollIntoView({ block: 'nearest', inline: 'center' }); } $('#toolName').textContent = t.name; $('#colours').hidden = !t.colours; sliders(); hint(`<b>${t.name}</b> · ${t.hint}<span class="keys"> · <kbd>WASD</kbd>walk <kbd>wheel</kbd>zoom <kbd>right drag</kbd>look <kbd>space drag</kbd>move <kbd>Z</kbd>undo</span>`); },
    began() { document.body.classList.add('working'); },
    progress(p) { const e = $('#paintText'), l = $('#ledPaint'); l.classList.add('on'); e.textContent = p >= 1 ? 'paint' : `${Math.round(p * 100)}%`; },
    tick(t) { if (t - lcdT < 90) return; lcdT = t; const n = A.order.length, s = A.hstate.layer ?? n, c = Math.min(n, n - Math.max(0, Math.floor(s - .02))); const on = A.on(); if (on?.vol) { $('#lcd').textContent = s < 0 ? 'marble' : `coat ${c} of ${n}`; $('#lcd2').textContent = on.name; mark.style.left = clamp((c - 1) / n * 100, 0, 99) + '%'; canvas.classList.toggle('held', A.hstate.down); return; } if (on) { $('#lcd').textContent = NAMES[on.name] || on.name.replace(/_.*/, ''); $('#lcd2').textContent = ''; canvas.classList.toggle('held', A.hstate.down); return; } $('#lcd').textContent = s < .1 ? 'bare wall' : `coat ${c} of ${n}`; $('#lcd2').textContent = A.deepest > 1 ? `deepest ${Math.min(n, Math.ceil(A.deepest))}` : ''; mark.style.left = clamp((c - 1) / n * 100, 0, 99) + '%'; canvas.classList.toggle('held', A.hstate.down); },
  };
  const bar = setInterval(() => { const b = $('#bootBar'); if (b) b.style.width = (A.layers.ready.reduce((a, x) => a + x, 0) / 3 * 100) + '%'; if (document.body.classList.contains('ready')) clearInterval(bar); }, 120);
  ui.shapes(); stack(); return ui;
}
