import { Slider, SliderControl, SliderThumb, SliderTrack } from "@ui-sdk/solid/slider"
import { For, onSettled } from "solid-js"
import { HIGHEST_NOTE, LOWEST_NOTE, isSharp } from "../../engine/keymap"
import type { Sonata } from "../../sonata"
import { NATURALS, type View } from "./view"

/** Every key, with the naturals to its left. A sharp sits on the line after that many. */
const KEYS = Array.from({ length: HIGHEST_NOTE - LOWEST_NOTE + 1 }, (_, i) => LOWEST_NOTE + i).map((note, i, notes) => ({
  note,
  sharp: isSharp(note),
  before: notes.slice(0, i).filter((other) => !isSharp(other)).length,
}))
/** A natural's name, counted from the lowest A: A0, B0, C1 and so on. */
const nameOf = (natural: number) => `${"ABCDEFG"[natural % 7]}${Math.floor((natural + 5) / 7)}`

/**
 * The whole piano, very small, shown when only part of it fits. The part in sight is lit and framed.
 * Transpose's object rests on it, over the same keys.
 */
export function Miniature(props: { view: View; sonata: Sonata }) {
  const { view } = props
  const keys = new Map<number, SVGRectElement>()
  // Played keys light up here too, so a note outside the part in sight still shows. Straight to the DOM, like the keys.
  onSettled(() =>
    props.sonata.onPlaying((event) => {
      if (event.type === "start") keys.get(event.note)?.setAttribute("data-pressed", "")
      else if (event.type === "stop" && event.lifted) keys.get(event.note)?.removeAttribute("data-pressed")
    }),
  )
  /** Naturals the view moves past. */
  const hidden = () => NATURALS - view.visible()
  const first = (value: number) => (value / 1000) * hidden()
  const say = (value: number) => `${nameOf(Math.round(first(value)))} to ${nameOf(Math.round(first(value) + view.visible()) - 1)}`
  // Whole pixels, so each tiny key and gap is sharp.
  const each = () => view.available() / NATURALS
  const at = (line: number) => Math.round(line * each())
  const sharp = () => Math.max(2, Math.round(each() * 0.62))
  return (
    <Slider
      class="miniature"
      min={0}
      max={1000}
      format={say}
      value={Math.round(view.place() * 1000)}
      onValueChange={(value, details) => {
        const from = view.place() * 1000
        const by = Number(value) - from
        // An arrow moves one key and Page Up or Down a whole view. Home and End go to the ends.
        if (details.reason === "step-key" && Math.abs(by) < 500) {
          const keys = Math.abs(by) <= 1 ? 1 : Math.max(1, Math.floor(view.visible()) - 1)
          view.setPlace(view.place() + (Math.sign(by) * keys) / hidden())
        } else view.setPlace(Number(value) / 1000)
      }}
      style={{ "--visible": view.visible() / NATURALS }}
    >
      <SliderControl>
        <svg viewBox={`0 0 ${view.available()} 10`} preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true">
          <defs>
            <linearGradient id="mini-natural" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" class="mini-far" />
              <stop offset="0.8" class="mini-near" />
            </linearGradient>
          </defs>
          <For each={KEYS.filter((key) => !key.sharp)}>
            {({ note, before }) => (
              <rect ref={(rect) => void keys.set(note, rect)} class="mini-natural" x={at(before)} width={Math.max(1, at(before + 1) - at(before) - 1)} height="10" />
            )}
          </For>
          <For each={KEYS.filter((key) => key.sharp)}>
            {({ note, before }) => (
              <rect ref={(rect) => void keys.set(note, rect)} class="mini-sharp" x={at(before) - Math.floor(sharp() / 2)} width={sharp()} height="6.2" />
            )}
          </For>
        </svg>
        <SliderTrack>
          <SliderThumb aria-label="Keys in sight" />
        </SliderTrack>
      </SliderControl>
    </Slider>
  )
}
