import { PLAYING_KEYS } from "../engine/keymap"

type KeyboardLock = { lock?(codes: readonly string[]): Promise<void>; unlock?(): void }

/** iPhones can't show a page fullscreen. */
export const canFullscreen = () => document.fullscreenEnabled === true

export const isFullscreen = () => document.fullscreenElement !== null

/**
 * Fullscreen also hands us shortcuts the browser normally keeps, like CTRL+T and CTRL+W.
 * Firefox does that through the request itself, Chromium through a separate call.
 */
export async function enterFullscreen() {
  const options: FullscreenOptions & { keyboardLock: "browser" } = {
    navigationUI: "hide",
    keyboardLock: "browser",
  }
  await document.documentElement.requestFullscreen(options)
  const { keyboard } = navigator as Navigator & { keyboard?: KeyboardLock }
  // Escape is left out so that it always leaves fullscreen right away.
  await keyboard?.lock?.(PLAYING_KEYS).catch(() => {})
}

export async function leaveFullscreen() {
  if (isFullscreen()) await document.exitFullscreen()
}
