import { Button } from "@ui-sdk/solid/button"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import {
  NumberInput, NumberInputControl, NumberInputDecrement, NumberInputGroup, NumberInputIncrement,
} from "@ui-sdk/solid/number-input"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@ui-sdk/solid/popover"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/solid/segmented-control"
import { ScrollArea, ScrollAreaContent, ScrollAreaViewport } from "@ui-sdk/solid/scroll-area"
import { For, Show, createEffect, createMemo, createSignal, onSettled } from "solid-js"
import copiedIcon from "../../docs/icons/copied.svg?raw"
import copyIcon from "../../docs/icons/copy.svg?raw"
import exportIcon from "../../docs/icons/export.svg?raw"
import popOutIcon from "../../docs/icons/pop-out.svg?raw"
import sheetDisplayIcon from "../../docs/icons/sheet-display.svg?raw"
import youtubeIcon from "../../docs/icons/youtube.svg?raw"
import { MAX_SHEET_TEXT, MIN_SHEET_TEXT, type Settings } from "../settings"
import type { StoredSheet } from "../sheets/sheet"
import { readLine } from "../sheets/sheet"
import type { Sheets } from "../sheets/sheets"
import type { Sonata } from "../sonata"
import { BlurEdges } from "./BlurEdges"
import { Tip } from "./Tip"

const MAX_COLUMNS = 4
/** Narrowest a column may get, in characters, before Auto stops adding columns. */
const MIN_COLUMN_CH = 18
const MAX_COLUMN_CH = 32
/** Lines of the last page that stay in view on the next one. */
const KEPT_LINES = 2
/** How far a wheel turns, in pixels, to move one page. */
const WHEEL_STEP = 80

const START = { line: 0, passed: 0 }

const signed = (transpose: number) => (transpose > 0 ? `+${transpose}` : transpose < 0 ? `−${-transpose}` : "0")

type Props = { sonata: Sonata; sheets: Sheets; sheet: StoredSheet }

