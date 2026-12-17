import { For, Show, createMemo, onSettled } from "solid-js"
import { HIGHEST_NOTE, LOWEST_NOTE, isSharp, pressForEachNote } from "../../engine/keymap"
import { pressLabel } from "../../input/layouts"
import type { Sonata } from "../../sonata"
import { Miniature } from "./miniature"
import { EdgeMenu } from "./soundfont"
import { Pad } from "./sustain"
import { Transpose } from "./transpose"
import { createView } from "./view"
import { Wheel } from "./volume"

const NOTES = Array.from({ length: HIGHEST_NOTE - LOWEST_NOTE + 1 }, (_, i) => LOWEST_NOTE + i)
/** Naturals to the left of each note. A sharp sits on the line between two of them. */
const naturalsBefore = (note: number) => NOTES.filter((other) => other < note && !isSharp(other)).length

/** The keys and their controls, on glass that is the whole bottom of the screen. */
export function OverlayPiano(props: { sonata: Sonata }) {
  const view = createView()
  let section!: HTMLElement
  let frame!: HTMLDivElement
  const keys = new Map<number, HTMLElement>()
  const labels = createMemo(() => {
    const names = props.sonata.keyNames()
    const presses = pressForEachNote(props.sonata.settings().transpose)
    return new Map([...presses].map(([note, press]) => [note, { text: pressLabel(press, names), stray: press.stray }]))
  })

  onSettled(() => {
    const { sonata } = props
    const root = document.documentElement
    // The Scene keeps what matters clear of the glass, and a navy shade rises behind it.
    const resized = new ResizeObserver(() => {
      view.setAvailable(frame.clientWidth)
      const covered = section.offsetHeight
      root.style.setProperty("--covered", `${covered}px`)
      sonata.setSceneCovered(covered)
    })
    resized.observe(section)
    resized.observe(frame)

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
      root.style.removeProperty("--covered")
      sonata.setSceneCovered(0)
      stopListening()
      for (const id of pointers.keys()) sonata.release(`pointer-${id}`, performance.now())
    }
  })

  return (
    <section class="piano" ref={section} aria-label="Overlay piano">
      <div class="keyboard">
        <div class="column">
          <Wheel sonata={props.sonata} />
          <Pad sonata={props.sonata} />
        </div>
        <div class="middle">
          <Transpose sonata={props.sonata} />
          <EdgeMenu sonata={props.sonata} />
          <div class="overlay">
            <Show when={view.partial()}>
              <Miniature view={view} sonata={props.sonata} />
            </Show>
            <div class="keys-frame" ref={frame} aria-hidden="true">
              <div class="keys" style={{ "--natural": `${view.width()}px`, transform: `translateX(${-view.offset()}px)` }}>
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
          </div>
        </div>
      </div>
    </section>
  )
}
