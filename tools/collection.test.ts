import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterEach, beforeEach, expect, it } from "vitest"
import { sheetFromMarkdown } from "../src/sheets/markdown"
import { sheetToJson } from "../src/sheets/sheet"
import { readCollection } from "./collection"

const markdown = "---\ntitle: One\n---\na s\nd"
let folder: string
const write = (name: string, text: string) => writeFileSync(join(folder, name), text)

beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "collection-"))))
afterEach(() => rmSync(folder, { recursive: true }))

it("reads Markdown and exported files, and leaves the rest", () => {
  write("one.md", markdown)
  write("two.json", sheetToJson({ ...sheetFromMarkdown(markdown), title: "Two" }))
  write("_template.md", "not a Sheet")
  write("notes.txt", "a s d")
  expect(readCollection(folder).map(({ id, title, notes }) => [id, title, notes])).toEqual([
    ["preset:one", "One", "a s\nd"],
    ["preset:two", "Two", "a s\nd"],
  ])
})

it("names the file that is wrong", () => {
  write("bad.md", "---\nyear: 1999\n---\na")
  expect(() => readCollection(folder)).toThrow("collection/bad.md: Title is missing.")
})

it("ships a template that works once copied", () => {
  expect(sheetFromMarkdown(readFileSync(resolve("collection/_template.md"), "utf8")).title).toBe("Song title")
})
