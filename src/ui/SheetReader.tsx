import { Button } from "@ui-sdk/solid/button"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/solid/segmented-control"
import { For, Show, createEffect, createMemo, onSettled } from "solid-js"
import { MAX_SHEET_COLUMNS, MAX_SHEET_TEXT, MIN_SHEET_TEXT } from "../settings"
import type { StoredSheet } from "../sheets/library"
import { readLine } from "../sheets/sheet"
import type { Sheets } from "../sheets/sheets"
import type { Sonata } from "../sonata"

const COLUMNS = Array.from({ length: MAX_SHEET_COLUMNS }, (_, i) => String(i + 1))
/** Lines of the last page that stay in view on the next one. */
const KEPT_LINES = 2
/** How far a wheel turns, in pixels, to move one column. */
const WHEEL_STEP = 80

const signed = (transpose: number) => (transpose > 0 ? `+${transpose}` : transpose < 0 ? `−${-transpose}` : "0")

export function SheetReader(props: { sonata: Sonata; sheets: Sheets; sheet: StoredSheet }) {
  let notes!: HTMLDivElement
  const settings = () => props.sonata.settings()
  const columns = () => settings().sheetColumns
  const lines = createMemo(() => props.sheet.notes.split("\n"))
  const matches = () => settings().transpose === props.sheet.transpose
  const resizeText = (by: number) => props.sonata.change({ sheetText: settings().sheetText + by })

  function turn(direction: 1 | -1) {
    const style = getComputedStyle(notes)
    if (columns() === 1) {
      notes.scrollTop += direction * Math.max(notes.clientHeight - KEPT_LINES * parseFloat(style.lineHeight), 40)
      return
    }
    const step = (notes.clientWidth + parseFloat(style.columnGap)) / columns()
    notes.scrollLeft = (Math.round(notes.scrollLeft / step) + direction) * step
  }

  createEffect(
    () => [props.sheet.id, columns()],
    () => {
      notes.scrollTop = 0
      notes.scrollLeft = 0
    },
  )

  onSettled(() => {
    const stopListening = props.sonata.onPlaying((event) => {
      if (event.type === "page") turn(event.direction)
    })
    let turned = 0
    const wheel = (event: WheelEvent) => {
      if (columns() === 1 || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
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
      notes.removeEventListener("wheel", wheel)
    }
  })

  return (
    <div class="sheet-reader">
      <div class="sheet-tools">
        <span class="sheet-tool">
          Transpose {signed(props.sheet.transpose)}
          <Show when={!matches()}>
            <Button
              aria-label={`Apply Transpose ${signed(props.sheet.transpose)}`}
              onClick={() => props.sonata.change({ transpose: props.sheet.transpose })}
            >
              Apply
            </Button>
          </Show>
        </span>
        <span class="sheet-tool" role="group" aria-label="Text size">
          <Button
            aria-label="Smaller text"
            disabled={settings().sheetText <= MIN_SHEET_TEXT}
            onClick={() => resizeText(-1)}
          >
            A−
          </Button>
          <Button
            aria-label="Larger text"
            disabled={settings().sheetText >= MAX_SHEET_TEXT}
            onClick={() => resizeText(1)}
          >
            A+
          </Button>
        </span>
        <span class="sheet-tool">
          <span aria-hidden="true">Columns</span>
          <SegmentedControl
            aria-label="Columns"
            value={String(columns())}
            onValueChange={(value) => value && props.sonata.change({ sheetColumns: Number(value) })}
          >
            <SegmentedControlIndicator />
            <For each={COLUMNS}>{(count) => <SegmentedControlItem value={count}>{count}</SegmentedControlItem>}</For>
          </SegmentedControl>
        </span>
      </div>

      <div
        class="sheet-notes"
        ref={notes}
        role="region"
        aria-label={`Notes of ${props.sheet.title}`}
        tabindex="0"
        data-columns={columns() > 1 ? "" : undefined}
        style={{ "font-size": `${settings().sheetText}px`, "--columns": columns() }}
      >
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
      </div>

      <div class="sheet-tools">
        {/* These lead back to Sonata's own window, so they stay there. */}
        <Show when={!props.sheets.popout()}>
          <Show
            when={!props.sheets.isPreset(props.sheet)}
            fallback={<Button onClick={() => props.sheets.copy(props.sheet)}>Make a copy</Button>}
          >
            <Button onClick={() => props.sheets.edit(props.sheet)}>Edit</Button>
          </Show>
          <Button onClick={() => props.sheets.export(props.sheet)}>Export</Button>
          <Show when={!props.sheets.isPreset(props.sheet)}>
            <Button onClick={() => void props.sheets.remove(props.sheet)}>Delete</Button>
          </Show>
          <Show when={!props.sonata.phone}>
            <Button onClick={() => props.sheets.popOut()}>Pop out</Button>
          </Show>
        </Show>
        <Show when={props.sheet.youtube}>
          {(link) => (
            <a href={link()} target="_blank" rel="noopener noreferrer">Listen on YouTube</a>
          )}
        </Show>
      </div>
    </div>
  )
}
