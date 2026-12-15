import { SheetError, normalizeText, readSheet, type Sheet } from "./sheet.ts"

const FIELDS = ["title", "author", "year", "transpose", "youtube"]

/** Reads `key: value` lines between two `---`, then takes the rest as the notes, untouched. */
export function sheetFromMarkdown(text: string): Sheet {
  const match = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)([\s\S]*)$/.exec(normalizeText(text))
  if (!match) throw new SheetError("It must start with its details between two --- lines.")

  const values: Record<string, string> = {}
  for (const line of match[1]!.split("\n")) {
    if (!line.trim()) continue
    const colon = line.indexOf(":")
    const field = line.slice(0, colon).trim()
    if (colon < 0 || !FIELDS.includes(field)) {
      throw new SheetError(`"${line.trim()}" isn't one of ${FIELDS.join(", ")}.`)
    }
    if (field in values) throw new SheetError(`"${field}" is there twice.`)
    values[field] = line.slice(colon + 1).trim().replace(/^(["'])(.*)\1$/, "$2")
  }
  return readSheet({ ...values, notes: match[2]!.replace(/^(?:[ \t]*\n)+/, "").replace(/\s+$/, "") })
}
