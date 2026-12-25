import { Slider, SliderControl, SliderThumb, SliderTrack } from "@ui-sdk/solid/slider"
import { For, createSignal } from "solid-js"

export interface Amount {
  label: string
  min: number
  max: number
  /** Where it normally is. Marked beside the dial. */
  normal: number
  value: () => number
  text: (value: number) => string
  /** How much one notch of a mouse wheel turns it. */
  notch: number
  change: (value: number) => void
}

const set = (amount: Amount, value: number) =>
  amount.change(Math.min(amount.max, Math.max(amount.min, Math.round(value))))

/**
 * How many notches the wheel turned. Firefox gives lines, usually 6 to a notch, because it doubles Windows' own 3.
 * wheelDeltaY is always 120 to a notch, but TypeScript leaves it out.
 */
const notches = (event: WheelEvent) =>
  event.deltaMode === event.DOM_DELTA_PIXEL ? event.deltaY / 100 : -(event as WheelEvent & { wheelDeltaY: number }).wheelDeltaY / 120

/** A trackpad's small movements add up to a notch. */
export function scroll(amount: Amount) {
  let left = 0
  return (event: WheelEvent) => {
    if (event.ctrlKey) return
    event.preventDefault()
    left += notches(event) * amount.notch
    const whole = Math.trunc(left)
    left -= whole
    if (whole) set(amount, amount.value() - whole)
  }
}

/**
 * Moves an amount only as far as it's dragged. A ui-sdk slider would jump to the pointer, so its pointer changes are refused;
 * it still does the keyboard and screen readers.
 * @param travel Pixels from the lowest value to the highest. Negative when up is more.
 * @param settle Adjusts a dragged value, for example to catch on the normal one.
 */
export function createGrab(amount: Amount, axis: "x" | "y", travel: (control: HTMLElement) => number, settle = (value: number) => value) {
  const [held, setHeld] = createSignal<{ pointerId: number; at: number; value: number; travel: number } | null>(null)
  const at = (event: PointerEvent) => (axis === "x" ? event.clientX : event.clientY)
  const letGo = (event: PointerEvent) => {
    if (held()?.pointerId === event.pointerId) setHeld(null)
  }
  return {
    held,
    handlers: {
      onPointerDown(event: PointerEvent & { currentTarget: HTMLElement }) {
        if (event.button !== 0 || held()) return
        const distance = travel(event.currentTarget)
        if (!distance) return
        event.currentTarget.setPointerCapture(event.pointerId)
        setHeld({ pointerId: event.pointerId, at: at(event), value: amount.value(), travel: distance })
      },
      onPointerMove(event: PointerEvent) {
        const from = held()
        if (!from || event.pointerId !== from.pointerId) return
        const delta = at(event) - from.at
        const value = delta === 0 ? from.value : settle(Math.round(from.value + (delta / from.travel) * (amount.max - amount.min)))
        if (value !== amount.value()) set(amount, value)
      },
      onPointerUp: letGo,
      onPointerCancel: letGo,
      onLostPointerCapture: letGo,
    },
    onValueChange(value: unknown, details: { reason: string; cancel: () => void }) {
      if (details.reason === "drag" || details.reason === "track-press") details.cancel()
      else set(amount, Number(value))
    },
  }
}

/** Ribs above and below the band with the number. Those around the back don't show. */
const RIBS = [1, -1].flatMap((side) => Array.from({ length: 18 }, (_, i) => ({ side, count: i + 1 })))

/** A thumbwheel set into the glass beside the keys, with its amount printed on it. */
export function Dial(props: { amount: Amount; settle?: (value: number) => number }) {
  const { amount } = props
  const part = (value: number) => (value - amount.min) / (amount.max - amount.min)
  const grab = createGrab(
    amount, "y",
    (control) => -control.querySelector<HTMLElement>('[data-slot="slider-track"]')!.offsetHeight,
    props.settle,
  )
  return (
    <Slider
      class="wheel"
      orientation="vertical"
      min={amount.min}
      max={amount.max}
      format={amount.text}
      value={amount.value()}
      onValueChange={grab.onValueChange}
      onWheel={scroll(amount)}
      data-held={grab.held() ? "" : undefined}
      data-normal={amount.value() === amount.normal ? "" : undefined}
      style={{ "--part": part(amount.value()), "--normal": part(amount.normal) }}
    >
      <SliderControl {...grab.handlers}>
        <span class="ribs" aria-hidden="true">
          <For each={RIBS}>{({ side, count }) => <i style={{ "--side": side, "--count": count }} />}</For>
        </span>
        <SliderTrack>
          <SliderThumb aria-label={amount.label}>
            <output class="num" aria-hidden="true">{amount.text(amount.value())}</output>
          </SliderThumb>
        </SliderTrack>
      </SliderControl>
    </Slider>
  )
}
