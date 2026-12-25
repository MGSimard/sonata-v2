const WIDTH = 880
const HEIGHT = 900

/** Opens an empty window that looks like Sonata, or returns null if the browser blocks it. */
export function openPopout(onClose: () => void): Window | null {
  const popout = open("", "", `popup,width=${WIDTH},height=${Math.min(HEIGHT, screen.availHeight)}`)
  if (!popout) return null

  const { head, documentElement } = popout.document
  documentElement.lang = document.documentElement.lang
  // Firefox won't load a stylesheet link into a window like this, so it gets the rules themselves.
  for (const { cssRules } of document.styleSheets) {
    const style = popout.document.createElement("style")
    style.textContent = Array.from(cssRules, (rule) => rule.cssText).join("\n")
    head.append(style)
  }

  // Sonata draws what is in the window, so it can't outlive the page.
  const close = () => popout.close()
  addEventListener("pagehide", close)
  popout.addEventListener("pagehide", () => {
    removeEventListener("pagehide", close)
    close() // refreshing it would leave it empty
    onClose()
  })
  return popout
}
