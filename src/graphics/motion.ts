// Seconds on the graphics clock. A short pause between phrases keeps the sway going.
export class PerformanceMotion {
  #start = -Infinity
  #fade = -Infinity
  #initial = 0

  play(time: number) {
    if (time > this.#fade) {
      this.#initial = this.amount(time)
      this.#start = time
    }
    this.#fade = Infinity
  }

  release(time: number) {
    this.#fade = time + 2.5
  }

  amount(time: number) {
    const rise = smooth((time - this.#start) / 1.5)
    const fall = smooth((time - this.#fade) / 3)
    return (this.#initial + (1 - this.#initial) * rise) * (1 - fall)
  }
}

function smooth(t: number) {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}
