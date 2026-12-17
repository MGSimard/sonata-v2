import { createSignal } from "solid-js"

export const NATURALS = 52

const root = document.documentElement
const coarse = matchMedia("(pointer: coarse)")
const markTouch = () => root.toggleAttribute("data-touch", coarse.matches)
markTouch()
coarse.addEventListener("change", markTouch)

/** One pixel of the screen. Zooming or changing display changes it, and both resize the page. */
const measurePixel = () => root.style.setProperty("--pixel", `${1 / devicePixelRatio}px`)
measurePixel()
addEventListener("resize", measurePixel)

/** Width of a natural in pixels: the whole piano if that stays playable, otherwise a part of it. */
function naturalWidth(available: number) {
  const smallest = coarse.matches ? Math.min(44, Math.max(26, available / 18)) : 14
  return Math.max(available / NATURALS, smallest)
}

/** Which part of the piano shows. */
export function createView() {
  const [available, setAvailable] = createSignal(innerWidth)
  /** How far the view has moved along the piano, from 0 to 1. */
  const [place, setPlace] = createSignal(0.5)
  const width = () => naturalWidth(available())
  const visible = () => available() / width()
  /** Pixels of the piano that don't fit. */
  const hidden = () => Math.max(0, width() * NATURALS - available())
  return {
    available, setAvailable, place, width, visible, hidden,
    setPlace: (to: number) => void setPlace(Math.min(1, Math.max(0, to))),
    partial: () => visible() < NATURALS - 0.01,
    offset: () => place() * hidden(),
  }
}
export type View = ReturnType<typeof createView>
