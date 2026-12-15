import { SheetError, readSheet, sameSheet, sheetFromJson, type Sheet } from "./sheet"

/** A Sheet in a collection. Presets have an id starting with "preset:". */
export interface StoredSheet extends Sheet {
  id: string
}

/** What is being written in the editor, kept as typed even while it isn't a valid Sheet. */
export interface Draft {
  /** The personal Sheet it will replace, or null for a new one. */
  target: string | null
  /** False once the player has left the editor without saving. */
  open: boolean
  title: string
  author: string
  year: string
  transpose: number
  youtube: string
  notes: string
}

export type TextStore = Pick<Storage, "getItem" | "setItem" | "removeItem">

export interface ImportFile {
  name: string
  text: string
}

export interface ImportResult {
  added: StoredSheet[]
  skipped: string[]
  failed: { name: string; reason: string }[]
  /** False when the browser refused to save, so nothing was added. */
  saved: boolean
}

const SHEETS_KEY = "sonata.sheets"
const DRAFT_KEY = "sonata.draft"
/** Sheets that could not be read are set aside here, so saving never erases them. */
const DAMAGED_KEY = "sonata.sheets.damaged"
const VERSION = 1

export const EMPTY_DRAFT: Draft = {
  target: null,
  open: true,
  title: "",
  author: "",
  year: "",
  transpose: 0,
  youtube: "",
  notes: "",
}

export const draftOf = (sheet: Sheet, target: string | null): Draft => ({
  target,
  open: true,
  title: sheet.title,
  author: sheet.author ?? "",
  year: sheet.year === null ? "" : String(sheet.year),
  transpose: sheet.transpose,
  youtube: sheet.youtube ?? "",
  notes: sheet.notes,
})

const CONTENT = ["title", "author", "year", "transpose", "youtube", "notes"] as const

export const sameDraft = (a: Draft, b: Draft) => CONTENT.every((field) => a[field] === b[field])

function parseStored(text: string | null): { sheets: StoredSheet[]; damaged: boolean } {
  if (text === null) return { sheets: [], damaged: false }
  try {
    const { version, sheets } = JSON.parse(text) as { version: unknown; sheets: unknown }
    if (version !== VERSION || !Array.isArray(sheets)) return { sheets: [], damaged: true }
    const good: StoredSheet[] = []
    for (const entry of sheets) {
      try {
        if (typeof entry.id === "string") good.push({ ...readSheet(entry), id: entry.id })
      } catch {
        // Missing from `good`, which marks the whole as damaged.
      }
    }
    return { sheets: good, damaged: good.length < sheets.length }
  } catch {
    return { sheets: [], damaged: true }
  }
}

/**
 * The player's own Sheets in this browser. Every change starts from what is stored now,
 * so two open tabs don't undo each other.
 */
export class Library {
  #store: TextStore | null
  #makeId: () => string

  constructor(store: TextStore | null, makeId: () => string = () => crypto.randomUUID()) {
    this.#store = store
    this.#makeId = makeId
  }

  all(): StoredSheet[] {
    return parseStored(this.#read(SHEETS_KEY)).sheets
  }

  /** Replaces the Sheet with this id, or adds a new one. Returns null if it could not be saved. */
  save(sheet: Sheet, id: string | null): StoredSheet | null {
    const sheets = this.all()
    const index = sheets.findIndex((other) => other.id === id)
    const stored = { ...sheet, id: index < 0 ? this.#makeId() : sheets[index]!.id }
    if (index < 0) sheets.push(stored)
    else sheets[index] = stored
    return this.#write(sheets) ? stored : null
  }

  remove(id: string): boolean {
    return this.#write(this.all().filter((sheet) => sheet.id !== id))
  }

  /** Adds each good file. Exact copies of what is already here or in `presets` are skipped. */
  import(files: readonly ImportFile[], presets: readonly Sheet[]): ImportResult {
    const sheets = this.all()
    const result: ImportResult = { added: [], skipped: [], failed: [], saved: true }
    for (const { name, text } of files) {
      try {
        const sheet = sheetFromJson(text)
        if ([...sheets, ...presets].some((other) => sameSheet(other, sheet))) {
          result.skipped.push(name)
          continue
        }
        const stored = { ...sheet, id: this.#makeId() }
        sheets.push(stored)
        result.added.push(stored)
      } catch (error) {
        const reason = error instanceof SheetError ? error.message : "It could not be read."
        result.failed.push({ name, reason })
      }
    }
    if (result.added.length && !this.#write(sheets)) return { ...result, added: [], saved: false }
    return result
  }

  draft(): Draft | null {
    try {
      const value = JSON.parse(this.#read(DRAFT_KEY) ?? "null") as Partial<Draft> | null
      if (!value) return null
      const good = Object.entries(EMPTY_DRAFT).every(([field, empty]) => {
        const type = typeof value[field as keyof Draft]
        return field === "target" ? value.target === null || type === "string" : type === typeof empty
      })
      return good ? (value as Draft) : null
    } catch {
      return null
    }
  }

  saveDraft(draft: Draft | null): boolean {
    try {
      if (!this.#store) return false
      if (draft) this.#store.setItem(DRAFT_KEY, JSON.stringify(draft))
      else this.#store.removeItem(DRAFT_KEY)
      return true
    } catch {
      return false
    }
  }

  #read(key: string) {
    try {
      return this.#store?.getItem(key) ?? null
    } catch {
      return null
    }
  }

  #write(sheets: StoredSheet[]): boolean {
    try {
      if (!this.#store) return false
      const before = this.#store.getItem(SHEETS_KEY)
      if (before !== null && parseStored(before).damaged) this.#store.setItem(DAMAGED_KEY, before)
      this.#store.setItem(SHEETS_KEY, JSON.stringify({ version: VERSION, sheets }))
      return true
    } catch {
      return false
    }
  }
}
