// Records a take. While you play, only what you do is written down (js/main.js, A.take) and the sound is kept. When you
// stop, the wall goes back to where it was and the take is done over, one step of 1/60 s at a time, every step drawn sharp
// and handed to the encoder. However slow the page ran, the video has every frame.
import { seed } from './space.js';

const STEP = 1000 / 60, MAX = 120; // seconds
const AVC = [[0x28, 245760, 8192], [0x2a, 522240, 8704], [0x32, 589824, 22080], [0x33, 983040, 36864], [0x34, 2073600, 36864]]; // level, most 16 px blocks a second, most a frame

export function setupRecord(A, { say, saveFile, btn, text, led }) {
  const canvas = document.querySelector('#view'), Q = new URLSearchParams(location.search), known = new Map(); let R = null; // the take: starting, then live, then writing, then saving
  // give the page a turn without waiting for a screen refresh, so a tab in the background keeps writing
  const mc = new MessageChannel(), turns = []; mc.port1.onmessage = () => turns.shift()?.(); const turn = () => new Promise(r => { turns.push(r); mc.port2.postMessage(0); });
  const label = s => { if (text.textContent !== s) text.textContent = s; }, ui = (s, on) => { btn.classList.toggle('recording', on); led.classList.toggle('on', on); label(s); };

  const rec = A.rec = {
    get on() { return R?.is === 'live' || R?.is === 'writing'; }, get writing() { return R?.is === 'writing'; }, get busy() { return !!R && R.is !== 'saving'; },
    toggle() { if (!R) begin(); else if (R.is === 'live') stop(); else if (R.is === 'writing' && performance.now() - R.stopped > 600) R.cancel = true; },
    // something was done, at the time the browser saw it
    note(k, o) { if (R?.is !== 'live') return; kit(); const t = Math.max(R.acts.at(-1)?.t || 0, (window.event?.timeStamp || performance.now()) - R.t0); R.acts.push({ ...o, k, t }); },
    fresh: t => t - R.t0 > R.path.at(-1).t + 3,
    path(t, p) { R.path.push({ ...p, t: Math.max(R.path.at(-1)?.t || 0, t - R.t0) }); R.moved = true; },
    // once a live frame: where the view is heading, and where the hand rests when the pointer said nothing
    frame(t) { if (R?.is !== 'live' || t <= R.t0) return; look(t - R.t0); const h = A.take.here(), l = R.path.at(-1); if (!R.moved || h.x !== l.x || h.y !== l.y || h.on !== l.on || h.w && l.w && h.w.distanceTo(l.w) > .01) rec.path(t, h); R.moved = false; kit(); label(`stop · ${Math.floor((t - R.t0) / 1000)}s`); if (t - R.t0 > MAX * 1000) stop(); },
  };
  const look = t => R.look.push({ t: Math.max(R.look.at(-1)?.t || 0, t), v: A.take.look() });
  const kit = () => { const k = A.take.kit(), s = JSON.stringify(k); if (s === R.kit) return; if (R.kit) R.acts.push({ ...k, k: 'kit', t: Math.max(R.acts.at(-1)?.t || 0, performance.now() - R.t0) }); R.kit = s; };

  // ── what this browser can write: the largest picture that works, tried for real because some only say they can ──
  async function plan() {
    const asp = innerWidth / innerHeight, forced = Q.get('codec'), even = x => Math.round(x / 2) * 2, sizes = Q.get('long') ? [[+Q.get('long'), 60], [+Q.get('long'), 30]] : [[2560, 60], [1920, 60], [1920, 30], [1280, 30]].slice(A.qName === 'light' ? 1 : 0);
    for (const [long, fps] of sizes) {
      const width = even(asp > 1 ? long : long * asp), height = even(asp > 1 ? long / asp : long), n = Math.ceil(width / 16) * Math.ceil(height / 16), lv = AVC.filter(l => n <= l[2] && n * fps <= l[1]).map(l => l[0].toString(16));
      for (const codec of forced ? [forced] : ['6400', '4d00', '42e0'].flatMap(p => lv.map(l => 'avc1.' + p + l))) { const c = { codec, width, height, framerate: fps, bitrate: (long > 1920 ? 32e6 : 24e6) * (fps > 30 ? 1 : .6), latencyMode: 'quality', ...(codec.startsWith('avc') ? { avc: { format: 'avc' } } : {}) }, key = JSON.stringify(c); if (!known.has(key)) known.set(key, await works(c)); if (known.get(key)) return c; }
    }
  }
  async function works(c) {
    try { if (!(await VideoEncoder.isConfigSupported(c)).supported) return false; let n = 0, bad = false; const v = new VideoEncoder({ output: () => n++, error: () => { bad = true; } }), o = new OffscreenCanvas(c.width, c.height); o.getContext('2d').fillRect(0, 0, 9, 9); v.configure(c); const f = new VideoFrame(o, { timestamp: 0 }); v.encode(f, { keyFrame: true }); f.close(); await v.flush(); v.close(); return n > 0 && !bad; } catch (e) { return false; }
  }
  async function voice(rate) { for (const codec of Q.get('codec') ? ['mp4a.40.2', 'opus'] : ['mp4a.40.2']) try { const c = { codec, sampleRate: rate, numberOfChannels: 2, bitrate: 192000 }; if ((await AudioEncoder.isConfigSupported(c)).supported) return c; } catch (e) { /* silent video */ } return null; }
  async function listen(ac) { try { await (ac.tapReady ||= ac.audioWorklet.addModule(new URL('./tap.worklet.js', import.meta.url))); const node = new AudioWorkletNode(ac, 'tap', { channelCount: 2, channelCountMode: 'explicit' }), o = { ac, node, got: [] }; node.port.onmessage = e => e.data ? o.got.push(e.data) : o.done?.(); A.sound.tap.connect(node); node.connect(ac.destination); return o; } catch (e) { return null; } }

  async function begin() {
    if (!window.VideoEncoder) return say('Video export needs WebCodecs. Use a current Chrome, Edge or Safari.'); if (A.moving) return;
    const r = R = { is: 'starting', acts: [], path: [], look: [] }; label('starting');
    try {
      await A.sound.start(); r.video = await plan(); if (!r.video) { R = null; label('record'); return say('This browser cannot write H.264 video. Chrome, Edge and Safari can.'); }
      const ac = A.sound.ctx; r.audio = ac && window.AudioEncoder ? await voice(Math.min(48000, ac.sampleRate)) : null; if (r.audio) r.tap = await listen(ac);
      r.size = [innerWidth, innerHeight]; r.snap = A.take.hold(); r.t0 = performance.now(); if (r.tap) r.tap.from = ac.currentTime; r.is = 'live'; look(0); rec.path(r.t0, A.take.here()); kit(); ui('stop · 0s', true); say('Recording. Press V to stop.');
    } catch (e) { R = null; ui('record', false); deaf(r); say('Recording could not start: ' + e.message); }
  }
  const deaf = r => { try { r.tap?.node.disconnect(); A.sound.tap.disconnect(r.tap.node); } catch (e) { /* was not connected */ } };

  function stop() {
    const r = R; A.take.end(); r.stopped = performance.now(); r.ms = Math.min(MAX * 1000, r.stopped - r.t0); look(r.ms); rec.path(r.t0 + r.ms, A.take.here()); kit(); r.is = 'writing'; write(r);
  }

  // the kept sound as one stereo run, from the first frame of the take to its last
  async function sound(r, sec) {
    const T = r.tap; if (!T) return null; await new Promise(ok => { T.done = ok; T.node.port.postMessage(0); setTimeout(ok, 500); }); deaf(r); const hz = T.ac.sampleRate, n = Math.round(sec * hz), from = Math.round(T.from * hz), out = [new Float32Array(n), new Float32Array(n)];
    for (const g of T.got) { const a = g.at - from, s = Math.max(0, -a), e = Math.min(g.l.length, n - a); if (e > s) { out[0].set(g.l.subarray(s, e), a + s); out[1].set(g.r.subarray(s, e), a + s); } } T.got = [];
    const rate = r.audio.sampleRate; if (rate === hz) return out; const off = new OfflineAudioContext(2, Math.round(sec * rate), rate), b = off.createBuffer(2, n, hz), s = off.createBufferSource(); out.forEach((d, i) => b.copyToChannel(d, i)); s.buffer = b; s.connect(off.destination); s.start(); const q = await off.startRendering(); return [q.getChannelData(0), q.getChannelData(1)];
  }

  async function write(r) {
    const N = Math.max(2, Math.round(r.ms / STEP)), fps = r.video.framerate, skip = 60 / fps, was = !!A.manual, now0 = r.snap.now; let v = null, a = null, mux, pcm = null, sent = 0, wake = null, fail = null, ai = 0, pi = 0, li = 0, open = false;
    const broke = e => { fail ||= e; wake?.(); }, into = fn => (x, m) => { try { fn(x, m); } catch (e) { broke(e); } }, room = () => new Promise(ok => { wake = ok; if ('ondequeue' in v) v.ondequeue = ok; else setTimeout(ok, 4); });
    // back to playing, whatever happened
    const release = () => { if (!open) return; open = false; const S = A.sim, d = performance.now() - now0 * 1000 - r.ms; if (S.wetUntil) { S.wetUntil += d; S.nextDry += d; } for (const s of A.solids) if (s.wetUntil) { s.wetUntil += d; s.nextDry += d; } S.sync = false; S.trimPool(); seed(); A.resize(); if (innerWidth !== r.size[0] || innerHeight !== r.size[1]) A.home(false, A.view.near); A.renderer.render(A.scene, A.cam); A.manual = was; document.body.classList.remove('writing'); A.ui?.tool(); setTimeout(() => A.sound.hush(false), 500); };
    // one step of the take: what was done by then, the hand and the view on their way, then the wall
    const step = async (n, k, show) => {
      const t = n * STEP, along = (l, i) => { while (i < l.length - 2 && l[i + 1].t <= t) i++; return i; }, part = (p, q) => q.t > p.t ? Math.min(1, Math.max(0, (t - p.t) / (q.t - p.t))) : 1; let press = false;
      while (ai < r.acts.length && r.acts[ai].t <= t) { const e = r.acts[ai]; if (press && e.k === 'up') break; press ||= e.k === 'down'; ai++; await A.take.play(e); } // even the quickest click lasts one step
      pi = along(r.path, pi); li = along(r.look, li); const p = r.path[pi], q = r.path[pi + 1], c = r.look[li], d = r.look[li + 1]; A.take.aim(p, q, part(p, q)); A.take.watch(c.v, d.v, part(c, d)); A.frame(k * STEP / 1000, now0 + t / 1000, show);
    };
    const speak = sec => { const hz = r.audio.sampleRate, end = Math.min(pcm[0].length, Math.round(sec * hz)); while (sent < end) { const m = Math.min(4800, end - sent), d = new Float32Array(m * 2); d.set(pcm[0].subarray(sent, sent + m)); d.set(pcm[1].subarray(sent, sent + m), m); const x = new AudioData({ format: 'f32-planar', sampleRate: hz, numberOfFrames: m, numberOfChannels: 2, timestamp: sent / hz * 1e6, data: d }); sent += m; a.encode(x); x.close(); } };
    try {
      open = true; A.manual = true; A.spaceDown = false; document.body.classList.add('writing'); ui('writing 0%', true); say('Writing the video. Press V to cancel.'); pcm = await sound(r, N / 60).catch(() => null); A.sound.hush(true); A.sim.sync = true; await A.take.back(r.snap); r.snap = null;
      try {
        const { Muxer, ArrayBufferTarget } = await import('../vendor/mp4-muxer.js'), { width, height, codec } = r.video, kind = { avc1: 'avc', vp09: 'vp9', av01: 'av1' }[codec.slice(0, 4)];
        mux = new Muxer({ target: new ArrayBufferTarget(), video: { codec: kind, width, height, frameRate: fps }, ...(pcm ? { audio: { codec: r.audio.codec === 'opus' ? 'opus' : 'aac', numberOfChannels: 2, sampleRate: r.audio.sampleRate } } : {}), fastStart: 'in-memory' });
        v = new VideoEncoder({ output: into((c, m) => mux.addVideoChunk(c, m)), error: broke }); v.configure({ ...r.video, bitrate: Math.min(r.video.bitrate, 2.4e9 / (N / 60)) }); // the longest takes stay under about 300 MB
        if (pcm) { a = new AudioEncoder({ output: into((c, m) => mux.addAudioChunk(c, m)), error: broke }); a.configure(r.audio); }
        A.resize(width, height, 1);
      } catch (e) { broke(e); }
      let n = 0, seen = 0; while (n < N) {
        if (r.cancel || fail) { await step(n, 2, false); n += 2; if (performance.now() - seen > 30) { label(`finishing ${Math.floor(n / N * 100)}%`); await turn(); seen = performance.now(); } continue; } // no video, but the wall still ends up where you left it
        const show = n % skip === 0; await step(n, 1, show);
        if (show) try { const f = new VideoFrame(canvas, { timestamp: Math.round(n * STEP * 1000), duration: Math.round(1e6 / fps), alpha: 'discard' }); try { v.encode(f, { keyFrame: n % 120 === 0 }); } finally { f.close(); } if (a) speak(n / 60 + .5); while (v.encodeQueueSize > 4 && !fail && !r.cancel) await room(); } catch (e) { broke(e); }
        n++; label(`writing ${Math.floor(n / N * 100)}%`); A.ui?.tick(performance.now()); await turn();
      }
      for (; ai < r.acts.length; n++) { r.acts.forEach((e, i) => { if (i >= ai) e.t = Math.min(e.t, n * STEP); }); await step(n, 1, false); }
      release(); r.is = 'saving'; if (fail) throw fail; if (r.cancel) say('No video written'); else { label('saving'); if (a) speak(1e9); await v.flush(); await a?.flush(); if (fail) throw fail; mux.finalize(); await saveFile(new Blob([mux.target.buffer], { type: 'video/mp4' }), 'scratch.mp4'); say('Video saved'); }
    } catch (e) { console.error(e); say('The video could not be written: ' + e.message); }
    finally { release(); for (const x of [v, a]) if (x && x.state !== 'closed') x.close(); R = null; ui('record', false); }
  }

  // while the video is written the keys only cancel; a key held down does not start and stop
  const keys = e => { const k = e.key?.toLowerCase(); if (k === 'v' && e.repeat && R) return e.stopImmediatePropagation(); if (!rec.writing || e.target === btn && (k === 'enter' || k === ' ')) return; e.stopImmediatePropagation(); if (e.ctrlKey || e.metaKey || e.altKey || /^f\d+$/.test(k)) return; e.preventDefault(); if (e.type === 'keydown' && (k === 'escape' || k === 'v')) rec.toggle(); };
  addEventListener('keydown', keys, true); addEventListener('keyup', keys, true);
}
