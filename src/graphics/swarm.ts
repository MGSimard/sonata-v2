/** A shape that is drawn once for each cloth or creature alive, with sixteen numbers about each. */
export class Swarm {
  alive = 0
  readonly corners: Float32Array<ArrayBuffer>
  readonly index: Uint32Array<ArrayBuffer>
  readonly numbers: Float32Array<ArrayBuffer>

  constructor(corners: number[], index: number[], most: number) {
    this.corners = new Float32Array(corners)
    this.index = new Uint32Array(index)
    this.numbers = new Float32Array(most * 16)
  }

  draw<T>(those: T[], about: (one: T) => number[]) {
    this.alive = those.length
    those.forEach((one, i) => this.numbers.set(about(one), i * 16))
  }
}
