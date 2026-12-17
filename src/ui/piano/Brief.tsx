import { Show, createSignal, onSettled, untrack } from "solid-js"
import { MAX_VOLUME } from "../../engine/engine"
import type { Sonata } from "../../sonata"
import { percent, signed } from "./text"
import { Transpose } from "./transpose"

type What = "volume" | "transpose" | "sustain"
/** How long a new value stays before it fades. */
const STAY_MS = 1500

/**
 * A new Volume or Transpose, or Sustain switched on or off, shown for a moment while the Overlay piano is hidden.
 * The glass's top line comes back near the bottom of the screen, with the Scene's object or the level on it.
 * The object stays in place unseen, so it moves from the old value to the new one.
 */
export function Brief(props: { sonata: Sonata }) {
  const { sonata } = props
  const [what, setWhat] = createSignal<What>("volume")
  const [shown, setShown] = createSignal(false)
  onSettled(() => {
    let stay: ReturnType<typeof setTimeout> | undefined
    const show = (next: What) => {
      setWhat(next)
      setShown(true)
      clearTimeout(stay)
      stay = setTimeout(() => setShown(false), STAY_MS)
    }
    const stop = sonata.onPlaying((event) => {
      if (event.type === "settings") show(event.change.volume === undefined ? "transpose" : "volume")
      // Held down, the key itself tells the player. Switched on, nothing else does.
      else if (event.type === "sustain" && untrack(() => sonata.settings().sustainMode) === "toggle") show("sustain")
    })
    return () => {
      stop()
      clearTimeout(stay)
    }
  })
  const settings = () => sonata.settings()
  const on = (which: What) => (shown() && what() === which ? "" : undefined)
  const volume = () => percent(settings().volume)
  const sustain = () => (sonata.sustain() ? "on" : "off")
  return (
    <>
      <p class="unseen" role="status">
        <Show when={shown()}>
          <Show when={what() !== "sustain"} fallback={<>Sustain {sustain()}</>}>
            {what() === "volume" ? `Volume ${volume()}` : `Transpose ${signed(settings().transpose)}`}
          </Show>
        </Show>
      </p>
      <div class="ghost" data-shown={shown() ? "" : undefined} inert>
        <i class="ghost-line" />
        <div class="ghost-place" data-shown={on("transpose")}>
          <Transpose sonata={sonata} />
        </div>
        <div
          class="ghost-place ghost-level"
          data-shown={on("volume")}
          style={{ "--part": settings().volume / MAX_VOLUME, "--normal": 1 / MAX_VOLUME }}
        >
          <span>Volume <span class="num">{volume()}</span></span>
        </div>
        <div class="ghost-place ghost-sustain" data-shown={on("sustain")} data-on={sonata.sustain() ? "" : undefined}>
          <span>Sustain {sustain()}</span>
        </div>
      </div>
    </>
  )
}
