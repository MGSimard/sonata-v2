import { Toggle } from "@ui-sdk/solid/toggle"
import type { Sonata } from "../../sonata"
import { sustainKey } from "./text"

/** A key of its own under the wheel. Lit whenever Sustain is active, by click or by key. It can't turn on while a Soundfont loads. */
export function Pad(props: { sonata: Sonata }) {
  const { sonata } = props
  const off = () => !!sonata.switchingTo()
  const name = () => sustainKey(sonata)
  // A pedal acts on the way down, but a click only comes on the way up. So the press does it, and its click is refused.
  let pressed = false
  const press = (event: PointerEvent & { currentTarget: HTMLElement }) => {
    if (event.button !== 0 || off()) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pressed = true
    sonata.setSustain(!sonata.sustain())
  }
  return (
    <Toggle
      class="pad"
      aria-label={`Sustain, ${name()}`}
      disabled={off()}
      pressed={sonata.sustain()}
      onPointerDown={press}
      onPointerCancel={() => (pressed = false)}
      onPressedChange={(on, details) => {
        if (pressed) details.cancel()
        else sonata.setSustain(on)
        pressed = false
      }}
    >
      <span class="face">
        <i />
        <span class="name" style={{ "--letters": Math.max(...name().split(" ").map((word) => word.length)) }}>{name()}</span>
      </span>
    </Toggle>
  )
}
