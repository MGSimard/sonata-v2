import { MAX_TRANSPOSE, MIN_TRANSPOSE } from "../engine/keymap.ts"

export interface Sheet {
  title: string
  author: string | null
  /** When the original song came out. */
  year: number | null
  transpose: number
  youtube: string | null
  /** Exactly as written, in QWERTY characters. */
  notes: string
}

const FORMAT = "sonata-sheet"
const VERSION = 1
const MAX_NAME = 200
const MAX_NOTES = 200_000
const YOUTUBE_HOSTS = /^((www|m|music)\.)?youtube\.com$|^youtu\.be$/

/** A Preset, as Sonata ships it. */
export interface StoredSheet extends Sheet {
  id: string
}

/** Says what is wrong with a Sheet, in words for the person who wrote it. */
export class SheetError extends Error {}

/** The same text whatever system it was saved on. */
export const normalizeText = (text: string) => text.replace(/^\uFEFF+/, "").replace(/\r\n?/g, "\n")

const isBlank = (value: unknown) =>
  value === undefined || value === null || (typeof value === "string" && !value.trim())

function readName(value: unknown, field: string) {
  if (isBlank(value)) return null
  if (typeof value !== "string") throw new SheetError(`${field} must be text.`)
  const name = value.trim().replace(/\s+/g, " ")
  if (name.length > MAX_NAME) throw new SheetError(`${field} is longer than ${MAX_NAME} characters.`)
  return name
}

function readInteger(value: unknown, min: number, max: number, problem: string) {
  if (isBlank(value)) return null
  if (typeof value !== "number" && typeof value !== "string") throw new SheetError(problem)
  const text = String(value).trim()
  const number = Number(text)
  if (!/^[+-]?\d+$/.test(text) || number < min || number > max) throw new SheetError(problem)
  return number
}

function readYouTube(value: unknown) {
  if (isBlank(value)) return null
  const problem = new SheetError("The link must be a YouTube address.")
  if (typeof value !== "string") throw problem
  const address = value.trim()
  let url: URL
  try {
    url = new URL(/^[a-z]+:/i.test(address) ? address : `https://${address}`)
  } catch {
    throw problem
  }
  if (!/^https?:$/.test(url.protocol) || !YOUTUBE_HOSTS.test(url.hostname)) throw problem
  return `https://${url.hostname}${url.pathname}${url.search}`
}

/** Checks values from a form, a file or storage. Throws a SheetError about the first bad one. */
export function readSheet(values: object): Sheet {
  const { title, author, year, transpose, youtube, notes } = values as Record<string, unknown>
  const name = readName(title, "Title")
  if (!name) throw new SheetError("Title is missing.")
  if (isBlank(notes)) throw new SheetError("Notes are missing.")
  if (typeof notes !== "string") throw new SheetError("Notes must be text.")
  if (notes.length > MAX_NOTES) throw new SheetError("Notes are too long.")
  const range = `Transpose must be a whole number from ${MIN_TRANSPOSE} to ${MAX_TRANSPOSE}.`
  return {
    title: name,
    author: readName(author, "Author"),
    year: readInteger(year, 1, 9999, "Year must be a number such as 1997."),
    transpose: readInteger(transpose, MIN_TRANSPOSE, MAX_TRANSPOSE, range) ?? 0,
    youtube: readYouTube(youtube),
    notes: normalizeText(notes),
  }
}

export interface NotePart {
  text: string
  /** Stray notes are shown underlined. Marks are the brackets and pauses around the keys, shown dimmed. */
  kind: "keys" | "stray" | "mark"
}

/** Splits a line into its keys, Stray notes and marks. "_h" becomes h as a Stray note. */
export function readLine(line: string): NotePart[] {
  return line.split(/(_[a-z0-9]|[[\]{}-](?:\s*[[\]{}-])*)/).filter(Boolean).map((text) => {
    if (/^_[a-z0-9]$/.test(text)) return { text: text[1]!, kind: "stray" }
    return { text, kind: /^[[\]{}-]/.test(text) ? "mark" : "keys" }
  })
}

/** "Time (Inception)" is the song and what it's from. */
const splitTitle = (title: string) => title.match(/^(.+?)\s*\(([^()]+)\)$/)

/** The title without what the song is from. */
export const songOf = ({ title }: Sheet) => splitTitle(title)?.[1] ?? title

/** Who wrote it, what it's from and when, as far as known. */
export const creditOf = ({ title, author, year }: Sheet) =>
  [author, splitTitle(title)?.[2], year].filter(Boolean).join(" · ")

export function sheetToJson({ title, author, year, transpose, youtube, notes }: Sheet) {
  const sheet = { title, author, year, transpose, youtube, notes }
  return `${JSON.stringify({ format: FORMAT, version: VERSION, sheet }, null, 2)}\n`
}

export function sheetFromJson(text: string): Sheet {
  let file: unknown
  try {
    file = JSON.parse(text.replace(/^﻿/, ""))
  } catch {
    throw new SheetError("This isn't a valid JSON file.")
  }
  const { format, version, sheet } = (file ?? {}) as Record<string, unknown>
  if (format !== FORMAT || typeof sheet !== "object" || sheet === null) {
    throw new SheetError("This isn't a Sonata Sheet.")
  }
  if (typeof version === "number" && version > VERSION) {
    throw new SheetError("This Sheet needs a newer version of Sonata.")
  }
  if (version !== VERSION) throw new SheetError("This Sheet has an unknown version.")
  return readSheet(sheet)
}

export function fileNameFor({ title }: Sheet) {
  const name = title
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[. ]+|[. ]+$/g, "")
  return `${name || "Sheet"}.json`
}

const titleOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" })

/** Every Sheet whose title and author together hold all the words, sorted by title. */
export function searchSheets<T extends Sheet>(sheets: readonly T[], query: string): T[] {
  const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
  const words = plain(query).split(/\s+/).filter(Boolean)
  return sheets
    .filter(({ title, author }) => words.every((word) => plain(`${title} ${author ?? ""}`).includes(word)))
    .sort((a, b) => titleOrder.compare(a.title, b.title))
}
