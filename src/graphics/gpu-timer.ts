/** Times frames on the GPU where the browser allows it, without ever waiting for the result. */
export class GpuTimer {
  #gl: WebGL2RenderingContext
  #extension: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
  #pending: WebGLQuery[] = []
  #free: WebGLQuery[] = []

  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl
    this.#extension = gl.getExtension("EXT_disjoint_timer_query_webgl2")
  }

  /** Runs `draw`, then reports any earlier frames that have finished, in ms. */
  measure(draw: () => void, report: (ms: number) => void) {
    const gl = this.#gl
    const extension = this.#extension
    if (!extension) return draw()
    const query = this.#pending.length < 8 ? (this.#free.pop() ?? gl.createQuery()) : null
    if (query) gl.beginQuery(extension.TIME_ELAPSED_EXT, query)
    draw()
    if (query) {
      gl.endQuery(extension.TIME_ELAPSED_EXT)
      this.#pending.push(query)
    }

    if (gl.getParameter(extension.GPU_DISJOINT_EXT)) {
      for (const pending of this.#pending) gl.deleteQuery(pending)
      this.#pending.length = 0
      return
    }
    while (this.#pending.length && gl.getQueryParameter(this.#pending[0]!, gl.QUERY_RESULT_AVAILABLE)) {
      const done = this.#pending.shift()!
      report(gl.getQueryParameter(done, gl.QUERY_RESULT) / 1e6)
      this.#free.push(done)
    }
  }
}
