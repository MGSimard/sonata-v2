import { beforeEach, expect, it } from "vitest"
import { EMPTY_DRAFT, Library, type TextStore } from "./library"
import { sheetToJson, type Sheet } from "./sheet"

const song = (title: string): Sheet => ({
  title, author: null, year: null, transpose: 0, youtube: null, notes: "a s d",
})
const file = (name: string, sheet: Sheet) => ({ name, text: sheetToJson(sheet) })

let saved: Map<string, string>
let full: boolean
let store: TextStore
let nextId: number
const open = () => new Library(store, () => `id-${nextId++}`)
const titles = () => open().all().map(({ title }) => title)

beforeEach(() => {
  saved = new Map()
  full = false
  nextId = 1
  store = {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => {
      if (full) throw new Error("full")
      saved.set(key, value)
    },
    removeItem: (key) => void saved.delete(key),
  }
})

it("keeps Sheets for the next visit", () => {
  const { id } = open().save(song("A"), null)!
  open().save(song("B"), null)
  open().save(song("A2"), id)
  expect(titles()).toEqual(["A2", "B"])
  open().remove(id)
  expect(titles()).toEqual(["B"])
})

it("keeps what another tab saved", () => {
  const [one, two] = [open(), open()]
  one.save(song("A"), null)
  two.save(song("B"), null)
  expect(titles()).toEqual(["A", "B"])
})

it("saves an edited Sheet as new if it was deleted meanwhile", () => {
  open().save(song("A"), "gone")
  expect(titles()).toEqual(["A"])
})

it("imports good files, skips exact copies and reports bad ones", () => {
  open().save(song("A"), null)
  const files = [
    file("same.json", song("A")),
    file("preset.json", song("P")),
    file("edited.json", { ...song("A"), notes: "other" }),
    { name: "broken.json", text: "{" },
    file("new.json", song("B")),
    file("again.json", song("B")),
  ]
  const result = open().import(files, [song("P")])
  expect(result.added.map(({ title }) => title)).toEqual(["A", "B"])
  expect(result.skipped).toEqual(["same.json", "preset.json", "again.json"])
  expect(result.failed.map(({ name }) => name)).toEqual(["broken.json"])
  expect(titles()).toEqual(["A", "A", "B"])
})

it("leaves everything as it was when the browser can't save", () => {
  const { id } = open().save(song("A"), null)!
  full = true
  expect(open().save(song("B"), null)).toBeNull()
  expect(open().remove(id)).toBe(false)
  expect(open().import([file("b.json", song("B"))], [])).toMatchObject({ added: [], saved: false })
  expect(open().saveDraft(EMPTY_DRAFT)).toBe(false)
  expect(titles()).toEqual(["A"])
  expect(new Library(null).save(song("A"), null)).toBeNull()
})

it("sets damaged data aside instead of erasing it", () => {
  open().save(song("A"), null)
  const [key] = saved.keys()
  const damaged = JSON.stringify({ version: 1, sheets: [{ id: "x", title: 5 }, { id: "y", ...song("Y") }] })
  saved.set(key!, damaged)
  expect(titles()).toEqual(["Y"])
  open().save(song("B"), null)
  expect(titles()).toEqual(["Y", "B"])
  expect([...saved.values()]).toContain(damaged)
})

it("restores a draft exactly as typed", () => {
  const draft = { ...EMPTY_DRAFT, title: "", year: "19", notes: "a\n" }
  open().saveDraft(draft)
  expect(open().draft()).toEqual(draft)
  const [key] = saved.keys()
  open().saveDraft(null)
  expect(open().draft()).toBeNull()
  saved.set(key!, '{"title":1}')
  expect(open().draft()).toBeNull()
})
