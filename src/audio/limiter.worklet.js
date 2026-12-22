// Master limiter without lookahead, so it adds no delay, where the browser's own compressor
// adds about 6 ms. Gain drops at once on a peak and recovers over about 150 ms. Posts [peak, lowest gain] ten times a second while asked to.
const CEILING = 0.97

class Limiter extends AudioWorkletProcessor {
  gain = 1
  recovery = 1 - Math.exp(-1 / (0.15 * sampleRate))
  reporting = false
  peak = 0
  lowest = 1
  elapsed = 0

  constructor() {
    super()
    this.port.onmessage = ({ data }) => (this.reporting = data)
  }

  process([input], [[outLeft, outRight]]) {
    if (!input.length) return true
    const left = input[0]
    const right = input[1] ?? left
    for (let i = 0; i < left.length; i++) {
      const level = Math.max(Math.abs(left[i]), Math.abs(right[i]))
      this.gain += (1 - this.gain) * this.recovery
      if (this.gain * level > CEILING) this.gain = CEILING / level
      if (level > this.peak) this.peak = level
      if (this.gain < this.lowest) this.lowest = this.gain
      outLeft[i] = left[i] * this.gain
      outRight[i] = right[i] * this.gain
    }
    this.elapsed += left.length
    if (this.elapsed > sampleRate / 10) {
      if (this.reporting) this.port.postMessage([this.peak, this.lowest])
      this.elapsed = this.peak = 0
      this.lowest = 1
    }
    return true
  }
}

registerProcessor("limiter", Limiter)
