import { createSignal, untrack } from "solid-js"
import collection from "virtual:collection"
import type { Sonata } from "../sonata"
import { openPopout } from "./popout"
import { fileNameFor, sheetToJson, type Sheet } from "./sheet"

export type View = "list" | "read"

const [presets, setPresets] = createSignal(collection)

// Saving a preset while the dev server runs swaps the Presets in place, so the game keeps its state.
if (import.meta.hot) {
  import.meta.hot.on("sonata:collection", (next: typeof collection) => {
    document.querySelector("vite-error-overlay")?.remove()
    setPresets(() => next)
  })
}

const BLOCKED = "Your browser blocked the window. Allow popups for this site, then try again."

function download(sheet: Sheet) {
  const url = URL.createObjectURL(new Blob([sheetToJson(sheet)], { type: "application/json" }))
  const link = document.createElement("a")
  link.href = url
  link.download = fileNameFor(sheet)
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** The Presets and the one being read. */
export function createSheets(sonata: Sonata) {
  const [message, setMessage] = createSignal("")
  const [popout, setPopout] = createSignal<Window | null>(null)

  const find = (id: string | null) => presets().find((sheet) => sheet.id === id) ?? null

  const [view, setView] = createSignal<View>(untrack(() => (find(sonata.settings().sheet) ? "read" : "list")))

  function go(next: View, note = "") {
    setMessage(note)
    setView(next)
  }

  return {
    presets,
    view,
    message,
    current: () => find(sonata.settings().sheet),

    open(id: string) {
      sonata.change({ sheet: id })
      go("read")
    },

    /** The window the Sheet is being read in, if it isn't in the panel. */
    popout,
    popOut() {
      const opened = openPopout(() => {
        setPopout(null)
        if (view() === "list" && find(sonata.settings().sheet)) go("read")
        sonata.change({ sheetsOpen: true })
      })
      if (opened) setPopout(opened)
      else setMessage(BLOCKED)
    },

    /** The panel steps aside while its Sheet is in a window, until another is wanted. */
    panelOpen: () => sonata.settings().sheetsOpen && !(popout() && view() === "read"),
    openPanel(open: boolean) {
      if (open && popout() && view() === "read") go("list")
      sonata.change({ sheetsOpen: open })
    },

    list: () => go("list"),

    async copy(sheet: Sheet) {
      const clipboard = (popout() ?? window).navigator.clipboard
      try {
        await clipboard.writeText(sheet.notes)
        setMessage("")
        return true
      } catch {
        setMessage("Couldn't reach the clipboard. Select the notes and copy them instead.")
        return false
      }
    },

    export: (sheet: Sheet) => download(sheet),
  }
}

export type Sheets = ReturnType<typeof createSheets>
