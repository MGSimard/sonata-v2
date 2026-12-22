import { createEffect, createSignal } from "solid-js"
import type { Sonata } from "../../sonata"

/** True once a Soundfont change has worked, until the next one starts. A cancelled or failed one never counts. */
export function createFilled(sonata: Pick<Sonata, "switchingTo" | "settings">) {
  const [filled, setFilled] = createSignal(false)
  createEffect(
    () => ({ target: sonata.switchingTo(), current: sonata.settings().soundfont }),
    (now, before) => void setFilled(!now.target && before?.target === now.current),
  )
  return filled
}
