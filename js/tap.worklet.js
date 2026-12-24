// Listens to the finished sound for js/record.js, away from the busy main thread: hands over stereo blocks with the frame they began at.
registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.n = 0; this.b = [new Float32Array(4096), new Float32Array(4096)]; this.port.onmessage = () => { this.send(); this.port.postMessage(0); this.over = true; }; }
  send() { if (this.n) this.port.postMessage({ at: this.at, l: this.b[0].slice(0, this.n), r: this.b[1].slice(0, this.n) }); this.n = 0; }
  process([src]) {
    const l = src[0]; if (!l) { this.send(); return !this.over; } if (!this.n) this.at = currentFrame; // no input: silence, the gap in the frame numbers says so
    this.b[0].set(l, this.n); this.b[1].set(src[1] || l, this.n); this.n += l.length; if (this.n + 128 > 4096) this.send(); return !this.over;
  }
});
