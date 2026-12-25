import { Slider, SliderControl, SliderThumb, SliderTrack } from "@ui-sdk/solid/slider"
import { createEffect, onSettled, untrack } from "solid-js"
import { LOWEST_NOTE, MAX_TRANSPOSE, MIN_TRANSPOSE, isSharp } from "../../engine/keymap"
import type { Sonata } from "../../sonata"
import { cloud } from "./cloud"
import { createGrab, scroll, type Amount } from "./dial"
import { createLoop, fit, move, rem, spring, still, tuned } from "./motion"
import { musicNote } from "./music-note"
import { petal } from "./petal"
import { snowflake } from "./snowflake"
import { signed } from "./text"
import { NATURALS } from "./view"

const transposeOf = (sonata: Sonata): Amount => ({
  label: "Transpose", min: MIN_TRANSPOSE, max: MAX_TRANSPOSE, normal: 0, notch: 1,
  value: () => sonata.settings().transpose,
  text: signed,
  change: (transpose) => transpose !== sonata.settings().transpose && sonata.change({ transpose }),
})

/** Middle of a note's key, as a part of the whole piano. */
function placeOf(note: number) {
  let naturals = 0
  for (let other = LOWEST_NOTE; other < note; other++) if (!isSharp(other)) naturals++
  return (naturals + (isSharp(note) ? 0 : 0.5)) / NATURALS
}
/** Middle of the normal keys, "1" to "m". */
const middleOf = (transpose: number) => (placeOf(36 + transpose) + placeOf(96 + transpose)) / 2
const LOWEST = middleOf(MIN_TRANSPOSE)
const HIGHEST = middleOf(MAX_TRANSPOSE)
/** Evenly spaced, so it can be a little off the true middle. */
const middle = (transpose: number) =>
  LOWEST + ((transpose - MIN_TRANSPOSE) / (MAX_TRANSPOSE - MIN_TRANSPOSE)) * (HIGHEST - LOWEST)

const highContrast = matchMedia("(forced-colors: active)")
const plainColors = (canvas: HTMLElement) => {
  const { color, outlineColor } = getComputedStyle(canvas)
  return { shape: color, edge: outlineColor }
}

/** The canvas around the object, in rem: above the edge of the glass. */
const ABOVE = 7

/**
 * Transpose as one small thing resting on the edge of the glass, over the middle of the keys in reach.
 * Sliding it lifts it, and it settles on another key. The value itself never waits for the motion.
 */
export function Transpose(props: { sonata: Sonata }) {
  const amount = transposeOf(props.sonata)
  let object = petal()
  const grab = createGrab(amount, "x", (control) => control.offsetWidth * (HIGHEST - LOWEST))
  let canvas!: HTMLCanvasElement
  let label!: HTMLElement
  let wake = () => {}
  const place = spring(middle(untrack(amount.value)), 90, 15)
  const lift = spring(0, 120, 13)

  onSettled(() => {
    const track = canvas.parentElement!
    const loop = createLoop((seconds) => {
      let busy = move(place, seconds, 0.00005)
      lift.to = Math.max(grab.held() ? 0.4 : 0, Math.min(1, Math.abs(place.speed) * 3.5))
      // Up quickly, down slowly.
      const falling = lift.to < lift.at
      lift.stiff = falling ? 26 : 120
      lift.damp = falling ? 10 : 13
      busy = move(lift, seconds, 0.002) || busy
      const one = rem()
      const size = tuned("--size")
      const x = place.at * track.clientWidth
      const up = Math.max(0, lift.at) * tuned("--lift") * one
      const { pen, width } = fit(canvas)
      canvas.style.transform = `translate(${x - width / 2}px)`
      const plain = highContrast.matches ? plainColors(canvas) : null
      pen.translate(width / 2, ABOVE * one)
      busy = object.draw({ pen, unit: one * size, x, speed: place.speed * track.clientWidth, up, lift: lift.at, seconds, plain }) || busy
      label.style.transform = `translate(${x}px, ${-up - object.top * size * one}px)`
      return busy
    })
    wake = loop.wake
    const resized = new ResizeObserver(wake)
    resized.observe(track)
    addEventListener("input", wake)
    highContrast.addEventListener("change", wake)
    // Playing close to it stirs it.
    const stop = props.sonata.onPlaying((event) => {
      if (event.type !== "start" || still.matches) return
      const away = (placeOf(event.note) - place.at) * NATURALS
      if (Math.abs(away) > 5) return
      object.stir(away / 5, 1 - Math.abs(away) / 6)
      wake()
    })
    wake()
    return () => {
      stop()
      loop.stop()
      resized.disconnect()
      removeEventListener("input", wake)
      highContrast.removeEventListener("change", wake)
    }
  })
  createEffect(() => props.sonata.settings().scene, (scene) => {
    object = scene === "winter" ? snowflake() : scene === "after-hours" ? musicNote(props.sonata.stemColour) : scene === "print" ? cloud() : petal()
    wake()
  })
  createEffect(() => props.sonata.stemColour(), () => wake())
  createEffect(() => !!grab.held(), () => wake())
  const pointed = (event: PointerEvent) => {
    if (still.matches || event.pointerType !== "mouse" || grab.held()) return
    object.stir(-Math.sign(event.movementX) || 1, 0.8)
    wake()
  }
  createEffect(() => middle(amount.value()), (to) => {
    place.to = to
    wake()
  })

  return (
    <Slider
      class="transpose"
      min={amount.min}
      max={amount.max}
      format={amount.text}
      value={amount.value()}
      onValueChange={grab.onValueChange}
      onWheel={scroll(amount)}
      data-held={grab.held() ? "" : undefined}
      data-shifted={amount.value() ? "" : undefined}
      style={{ "--middle": middle(amount.value()), "--home": middle(0) }}
    >
      <SliderControl {...grab.handlers}>
        <SliderTrack>
          <i class="home" />
          <canvas ref={canvas} aria-hidden="true" />
          <SliderThumb aria-label="Transpose" onPointerEnter={pointed} />
          <span class="name" aria-hidden="true" ref={label}>
            <span class="value">
              <span class="word">Transpose</span>
              <output class="num">{signed(amount.value())}</output>
            </span>
          </span>
        </SliderTrack>
      </SliderControl>
    </Slider>
  )
}
