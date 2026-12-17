export const still = matchMedia("(prefers-reduced-motion: reduce)")
const root = document.documentElement
export const rem = () => parseFloat(getComputedStyle(root).fontSize)
export const tuned = (name: string) => parseFloat(getComputedStyle(root).getPropertyValue(name))

export interface Spring { at: number; speed: number; to: number; stiff: number; damp: number }
export const spring = (at: number, stiff: number, damp: number): Spring => ({ at, speed: 0, to: at, stiff, damp })
/** Moves a spring on. Returns whether it still moves. */
export function move(it: Spring, seconds: number, rest: number) {
  if (still.matches) {
    it.at = it.to
    it.speed = 0
    return false
  }
  for (let left = seconds; left > 0; left -= 1 / 240) {
    const step = Math.min(left, 1 / 240)
    it.speed += ((it.to - it.at) * it.stiff - it.speed * it.damp) * step
    it.at += it.speed * step
  }
  if (Math.abs(it.to - it.at) > rest || Math.abs(it.speed) > rest * 10) return true
  it.at = it.to
  it.speed = 0
  return false
}

/** Draws only while something moves. */
export function createLoop(frame: (seconds: number, now: number) => boolean) {
  let id = 0
  let last = 0
  const tick = (now: number) => {
    const seconds = Math.max(0, Math.min(0.05, (now - last) / 1000))
    last = now
    id = frame(seconds, now / 1000) ? requestAnimationFrame(tick) : 0
  }
  return {
    wake() {
      if (id) return
      last = performance.now()
      id = requestAnimationFrame(tick)
    },
    stop: () => cancelAnimationFrame(id),
  }
}

/** Sizes a canvas to the screen's own pixels and clears it. */
export function fit(canvas: HTMLCanvasElement) {
  const { clientWidth: width, clientHeight: height } = canvas
  const scale = devicePixelRatio
  if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
  }
  const pen = canvas.getContext("2d")!
  pen.setTransform(scale, 0, 0, scale, 0, 0)
  pen.clearRect(0, 0, width, height)
  return { pen, width, height }
}
