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
    this.buf.glass = [0, 1, 2].map(() => this.glass()); this.soft(); this.ambience();
  }
  ambience() { if (this.buf.street_ambience?.length) { this.set('street_ambience', this.near?.[0] ?? .16, 1); this.tone('street_ambience', this.near?.[1] ?? 16000); } }
  // breaking glass, made here: a short crack, then splinters ringing out one after another
  glass() {
    const R = this.ctx.sampleRate, n = R * 1.1 | 0, b = this.ctx.createBuffer(1, n, R), d = b.getChannelData(0), r = Math.random; for (let i = 0; i < R * .03; i++) d[i] += (r() * 2 - 1) * Math.exp(-i / R * 160) * .8;
    for (let k = 0; k < 46; k++) { const t0 = k < 9 ? r() * .012 : r() ** 1.8 * .7, f = 1900 + r() ** 1.4 * 8200, g = (k < 9 ? .16 : .07) * (.4 + r()), q = 28 + r() * 70, ph = r() * 6.28, s = t0 * R | 0; for (let i = s; i < n; i++) { const t = (i - s) / R, e = Math.exp(-t * q); if (e < .002) break; d[i] += Math.sin(6.2832 * f * t + ph) * e * g; } } return b;
  }
  // cloth, bin bags, cardboard and plastic, made here too: soft thuds, a dry snap, thin film rustling, and what rubbing and tearing them sounds like
  soft() {
    const R = this.ctx.sampleRate, r = () => Math.random() * 2 - 1, make = (sec, fill, join) => { const n = R * sec | 0, j = join ? R * .15 | 0 : 0, d = new Float32Array(n + j); fill(d, n + j); const b = this.ctx.createBuffer(1, n, R), o = b.getChannelData(0); for (let i = 0; i < n; i++) o[i] = d[i]; for (let i = 0; i < j; i++) { const k = i / j; o[i] = d[i] * Math.sqrt(k) + d[n + i] * Math.sqrt(1 - k); } return b; };
    const thud = () => make(.4, (d, n) => { let y = 0, f = 62 + Math.random() * 16; for (let i = 0; i < n; i++) { const t = i / R; y += (r() - y) * (.05 + .10 * Math.exp(-t * 60)); d[i] = Math.sin(6.2832 * (f * t + 1.1 * (1 - Math.exp(-t * 34)))) * Math.exp(-t * 17) * .75 + y * Math.exp(-t * 26) * 1.5; } });
    const snap = () => make(.3, (d, n) => { const m = [1, 1.62, 2.71, 3.9].map(k => (640 + Math.random() * 260) * k); for (let i = 0; i < n; i++) { const t = i / R; d[i] = r() * Math.exp(-t * 520) * .9; m.forEach((f, k) => { d[i] += Math.sin(6.2832 * f * t) * Math.exp(-t * (46 + k * 30)) * .16; }); } for (let k = 0; k < 5; k++) { const s = R * (.01 + Math.random() * .1) | 0; for (let i = 0; i < R * .006; i++) d[s + i] += r() * Math.exp(-i / R * 900) * .5; } });
    // many small ticks through a bright filter: film and paper; dull: cloth
    const ticks = (d, n, rate, hz, len, g) => { for (let k = 0, m = n / R * rate; k < m; k++) { const s = Math.random() * n | 0, a = g * Math.random() ** 2.5, f = hz * (.5 + Math.random()), e = 1 / (R * len * (.4 + Math.random())), ph = Math.random() * 6; for (let i = 0; i < R * len * 5 && s + i < n; i++) d[s + i] += Math.sin(6.2832 * f * i / R + ph) * (.4 + .6 * Math.random()) * Math.exp(-i * e) * a; } };
    const wash = (d, n, lo, hi, g, hz) => { let a = 0, b = 0, m = 0; for (let i = 0; i < n; i++) { const x = r(); a += (x - a) * hi; b += (a - b) * lo; m += (r() - m) * hz; d[i] += (a - b) * g * (.55 + Math.min(1.2, Math.abs(m) * 22)); } };
    this.buf.thud = [0, 1, 2].map(thud); this.buf.snap = [0, 1, 2].map(snap); this.buf.rustle = [0, 1, 2].map(() => make(.55, (d, n) => { ticks(d, n, 210, 5200, .0022, .8); for (let i = 0; i < n; i++) d[i] *= Math.min(1, i / R * 60) * Math.exp(-i / R * 7); }));
    this.buf.rub = [make(2.4, (d, n) => { wash(d, n, .035, .22, 1.5, .0012); ticks(d, n, 130, 1500, .0016, .10); }, 1)]; this.buf.crinkle = [make(2.4, (d, n) => { ticks(d, n, 260, 5000, .0020, .55); wash(d, n, .3, .7, .10, .0015); }, 1)]; this.buf.rip = [make(2, (d, n) => { wash(d, n, .12, .5, .9, .004); ticks(d, n, 420, 2300, .0014, .42); }, 1)];
  }
  // keep a loop at this level; call every frame, 0 lets it fade
  set(name, gain, rate = 1, tc = .06) {
    if (!this.ctx || !this.buf[name]?.length || this.hushed) return; let l = this.loops[name]; const t = this.ctx.currentTime;
    if (!l) { if (gain <= .001) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter(), m = this.meta[name] || {}; f.type = 'lowpass'; f.frequency.value = 16000; s.buffer = this.buf[name][0]; s.loop = true; if (m.loopEnd) { s.loopStart = m.loopStart; s.loopEnd = m.loopEnd; } g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.out); s.start(0, m.loopStart || 0); l = this.loops[name] = { s, g, f }; }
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
