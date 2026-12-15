import { createSignal, untrack } from "solid-js"
import presets from "virtual:collection"
import type { Sonata } from "../sonata"
import { EMPTY_DRAFT, Library, draftOf, sameDraft, type Draft, type StoredSheet } from "./library"
import { openPopout } from "./popout"
import { SheetError, fileNameFor, normalizeText, readSheet, sheetToJson, type Sheet } from "./sheet"

export type View = "list" | "read" | "edit"

export interface Question {
  title: string
  text: string
  confirm: string
}

const BLOCKED = "Your browser blocked the window. Allow popups for this site, then try again."
const NOT_SAVED = "Your browser couldn't save this. Its storage may be full or blocked."

function browserStorage() {
  try {
    return localStorage
  } catch {
    return null
  }
}

function download(sheet: Sheet) {
  const url = URL.createObjectURL(new Blob([sheetToJson(sheet)], { type: "application/json" }))
  const link = document.createElement("a")
  link.href = url
  link.download = fileNameFor(sheet)
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** The collections, the Sheet being read and the one being written. */
export function createSheets(sonata: Sonata, ask: (question: Question) => Promise<boolean>) {
  const library = new Library(browserStorage())
  let personal = library.all()
  let draft = library.draft()

  const [personalSheets, setPersonal] = createSignal(personal)
  const [currentDraft, setDraft] = createSignal(draft)
  const [message, setMessage] = createSignal("")

  const [popout, setPopout] = createSignal<Window | null>(null)

  const isPreset = (sheet: StoredSheet) => sheet.id.startsWith("preset:")
  const find = (id: string | null) => [...presets, ...personal].find((sheet) => sheet.id === id) ?? null

  const firstView = (): View => (draft?.open ? "edit" : find(sonata.settings().sheet) ? "read" : "list")
  const [view, setView] = createSignal<View>(untrack(firstView))

  function go(next: View, note = "") {
    setMessage(note)
    setView(next)
  }

  function refresh() {
    personal = library.all()
    setPersonal(personal)
  }

  function keepDraft(next: Draft | null) {
    draft = next
    setDraft(next)
    return library.saveDraft(next)
  }

  function isChanged(value: Draft) {
    const target = value.target === null ? null : find(value.target)
    return !sameDraft(value, target ? draftOf(target, target.id) : EMPTY_DRAFT)
  }

  /** Drops the draft, asking first if there is anything in it to lose. */
  async function discard() {
    if (draft && isChanged(draft)) {
      const title = draft.title.trim()
      const agreed = await ask({
        title: "Discard your unsaved changes?",
        text: title ? `You haven't saved your changes to “${title}”.` : "You haven't saved the Sheet you were writing.",
        confirm: "Discard",
      })
      if (!agreed) return false
    }
    keepDraft(null)
    return true
  }

  async function write(next: Draft, note = "") {
    if (!(await discard())) return
    keepDraft(next)
    go("edit", note)
  }

  function open(id: string, note = "") {
    const another = id !== sonata.settings().sheet
    sonata.change(another ? { sheet: id, sheetColumns: 1 } : { sheet: id })
    go("read", note)
  }

  addEventListener("storage", (event) => {
    if (event.storageArea !== browserStorage()) return
    refresh()
    if (find(sonata.settings().sheet)) return
    if (view() === "read") go("list")
    popout()?.close()
  })

  return {
    presets,
    personal: personalSheets,
    draft: currentDraft,
    view,
    message,
    isPreset,
    current: () => {
      const all = [...presets, ...personalSheets()]
      return all.find((sheet) => sheet.id === sonata.settings().sheet) ?? null
    },
    open,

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

    create: () => write(EMPTY_DRAFT),

    edit(sheet: StoredSheet) {
      if (draft?.target === sheet.id) {
        keepDraft({ ...draft, open: true })
        go("edit")
      } else void write(draftOf(sheet, sheet.id))
    },

    copy(sheet: StoredSheet) {
      const saved = library.save(sheet, null)
      if (!saved) return setMessage(NOT_SAVED)
      refresh()
      open(saved.id, "Copied to your Sheets. You can edit this one.")
    },

    change(change: Partial<Draft>) {
      if (draft) setMessage(keepDraft({ ...draft, ...change }) ? "" : NOT_SAVED)
    },

    resume() {
      if (!draft) return
      keepDraft({ ...draft, open: true })
      go("edit")
    },

    async discard() {
      const from = view()
      if (!(await discard())) return
      if (from === "edit") go(find(sonata.settings().sheet) ? "read" : "list")
    },

    /** Leaves the editor. Anything unsaved waits in the list. */
    leave() {
      if (draft) keepDraft(isChanged(draft) ? { ...draft, open: false } : null)
      go("list")
    },

    save() {
      if (!draft) return
      let sheet: Sheet
      try {
        sheet = readSheet(draft)
      } catch (error) {
        if (!(error instanceof SheetError)) throw error
        return setMessage(error.message)
      }
      const saved = library.save(sheet, draft.target)
      if (!saved) return setMessage(NOT_SAVED)
      refresh()
      keepDraft(null)
      open(saved.id)
    },

    async remove(sheet: StoredSheet) {
      const agreed = await ask({
        title: `Delete “${sheet.title}”?`,
        text: "It will be gone from this browser. Export it first if you want to keep a copy.",
        confirm: "Delete",
      })
      if (!agreed) return
      if (!library.remove(sheet.id)) return setMessage(NOT_SAVED)
      refresh()
      if (sonata.settings().sheet === sheet.id) sonata.change({ sheet: null, sheetColumns: 1 })
      go("list", `Deleted “${sheet.title}”.`)
    },

    export: (sheet: Sheet) => download(sheet),

    async import(files: readonly File[]) {
      const read = await Promise.all(
        files.map(async (file) => ({ name: file.name, text: await file.text().catch(() => "") })),
      )
      const isText = ({ name }: { name: string }) => /\.txt$/i.test(name)
      const [text, ...otherTexts] = read.filter(isText)
      const { added, skipped, failed, saved } = library.import(read.filter((file) => !isText(file)), presets)
      refresh()

      const notes: string[] = []
      if (!saved) notes.push(NOT_SAVED)
      if (added.length) notes.push(`Added ${added.map(({ title }) => `“${title}”`).join(", ")}.`)
      if (skipped.length) notes.push(`Skipped ${skipped.join(", ")}: already in your collection.`)
      for (const { name, reason } of failed) notes.push(`${name}: ${reason}`)
      if (otherTexts.length) notes.push("Text files open one at a time, so only the first was opened.")

      if (text) {
        const note = [...notes, "Add a title, then save."].join("\n")
        await write({ ...EMPTY_DRAFT, notes: normalizeText(text.text) }, note)
      } else setMessage(notes.join("\n"))
    },
  }
}

export type Sheets = ReturnType<typeof createSheets>
