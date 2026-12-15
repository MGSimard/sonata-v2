// PROTOTYPE. Limiter with no lookahead: gain drops instantly on a peak, recovers over ~150 ms.
registerProcessor('limiter', class extends AudioWorkletProcessor {
  constructor(o) { super(); this.g = 1; this.on = o.processorOptions?.on ?? true; this.pk = 0; this.mg = 1; this.n = 0; this.port.onmessage = e => this.on = e.data; }
  process([i], [o]) {
    if (!i.length) return true;
    const L = i[0], R = i[1] ?? i[0], c = 0.97, rel = 1 - Math.exp(-1 / (0.15 * sampleRate));
    for (let k = 0; k < L.length; k++) {
      const p = Math.max(Math.abs(L[k]), Math.abs(R[k])); if (p > this.pk) this.pk = p;
      const want = p > c ? c / p : 1; this.g = want < this.g ? want : this.g + (1 - this.g) * rel;
      if (this.g * p > c) this.g = c / p; if (this.g < this.mg) this.mg = this.g;
      const g = this.on ? this.g : 1; o[0][k] = L[k] * g; if (o[1]) o[1][k] = R[k] * g;
    }
    if ((this.n += L.length) > 4800) { this.port.postMessage([this.pk, this.mg]); this.pk = 0; this.mg = 1; this.n = 0; }
    return true;
  }
});
