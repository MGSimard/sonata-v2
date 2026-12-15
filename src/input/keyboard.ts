import type { PlayingEngine } from "../engine/engine"

const isTextField = (element: Element | null) =>
  element instanceof HTMLElement &&
  (element.isContentEditable || element.matches("textarea, select, input:not([type=range], [type=checkbox], [type=radio])"))

/** Keys that operate a focused button or slider. */
const operatesControls = (code: string) => code === "Space" || code.startsWith("Arrow")

/** Sends the keyboard to the engine, except where the player is clearly using something else. */
export function listenToKeyboard(engine: PlayingEngine) {
  /** True once someone moves around the page with Tab, until they click or touch again. */
  let navigating = false

  const down = (event: KeyboardEvent) => {
    const focused = document.activeElement
    if (event.code === "Tab") navigating = true
    if (isTextField(focused)) return
    const onControl = focused instanceof HTMLElement && focused !== document.body
    if (onControl && navigating && operatesControls(event.code)) return
    if (!engine.keyDown(event)) return
    event.preventDefault()
    // A button clicked earlier keeps focus, and would react to the same key.
    if (onControl && !navigating) focused.blur()
  }
  const releaseAll = () => engine.releaseAll(performance.now())

  addEventListener("keydown", down, { capture: true })
  addEventListener("keyup", (event) => engine.keyUp(event), { capture: true })
  // A text field takes the keyboard, so nothing held would be seen coming up.
  addEventListener("focusin", () => isTextField(document.activeElement) && releaseAll(), { capture: true })
  addEventListener("pointerdown", () => (navigating = false), { capture: true })
  addEventListener("blur", releaseAll)
  document.addEventListener("visibilitychange", () => document.hidden && releaseAll())
}