export function SheetReader(props: Props) {
  let notes!: HTMLDivElement
  const settings = () => props.sonata.settings()
  // Settings change as one, so these tell the ones that reflow the notes from the rest.
  const sheetId = createMemo(() => props.sheet.id)
  const text = createMemo(() => settings().sheetText)
  const single = createMemo(() => settings().sheetLayout === "single")
  const [columns, setColumns] = createSignal(1)
  const [where, setWhere] = createSignal({ first: 0, total: 1 })
  const lines = createMemo(() => props.sheet.notes.split("\n"))
  const matches = () => settings().transpose === props.sheet.transpose
  // A typical long line rather than the longest, so one stray line wraps instead of narrowing every column.
  const typicalLine = createMemo(() => {
    const lengths = lines().map((line) => line.length).sort((a, b) => a - b)
    return lengths[Math.floor(lengths.length * 0.9)] ?? 0
  })

  /** The line at the start of the view, and the share of it already scrolled past. It stays there while the notes reflow. */
  let place = START
  /** The view as fit() left it. Scrolling to anywhere else is the player's doing. */
  let fitted = { left: 0, top: 0, width: 0, height: 0 }
  const rows = () => notes.getElementsByClassName("sheet-line")

  function remember() {
    const view = notes.getBoundingClientRect()
    const halfColumn = columnStep() / 2
    const isSingle = single()
    for (let line = 0; line < rows().length; line++) {
      const row = rows()[line]!.getBoundingClientRect()
      if (isSingle ? row.bottom <= view.top + 1 : row.left <= view.left - halfColumn) continue
      place = { line, passed: isSingle ? Math.max(0, (view.top - row.top) / row.height) : 0 }
      return
    }
  }

  function restore(isSingle: boolean) {
    const row = rows()[place.line]?.getBoundingClientRect()
    if (row) {
      const view = notes.getBoundingClientRect()
      if (isSingle) notes.scrollTop += row.top + place.passed * row.height - view.top
      else notes.scrollLeft += row.left - view.left
    }
    fitted = { left: notes.scrollLeft, top: notes.scrollTop, width: notes.clientWidth, height: notes.clientHeight }
  }

  const gapOf = () => parseFloat(getComputedStyle(notes).columnGap) || 0
  const columnStep = (count = columns()) => (notes.clientWidth + gapOf()) / count

  /** The fewest columns that show the whole Sheet, or as many as the width allows. */
  function fit(isSingle = single(), typical = typicalLine()) {
    if (isSingle) {
      setColumns(1)
      restore(true)
      return track(1, true)
    }
    const style = getComputedStyle(notes)
    const gap = parseFloat(style.columnGap)
    const narrowest = Math.min(Math.max(typical, MIN_COLUMN_CH), MAX_COLUMN_CH) * parseFloat(style.fontSize) * 0.6
    const most = Math.max(1, Math.min(MAX_COLUMNS, Math.floor((notes.clientWidth + gap) / (narrowest + gap))))
    let count = 1
    for (; count < most; count++) {
      notes.style.setProperty("--columns", String(count))
      if (notes.scrollWidth <= notes.clientWidth + 1) break
    }
    notes.style.setProperty("--columns", String(count))
    setColumns(count)
    restore(false)
    track(count, false)
  }

  function track(count = columns(), isSingle = single()) {
    if (isSingle) return setWhere({ first: 0, total: 1 })
    const step = columnStep(count)
    setWhere({
      first: Math.round(notes.scrollLeft / step),
      total: Math.max(count, Math.round((notes.scrollWidth + gapOf()) / step)),
    })
  }

  function turn(direction: 1 | -1) {
    if (single()) {
      const line = parseFloat(getComputedStyle(notes).lineHeight)
      notes.scrollTop += direction * Math.max(notes.clientHeight - KEPT_LINES * line, 40)
      return
    }
    const step = columnStep()
    notes.scrollLeft = (Math.round(notes.scrollLeft / step) + direction) * step
  }

  createEffect(
    () => [sheetId(), text(), single(), typicalLine()] as const,
    ([id, , isSingle, typical], before) => {
      if (id !== before?.[0]) place = START
      fit(isSingle, typical)
    },
  )

  onSettled(() => {
    const stopListening = props.sonata.onPlaying((event) => {
      if (event.type === "page") turn(event.direction)
    })
    // In the pop-out, the game's own observer would wait for the game to draw.
    const { ResizeObserver } = notes.ownerDocument.defaultView!
    const resized = new ResizeObserver(() => fit())
    resized.observe(notes)
    const scrolled = () => {
      track()
      const { left, top, width, height } = fitted
      // A new size can move the notes before fit() puts them back.
      if (notes.clientWidth !== width || notes.clientHeight !== height) return
      if (notes.scrollLeft === left && notes.scrollTop === top) return
      fitted.left = NaN // coming back here later is the player's doing too
      remember()
    }
    notes.addEventListener("scroll", scrolled, { passive: true })
    let turned = 0
    const wheel = (event: WheelEvent) => {
      if (single() || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
      event.preventDefault()
      const pixels = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? event.deltaY : event.deltaY * 40
      if (pixels * turned < 0) turned = 0
      turned += pixels
      if (Math.abs(turned) < WHEEL_STEP) return
      turn(turned > 0 ? 1 : -1)
      turned = 0
    }
    notes.addEventListener("wheel", wheel, { passive: false })
    return () => {
      stopListening()
      resized.disconnect()
      notes.removeEventListener("scroll", scrolled)
      notes.removeEventListener("wheel", wheel)
    }
  })

  return (
    <div class="sheet-reader">
      {/* Set before playing, so it comes first. */}
      <div class="sheet-toolbar">
        <Button
          class="sheet-btn sheet-transpose"
          data-matches={matches() ? "" : undefined}
          aria-label={
            matches()
              ? `Transpose ${signed(props.sheet.transpose)}, set on the piano`
              : `Set the piano's Transpose to ${signed(props.sheet.transpose)}`
          }
          onClick={() => props.sonata.change({ transpose: props.sheet.transpose })}
        >
          <span class="sheet-label">Transpose</span>
          <span class="num">{signed(props.sheet.transpose)}</span>
        </Button>
        <ReadingOptions sonata={props.sonata} />
      </div>

      <ScrollArea class="sheet-scroll">
        <ScrollAreaViewport
          class="sheet-notes"
          ref={notes}
          role="region"
          aria-label={`Notes of ${props.sheet.title}`}
          tabindex="0"
          data-columns={single() ? undefined : ""}
          style={{ "font-size": `${text() / 16}rem`, "--columns": columns() }}
        >
          <ScrollAreaContent>
            <For each={lines()} keyed={false}>
              {(line) => (
                <div class="sheet-line">
                  <For each={readLine(line())}>
                    {(word) =>
                      word.some(({ stray }) => stray) ? (
                        <span class="stray-word">
                          <For each={word}>
                            {({ text, stray }) =>
                              stray ? (
                                <span class={/[gjpqy]/.test(text) ? "stray tail" : "stray"}>
                                  {/* Invisible, but copied with the note. */}
                                  <span class="stray-prefix">_</span>
                                  {text}
                                </span>
                              ) : (
                                text
                              )
                            }
                          </For>
                        </span>
                      ) : (
                        word[0]!.text
                      )
                    }
                  </For>
                </div>
              )}
            </For>
          </ScrollAreaContent>
        </ScrollAreaViewport>
        <BlurEdges />
      </ScrollArea>

      <div class="sheet-toolbar sheet-foot">
        {/* Only while columns run off to the right: how much of the Sheet is in view, and where. */}
        <Show when={where().total > columns()}>
          <span class="sheet-where" aria-hidden="true">
            <span style={{ width: `${(columns() / where().total) * 100}%`, left: `${(where().first / where().total) * 100}%` }} />
          </span>
        </Show>
        <SheetActions {...props} />
      </div>
    </div>
  )
}

/** What can be done with the Sheet, as icons named by their tips. */
function SheetActions(props: Props) {
  const copied = () => props.sheets.copied()
  const copy = () => void props.sheets.copy(props.sheet)

  return (
    <>
      <Tip label={copied() ? "Copied" : "Copy notes"}>
        {(trigger) => (
          <Button {...trigger} class="sheet-btn sheet-icon sheet-copy" data-copied={copied() ? "" : undefined} onClick={copy}>
            <span class="icon icon-copy" aria-hidden="true" innerHTML={copyIcon} />
            <span class="icon icon-copied" aria-hidden="true" innerHTML={copiedIcon} />
          </Button>
        )}
      </Tip>
      <span class="visually-hidden" role="status">{copied() ? "Notes copied" : ""}</span>
      <Tip label="Export">
        {(trigger) => (
          <Button {...trigger} class="sheet-btn sheet-icon" onClick={() => props.sheets.export(props.sheet)}>
            <span class="icon" aria-hidden="true" innerHTML={exportIcon} />
          </Button>
        )}
      </Tip>
      <Show when={!props.sheets.popout() && !props.sonata.phone}>
        <Tip label="Pop out">
          {(trigger) => (
            <Button {...trigger} class="sheet-btn sheet-icon" onClick={() => props.sheets.popOut()}>
              <span class="icon" aria-hidden="true" innerHTML={popOutIcon} />
            </Button>
          )}
        </Tip>
      </Show>
      <Show when={props.sheet.youtube}>
        {(href) => (
          <Tip label="Listen on YouTube">
            {(trigger) => (
              <a {...trigger} class="sheet-btn sheet-icon" href={href()} target="_blank" rel="noopener noreferrer">
                <span class="icon" aria-hidden="true" innerHTML={youtubeIcon} />
              </a>
            )}
          </Tip>
        )}
      </Show>
    </>
  )
}

function ReadingOptions(props: { sonata: Sonata }) {
  const settings = () => props.sonata.settings()
  return (
    <Popover>
      <Tip label="Display options">
        {(trigger) => (
          <PopoverTrigger {...trigger} class="sheet-btn sheet-icon reading-trigger" aria-label="Display options">
            <span class="icon" aria-hidden="true" innerHTML={sheetDisplayIcon} />
          </PopoverTrigger>
        )}
      </Tip>
      <PopoverContent class="reading-options glass glass-ui" initialFocus="content" align="end" sideOffset={6}>
        <PopoverTitle class="visually-hidden">Display options</PopoverTitle>
        <Field class="setting">
          <div class="setting-text">
            <FieldLabel>
              Text size<span class="visually-hidden"> in pixels</span>
            </FieldLabel>
          </div>
          <NumberInput
            min={MIN_SHEET_TEXT}
            max={MAX_SHEET_TEXT}
            value={settings().sheetText}
            onValueChange={(size) => size !== null && props.sonata.change({ sheetText: size })}
          >
            <NumberInputGroup>
              <NumberInputDecrement />
              <span class="number-field">
                <NumberInputControl class="num" />
                <span class="unit" aria-hidden="true">px</span>
              </span>
              <NumberInputIncrement />
            </NumberInputGroup>
          </NumberInput>
        </Field>
        <Field class="setting">
          <FieldLabel>Columns</FieldLabel>
          <SegmentedControl
            value={settings().sheetLayout}
            onValueChange={(layout) => layout && props.sonata.change({ sheetLayout: layout as Settings["sheetLayout"] })}
          >
            <SegmentedControlIndicator />
            <SegmentedControlItem value="auto">Auto</SegmentedControlItem>
            <SegmentedControlItem value="single">Single</SegmentedControlItem>
          </SegmentedControl>
        </Field>
      </PopoverContent>
    </Popover>
  )
}
