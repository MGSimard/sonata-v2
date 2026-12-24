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

function download(sheet: Sheet) {
  const url = URL.createObjectURL(new Blob([sheetToJson(sheet)], { type: "application/json" }))
  const link = document.createElement("a")
  link.href = url
  link.download = fileNameFor(sheet)
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** The Presets and the one being read. */
export function createSheets(sonata: Pick<Sonata, "settings" | "change" | "listenTo">) {
  const [popout, setPopout] = createSignal<Window | null>(null)
  const [blocked, setBlocked] = createSignal(false)

  const find = (id: string | null) => presets().find((sheet) => sheet.id === id) ?? null

  const [view, setView] = createSignal<View>(untrack(() => (find(sonata.settings().sheet) ? "read" : "list")))

  return {
    presets,
    view,
    current: () => find(sonata.settings().sheet),

    open(id: string) {
      sonata.change({ sheet: id })
      setView("read")
      setBlocked(false)
    },

    /** The window the Sheet is being read in, if it isn't in the panel. */
    popout,
    /** The browser refused to open that window. */
    blocked,
    popOut() {
      const opened = openPopout(() => {
        setPopout(null)
        if (view() === "list" && find(sonata.settings().sheet)) setView("read")
        sonata.change({ sheetsOpen: true })
      })
      setBlocked(!opened)
      if (!opened) return
      sonata.listenTo(opened)
      setPopout(opened)
    },

    /** The panel steps aside while its Sheet is in a window, until another is wanted. */
    panelOpen: () => sonata.settings().sheetsOpen && !(popout() && view() === "read"),
    openPanel(open: boolean) {
      if (open && popout() && view() === "read") setView("list")
      setBlocked(false)
      sonata.change({ sheetsOpen: open })
    },

    list: () => setView("list"),

    export: (sheet: Sheet) => download(sheet),
  }
}

export type Sheets = ReturnType<typeof createSheets>
