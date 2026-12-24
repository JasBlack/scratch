// Records what the canvas shows, with the tool sounds, as a constant 30 fps H.264 MP4.
export function setupRecord(A, { say, saveFile, btn, text, led }) {
  const canvas = document.querySelector('#view'), FPS = 30; let R = null;
  const rec = A.rec = { get on() { return !!R; }, toggle() { R ? stop() : begin(); }, frame(now) {
    if (!R) return; const due = Math.floor((now - R.t0) / 1000 * FPS); if (R.n > due || R.v.encodeQueueSize > 12) return;
    R.g.drawImage(canvas, R.sx, R.sy, R.sw, R.sh, 0, 0, R.w, R.h);
    while (R.n <= due) { const f = new VideoFrame(R.c, { timestamp: R.n * 1e6 / FPS, duration: 1e6 / FPS }); R.v.encode(f, { keyFrame: R.n % (FPS * 2) === 0 }); f.close(); R.n++; }
    text.textContent = `stop · ${Math.floor(due / FPS)}s`; if (due > FPS * 90) stop(); } };
  async function begin() {
    if (!window.VideoEncoder) return say('Video export needs WebCodecs. Use a current Chrome, Edge or Safari.');
    const { Muxer, ArrayBufferTarget } = await import('../vendor/mp4-muxer.js'); await A.sound.start();
    const k = Math.min(1, 1920 / Math.max(canvas.width, canvas.height)), w = Math.round(canvas.width * k / 2) * 2, h = Math.round(canvas.height * k / 2) * 2, cfg = { width: w, height: h, bitrate: 16e6, framerate: FPS }; let codec = null;
    for (const c of ['avc1.640033', 'avc1.64002a', 'avc1.4d0032', 'avc1.42e033', 'avc1.42e01f']) try { if ((await VideoEncoder.isConfigSupported({ ...cfg, codec: c })).supported) { codec = c; break; } } catch (e) { /* next */ }
    if (!codec) return say('This browser cannot write H.264 video. Chrome, Edge and Safari can.');
    const ac = A.sound.ctx, rate = ac?.sampleRate || 48000; let audio = false; try { audio = !!ac && !!window.AudioEncoder && (await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: rate, numberOfChannels: 2, bitrate: 160000 })).supported; } catch (e) { /* silent video */ }
    const mux = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: w, height: h, frameRate: FPS }, ...(audio ? { audio: { codec: 'aac', numberOfChannels: 2, sampleRate: rate } } : {}), fastStart: 'in-memory' });
    const c = new OffscreenCanvas(w, h), v = new VideoEncoder({ output: (a, m) => mux.addVideoChunk(a, m), error: e => { say('Recording stopped: ' + e.message); R = null; ui(false); } }); v.configure({ ...cfg, codec, latencyMode: 'realtime', avc: { format: 'avc' } });
    R = { mux, v, c, g: c.getContext('2d'), w, h, sx: 0, sy: 0, sw: canvas.width, sh: canvas.height, n: 0, t0: performance.now() };
    if (audio) { const r = R; r.a = new AudioEncoder({ output: (x, m) => mux.addAudioChunk(x, m), error: () => { r.a = null; } }); r.a.configure({ codec: 'mp4a.40.2', sampleRate: rate, numberOfChannels: 2, bitrate: 160000 }); r.an = 0;
      const node = r.node = ac.createScriptProcessor(4096, 2, 2), src = r.src = ac.createMediaStreamSource(A.sound.tap.stream), z = ac.createGain(); z.gain.value = 0; src.connect(node); node.connect(z); z.connect(ac.destination);
      node.onaudioprocess = e => { if (!r.a || r.a.state !== 'configured') return; const b = e.inputBuffer, d = new Float32Array(b.length * 2); d.set(b.getChannelData(0), 0); d.set(b.getChannelData(1), b.length); const ad = new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: b.length, numberOfChannels: 2, timestamp: r.an / rate * 1e6, data: d }); r.an += b.length; r.a.encode(ad); ad.close(); }; }
    ui(true); say('Recording. Press V to stop.');
  }
  const ui = on => { btn.classList.toggle('recording', on); led.classList.toggle('on', on); if (!on) text.textContent = 'record'; };
  async function stop() { const r = R; R = null; ui(false); if (!r) return; text.textContent = 'writing'; try { for (const due = Math.floor((performance.now() - r.t0) / 1000 * FPS); r.n <= due; r.n++) { const f = new VideoFrame(r.c, { timestamp: r.n * 1e6 / FPS, duration: 1e6 / FPS }); r.v.encode(f, { keyFrame: r.n % (FPS * 2) === 0 }); f.close(); } r.node?.disconnect(); r.src?.disconnect(); await r.v.flush(); if (r.a?.state === 'configured') await r.a.flush(); r.mux.finalize(); await saveFile(new Blob([r.mux.target.buffer], { type: 'video/mp4' }), 'scratch.mp4'); say('Video saved'); } catch (e) { say('The video could not be written: ' + e.message); } text.textContent = 'record'; }
}
