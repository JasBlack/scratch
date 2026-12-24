// Recorded sounds, shaped by what the tool is doing: loops follow speed and pressure, hits vary in pitch.
export class Sound {
  constructor() { this.on = true; this.buf = {}; this.loops = {}; this.vol = .9; }
  async start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    this.ctx = new C(); this.out = this.ctx.createGain(); this.out.gain.value = this.on ? this.vol : 0;
    const cmp = this.ctx.createDynamicsCompressor(); cmp.threshold.value = -14; cmp.ratio.value = 4; this.out.connect(cmp); cmp.connect(this.ctx.destination);
    this.tap = this.ctx.createMediaStreamDestination?.(); if (this.tap) cmp.connect(this.tap);
    try { this.meta = await (await fetch('assets/audio/audio.json')).json(); } catch (e) { this.meta = {}; }
    const get = async f => { try { return await this.ctx.decodeAudioData(await (await fetch('assets/audio/' + f)).arrayBuffer()); } catch (e) { return null; } };
    await Promise.all(Object.entries(this.meta).map(async ([k, m]) => { this.buf[k] = (await Promise.all((m.files || [m.file]).map(get))).filter(Boolean); }));
    this.ambience();
  }
  ambience() { if (this.buf.street_ambience?.length) this.set('street_ambience', .16, 1); }
  // keep a loop at this level; call every frame, 0 lets it fade
  set(name, gain, rate = 1, tc = .06) {
    if (!this.ctx || !this.buf[name]?.length) return; let l = this.loops[name]; const t = this.ctx.currentTime;
    if (!l) { if (gain <= .001) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter(), m = this.meta[name]; f.type = 'lowpass'; f.frequency.value = 16000; s.buffer = this.buf[name][0]; s.loop = true; if (m.loopEnd) { s.loopStart = m.loopStart; s.loopEnd = m.loopEnd; } g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.out); s.start(0, m.loopStart || 0); l = this.loops[name] = { s, g, f }; }
    l.g.gain.setTargetAtTime(gain, t, tc); l.s.playbackRate.setTargetAtTime(rate, t, .05); l.last = t; l.want = gain;
  }
  tone(name, hz) { const l = this.loops[name]; if (l) l.f.frequency.setTargetAtTime(hz, this.ctx.currentTime, .05); }
  hit(name, gain = 1, rate = 1, pan = 0) {
    if (!this.ctx || !this.buf[name]?.length || !this.on) return; const b = this.buf[name], s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b[Math.random() * b.length | 0]; s.playbackRate.value = rate * (.92 + Math.random() * .16); g.gain.value = gain;
    let n = g; if (this.ctx.createStereoPanner) { n = this.ctx.createStereoPanner(); n.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(n); } s.connect(g); n.connect(this.out); s.start();
  }
  // loops nobody asked for this frame fade away
  quiet(keep = {}) { for (const k in this.loops) if (k !== 'street_ambience' && !keep[k] && this.loops[k].want > 0) this.set(k, 0, this.loops[k].s.playbackRate.value, .09); }
  mute(m) { this.on = !m; if (this.out) this.out.gain.setTargetAtTime(m ? 0 : this.vol, this.ctx.currentTime, .03); }
}
