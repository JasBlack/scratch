// Recorded sounds, shaped by what the tool is doing: loops follow speed and pressure, hits vary in pitch.
export class Sound {
  constructor() { this.on = true; this.buf = {}; this.loops = {}; this.vol = .9; }
  async start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    this.ctx = new C(); this.out = this.ctx.createGain(); this.out.gain.value = this.on ? this.vol : 0;
    const cmp = this.ctx.createDynamicsCompressor(); cmp.threshold.value = -14; cmp.ratio.value = 4; this.out.connect(cmp); cmp.connect(this.ctx.destination);
    this.tap = cmp; // what the recorder listens to
    try { this.meta = await (await fetch('assets/audio/audio.json')).json(); } catch (e) { this.meta = {}; }
    const get = async f => { try { return await this.ctx.decodeAudioData(await (await fetch('assets/audio/' + f)).arrayBuffer()); } catch (e) { return null; } };
    await Promise.all(Object.entries(this.meta).map(async ([k, m]) => { this.buf[k] = (await Promise.all((m.files || [m.file]).map(get))).filter(Boolean); }));
    this.buf.glass = [0, 1, 2].map(() => this.glass()); this.ambience();
  }
  ambience() { if (this.buf.street_ambience?.length) { this.set('street_ambience', this.near?.[0] ?? .16, 1); this.tone('street_ambience', this.near?.[1] ?? 16000); } }
  // breaking glass, made here: a short crack, then splinters ringing out one after another
  glass() {
    const R = this.ctx.sampleRate, n = R * 1.1 | 0, b = this.ctx.createBuffer(1, n, R), d = b.getChannelData(0), r = Math.random; for (let i = 0; i < R * .03; i++) d[i] += (r() * 2 - 1) * Math.exp(-i / R * 160) * .8;
    for (let k = 0; k < 46; k++) { const t0 = k < 9 ? r() * .012 : r() ** 1.8 * .7, f = 1900 + r() ** 1.4 * 8200, g = (k < 9 ? .16 : .07) * (.4 + r()), q = 28 + r() * 70, ph = r() * 6.28, s = t0 * R | 0; for (let i = s; i < n; i++) { const t = (i - s) / R, e = Math.exp(-t * q); if (e < .002) break; d[i] += Math.sin(6.2832 * f * t + ph) * e * g; } } return b;
  }
  // keep a loop at this level; call every frame, 0 lets it fade
  set(name, gain, rate = 1, tc = .06) {
    if (!this.ctx || !this.buf[name]?.length || this.hushed) return; let l = this.loops[name]; const t = this.ctx.currentTime;
    if (!l) { if (gain <= .001) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter(), m = this.meta[name]; f.type = 'lowpass'; f.frequency.value = 16000; s.buffer = this.buf[name][0]; s.loop = true; if (m.loopEnd) { s.loopStart = m.loopStart; s.loopEnd = m.loopEnd; } g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.out); s.start(0, m.loopStart || 0); l = this.loops[name] = { s, g, f }; }
    l.g.gain.setTargetAtTime(gain, t, tc); l.s.playbackRate.setTargetAtTime(rate, t, .05); l.last = t; l.want = gain;
  }
  tone(name, hz) { const l = this.loops[name]; if (l) l.f.frequency.setTargetAtTime(hz, this.ctx.currentTime, .05); }
  hit(name, gain = 1, rate = 1, pan = 0) {
    if (!this.ctx || !this.buf[name]?.length || !this.on || this.hushed) return; const b = this.buf[name], s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b[Math.random() * b.length | 0]; s.playbackRate.value = rate * (.92 + Math.random() * .16); g.gain.value = gain;
    let n = g; if (this.ctx.createStereoPanner) { n = this.ctx.createStereoPanner(); n.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(n); } s.connect(g); n.connect(this.out); s.start();
  }
  // loops nobody asked for this frame fade away
  quiet(keep = {}) { for (const k in this.loops) if (k !== 'street_ambience' && !keep[k] && this.loops[k].want > 0) this.set(k, 0, this.loops[k].s.playbackRate.value, .09); }
  // silence while a video is written: nothing new starts, what is running fades
  hush(h) { if (h) this.quiet(); this.hushed = h; if (this.out) this.out.gain.setTargetAtTime(h || !this.on ? 0 : this.vol, this.ctx.currentTime, .03); }
  mute(m) { this.on = !m; if (this.out) this.out.gain.setTargetAtTime(m ? 0 : this.vol, this.ctx.currentTime, .03); }
}
