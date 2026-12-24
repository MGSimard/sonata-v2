import { expect, it } from "vitest"
import { sheetFromMarkdown } from "./markdown"
import { creditOf, fileNameFor, groupStarts, readLine, readSheet, searchSheets, sheetFromJson, sheetToJson, songOf } from "./sheet"

const notes = "[TEMP160 | TRAN0]\n{[^g]jl} q  e\n\n\t_s v x_1 --"
const full = { title: "Song", author: "Someone", year: 2015, transpose: -3, youtube: "https://youtu.be/abc?t=4", notes }

it("comes back unchanged from an exported file", () => {
  expect(sheetFromJson(sheetToJson(full))).toEqual(full)
  const bare = { title: "Song", author: null, year: null, transpose: 0, youtube: null, notes: "a" }
  expect(sheetFromJson(sheetToJson(bare))).toEqual(bare)
})

it("needs only a title and notes", () => {
  expect(readSheet({ title: " Song ", author: "", year: "", notes: "a\r\nb" })).toEqual({
    title: "Song", author: null, year: null, transpose: 0, youtube: null, notes: "a\nb",
  })
  expect(() => readSheet({ title: " ", notes: "a" })).toThrow("Title is missing.")
  expect(() => readSheet({ title: "Song", notes: "\n" })).toThrow("Notes are missing.")
})

it.each([
  [{ year: "soon" }, "Year"],
  [{ year: 0 }, "Year"],
  [{ transpose: 13 }, "Transpose"],
  [{ transpose: 1.5 }, "Transpose"],
  [{ youtube: "javascript:alert(1)" }, "YouTube"],
  [{ youtube: "https://youtube.com.evil.example/watch" }, "YouTube"],
])("refuses %o", (bad, field) => {
  expect(() => readSheet({ ...full, ...bad })).toThrow(field)
})

it("accepts a YouTube address without its https", () => {
  expect(readSheet({ ...full, youtube: "www.youtube.com/watch?v=abc" }).youtube).toBe(
    "https://www.youtube.com/watch?v=abc",
  )
})

it("refuses files that aren't Sheets, or are from a later version", () => {
  expect(() => sheetFromJson("{")).toThrow("valid JSON")
  expect(() => sheetFromJson("null")).toThrow("Sonata Sheet")
  expect(() => sheetFromJson(sheetToJson(full).replace('"version": 1', '"version": 2'))).toThrow("newer version")
})

it("reads Markdown with its notes untouched", () => {
  const text = '---\r\ntitle: "Song: Part 2"\r\nyear: 2015\r\nauthor:\r\n---\r\n\r\n  [eb] a\r\n\r\n# s\r\n--\r\n'
  expect(sheetFromMarkdown(text)).toEqual({
    title: "Song: Part 2", author: null, year: 2015, transpose: 0, youtube: null, notes: "  [eb] a\n\n# s\n--",
  })
})

it("says what is wrong with Markdown details", () => {
  expect(() => sheetFromMarkdown("a s d")).toThrow("---")
  expect(() => sheetFromMarkdown("---\ntempo: 3\n---\na")).toThrow("tempo: 3")
  expect(() => sheetFromMarkdown("---\ntitle: a\ntitle: b\n---\na")).toThrow("twice")
})

it("marks Stray notes and leaves the rest of a line as written", () => {
  const keys = (text: string) => ({ text, kind: "keys" })
  const stray = (text: string) => ({ text, kind: "stray" })
  const mark = (text: string) => ({ text, kind: "mark" })
  expect(readLine("  [a_s_1]  S ^ _")).toEqual([
    keys("  "), mark("["), keys("a"), stray("s"), stray("1"), mark("]"), keys("  S ^ _"),
  ])
  expect(readLine("{[ad]g} - - s")).toEqual([mark("{["), keys("ad"), mark("]"), keys("g"), mark("} - -"), keys(" s")])
  expect(readLine("")).toEqual([])
})

it("groups measures in fours", () => {
  const starts = (notes: string) => [...groupStarts(notes.split("\n"))]
  const measure = "a s d f"
  expect(starts(Array(9).fill(measure).join("\n"))).toEqual([4, 8])
  expect(starts([measure, measure, "", ...Array(5).fill(measure)].join("\n"))).toEqual([7])
  expect(starts(["l v", ...Array(5).fill(measure)].join("\n"))).toEqual([5])
  expect(starts(["l v", measure, "l v", ...Array(4).fill(measure)].join("\n"))).toEqual([6])
  expect(starts(["[ad] -", ...Array(4).fill(measure)].join("\n"))).toEqual([4])
})

it("names files after the title", () => {
  expect(fileNameFor({ ...full, title: 'AC/DC: "Live"?' })).toBe("AC DC Live.json")
  expect(fileNameFor({ ...full, title: "..." })).toBe("Sheet.json")
})

it("searches title and author, sorted by title", () => {
  const sheets = [
    { ...full, title: "Étude 10", author: "Chopin" },
    { ...full, title: "Étude 2", author: "Chopin" },
    { ...full, title: "Clair de lune", author: "Debussy" },
  ]
  expect(searchSheets(sheets, "").map(({ title }) => title)).toEqual(["Clair de lune", "Étude 2", "Étude 10"])
  expect(searchSheets(sheets, "chopin etude 1").map(({ title }) => title)).toEqual(["Étude 10"])
})

it.each([
  ["Time (Inception)", "Time", "Someone · Inception · 2015"],
  ["Lost My Pieces (Toradora!)", "Lost My Pieces", "Someone · Toradora! · 2015"],
  ["Waltz No 1, Op 6 \"Collapse\"", "Waltz No 1, Op 6 \"Collapse\"", "Someone · 2015"],
  ["(Untitled)", "(Untitled)", "Someone · 2015"],
  ["Song (Live) again", "Song (Live) again", "Someone · 2015"],
])("splits %s into the song and its credit", (title, song, credit) => {
  expect(songOf({ ...full, title })).toBe(song)
  expect(creditOf({ ...full, title })).toBe(credit)
})

it("credits only what is known", () => {
  expect(creditOf({ ...full, author: null, year: null })).toBe("")
  expect(creditOf({ ...full, title: "Time (Inception)", author: null, year: null })).toBe("Inception")
})
