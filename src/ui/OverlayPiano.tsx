import { Slider, SliderControl, SliderThumb, SliderTrack } from "@ui-sdk/solid/slider"
import { For, Show, createMemo, createSignal, onSettled } from "solid-js"
import { HIGHEST_NOTE, LOWEST_NOTE, isSharp, pressForEachNote } from "../engine/keymap"
import { pressLabel } from "../input/layouts"
import type { Sonata } from "../sonata"

const NATURALS = 52
const NOTES = Array.from({ length: HIGHEST_NOTE - LOWEST_NOTE + 1 }, (_, i) => LOWEST_NOTE + i)
/** Naturals to the left of each note. A sharp sits on the line between two of them. */
const naturalsBefore = (note: number) => NOTES.filter((other) => other < note && !isSharp(other)).length

const coarse = matchMedia("(pointer: coarse)")

/** Width of a natural in pixels: the whole piano if that stays playable, otherwise a part of it. */
function naturalWidth(available: number) {
  const smallest = coarse.matches ? Math.min(44, Math.max(26, available / 18)) : 14
  return Math.max(available / NATURALS, smallest)
}

export function OverlayPiano(props: { sonata: Sonata }) {
  let section!: HTMLElement
  let frame!: HTMLDivElement
  const keys = new Map<number, HTMLElement>()
  const [available, setAvailable] = createSignal(innerWidth)
  /** How far the view has moved along the piano, from 0 to 1. */
  const [place, setPlace] = createSignal(0.5)

  const width = () => naturalWidth(available())
  const visible = () => available() / width()
  const offset = () => place() * (NATURALS - visible())
  const labels = createMemo(() => {
    const names = props.sonata.keyNames()
    const presses = pressForEachNote(props.sonata.settings().transpose)
    return new Map([...presses].map(([note, press]) => [note, { text: pressLabel(press, names), stray: press.stray }]))
  })

  onSettled(() => {
    const { sonata } = props
    const resized = new ResizeObserver(() => {
      setAvailable(frame.clientWidth)
      sonata.setSceneCovered(section.offsetHeight)
    })
    resized.observe(section)

    // Straight to the DOM: keys light up without waiting for an interface update.
    const stopListening = sonata.onPlaying((event) => {
      if (event.type === "start") keys.get(event.note)!.dataset.pressed = ""
      else if (event.type === "stop" && event.lifted) delete keys.get(event.note)!.dataset.pressed
    })

    const pointers = new Map<number, number>()
    const noteAt = (target: EventTarget | null) => {
      const note = target instanceof HTMLElement && frame.contains(target) ? target.dataset.note : undefined
      return note === undefined ? undefined : Number(note)
    }
    const source = (event: PointerEvent) => `pointer-${event.pointerId}`
    const press = (event: PointerEvent, note: number) => {
      pointers.set(event.pointerId, note)
      sonata.press(source(event), note, event.timeStamp)
    }

    const down = (event: PointerEvent) => {
      const note = noteAt(event.target)
      if (note === undefined || event.button !== 0) return
      press(event, note)
      frame.setPointerCapture(event.pointerId)
    }
    // Sliding across the keys plays each one it reaches.
    const move = (event: PointerEvent) => {
      const current = pointers.get(event.pointerId)
      if (current === undefined) return
      const note = noteAt(document.elementFromPoint(event.clientX, event.clientY))
      if (note === undefined || note === current) return
      sonata.release(source(event), event.timeStamp)
      press(event, note)
    }
    const up = (event: PointerEvent) => {
      if (pointers.delete(event.pointerId)) sonata.release(source(event), event.timeStamp)
    }
    const keepFromBrowser = (event: Event) => event.preventDefault()

    frame.addEventListener("pointerdown", down)
    frame.addEventListener("pointermove", move)
    frame.addEventListener("pointerup", up)
    frame.addEventListener("pointercancel", up)
    frame.addEventListener("contextmenu", keepFromBrowser)
    // iOS would otherwise show its magnifier or zoom on quick double taps.
    frame.addEventListener("touchstart", keepFromBrowser, { passive: false })
    return () => {
      resized.disconnect()
      sonata.setSceneCovered(0)
      stopListening()
      for (const id of pointers.keys()) sonata.release(`pointer-${id}`, performance.now())
    }
  })

  return (
    <section class="overlay" ref={section} aria-label="Overlay piano">
      <Show when={visible() < NATURALS - 0.01}>
        <Slider
          class="strip"
          min={0}
          max={1000}
          value={Math.round(place() * 1000)}
          onValueChange={(value) => setPlace(Number(value) / 1000)}
          style={{ "--visible": visible() / NATURALS }}
        >
          <SliderControl>
            <SliderTrack>
              <SliderThumb aria-label="Move along the piano" />
            </SliderTrack>
          </SliderControl>
        </Slider>
      </Show>
      <div class="keys-frame" ref={frame} aria-hidden="true">
        <div
          class="keys"
          style={{ "--natural": `${width()}px`, transform: `translateX(${-offset() * width()}px)` }}
        >
          <For each={NOTES}>
            {(note) => (
              <div
                ref={(element) => void keys.set(note, element)}
                class={isSharp(note) ? "key sharp" : "key natural"}
                data-note={note}
                style={{ "--before": naturalsBefore(note) }}
              >
                <span data-stray={labels().get(note)?.stray ? "" : undefined}>{labels().get(note)?.text}</span>
              </div>
            )}
          </For>
        </div>
      </div>
    </section>
  )
}
