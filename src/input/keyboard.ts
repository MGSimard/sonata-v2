import type { KeyInput, PlayingEngine } from "../engine/engine"

const isTextField = (element: HTMLElement | null) =>
  element !== null &&
  (element.isContentEditable || element.matches("textarea, select, input:not([type=range], [type=checkbox], [type=radio])"))

/** Keys that operate a focused button or slider. */
const operatesControls = (code: string) => code === "Space" || code.startsWith("Arrow")

/** Sends a window's keyboard to the engine, except where the player is clearly using something else. */
export function listenToKeyboard(engine: PlayingEngine, view: Window = window) {
  const focus = () => view.document.activeElement as HTMLElement | null
  // Every window counts time from when it opened, and the engine goes by this one.
  const behind = performance.now() - view.performance.now()
  const inOurTime = ({ code, repeat, shiftKey, ctrlKey, altKey, metaKey, timeStamp }: KeyboardEvent): KeyInput => ({
    code, repeat, shiftKey, ctrlKey, altKey, metaKey, timeStamp: timeStamp + behind,
  })
  /** True once someone moves around the page with Tab, until they click or touch again. */
  let navigating = false

  const down = (event: KeyboardEvent) => {
    const focused = focus()
    if (event.code === "Tab") navigating = true
    if (isTextField(focused)) return
    // Held down, Enter would flip these back and forth, or press one that has only just taken the focus.
    if (event.repeat && event.key === "Enter" && focused?.matches("[aria-pressed], [aria-expanded]")) event.preventDefault()
    const onControl = focused !== null && focused !== view.document.body
    if (onControl && navigating && operatesControls(event.code)) return
    if (!engine.keyDown(inOurTime(event))) return
    event.preventDefault()
    // A button clicked earlier keeps focus, and would react to the same key.
    if (onControl && !navigating) focused.blur()
  }
  const releaseAll = () => engine.releaseAll(performance.now())

  view.addEventListener("keydown", down, { capture: true })
  view.addEventListener("keyup", (event) => engine.keyUp(inOurTime(event)), { capture: true })
  // A text field takes the keyboard, so nothing held would be seen coming up.
  view.addEventListener("focusin", () => isTextField(focus()) && releaseAll(), { capture: true })
  view.addEventListener("pointerdown", () => (navigating = false), { capture: true })
  view.addEventListener("blur", releaseAll)
  view.addEventListener("pagehide", releaseAll)
  view.document.addEventListener("visibilitychange", () => view.document.hidden && releaseAll())
}
