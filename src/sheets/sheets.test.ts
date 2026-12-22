import { createSignal } from "solid-js"
import { afterEach, expect, it, vi } from "vitest"
import { defaultSettings } from "../settings"
import { createSheets } from "./sheets"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function reader() {
  const [settings, setSettings] = createSignal(defaultSettings(false))
  const sheets = createSheets({
    settings,
    change: (update) => void setSettings((before) => ({ ...before, ...update })),
  })
  const writeText = vi.fn<Clipboard["writeText"]>()
  vi.stubGlobal("window", { navigator: { clipboard: { writeText } } })
  const [first, second] = sheets.presets()
  sheets.open(first!.id)
  return { sheets, writeText, first: first!, second: second! }
}

it("ignores a late failure after navigating away and back", async () => {
  const { sheets, writeText, first, second } = reader()
  const pending = Promise.withResolvers<void>()
  writeText.mockReturnValueOnce(pending.promise)
  const copy = sheets.copy(first)
  sheets.open(second.id)
  sheets.open(first.id)
  pending.reject(new Error("denied"))
  await copy
  expect(sheets.message()).toBe("")
})

it("doesn't tell the next Sheet that the last one's notes were copied", async () => {
  const { sheets, writeText, first, second } = reader()
  const pending = Promise.withResolvers<void>()
  writeText.mockReturnValueOnce(pending.promise)
  const copy = sheets.copy(first)
  sheets.open(second.id)
  pending.resolve()
  await copy
  expect(sheets.copied()).toBe(false)
  expect(sheets.message()).toBe("")
})

it("keeps a newer Sheet's clipboard error when an old write succeeds", async () => {
  const { sheets, writeText, first, second } = reader()
  const pending = Promise.withResolvers<void>()
  writeText.mockReturnValueOnce(pending.promise).mockRejectedValueOnce(new Error("denied"))
  const copy = sheets.copy(first)
  sheets.open(second.id)
  await sheets.copy(second)
  pending.resolve()
  await copy
  expect(sheets.message()).toContain("clipboard")
  expect(sheets.copied()).toBe(false)
})

it("clears successful feedback on navigation and on timeout", async () => {
  vi.useFakeTimers()
  const { sheets, writeText, first, second } = reader()
  writeText.mockResolvedValue(undefined)
  await sheets.copy(first)
  expect(sheets.copied()).toBe(true)
  sheets.open(second.id)
  expect(sheets.copied()).toBe(false)
  await sheets.copy(second)
  vi.runAllTimers()
  expect(sheets.copied()).toBe(false)
})
