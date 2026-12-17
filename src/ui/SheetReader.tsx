import { Button } from "@ui-sdk/solid/button"
import { ScrollArea, ScrollAreaContent, ScrollAreaViewport } from "@ui-sdk/solid/scroll-area"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/solid/segmented-control"
import { For, Show, createEffect, createMemo, createSignal, onCleanup, onSettled } from "solid-js"
import copiedIcon from "../../docs/icons/copied.svg?raw"
import copyIcon from "../../docs/icons/copy.svg?raw"
import exportIcon from "../../docs/icons/export.svg?raw"
import popOutIcon from "../../docs/icons/pop-out.svg?raw"
import youtubeIcon from "../../docs/icons/youtube.svg?raw"
import { MAX_SHEET_COLUMNS } from "../settings"
import type { StoredSheet } from "../sheets/sheet"
import { readLine } from "../sheets/sheet"
import type { Sheets } from "../sheets/sheets"
import type { Sonata } from "../sonata"
import { BlurEdges } from "./BlurEdges"
import { Tip } from "./Tip"

const PAGES = Array.from({ length: MAX_SHEET_COLUMNS }, (_, i) => String(i + 1))
/** Lines of the last page that stay in view on the next one. */
const KEPT_LINES = 2
/** How far a wheel turns, in pixels, to move one page. */
const WHEEL_STEP = 80
const COPIED_MS = 1600

const signed = (transpose: number) => (transpose > 0 ? `+${transpose}` : transpose < 0 ? `−${-transpose}` : "0")

type Props = { sonata: Sonata; sheets: Sheets; sheet: StoredSheet }

export function SheetReader(props: Props) {
  let notes!: HTMLDivElement
  const settings = () => props.sonata.settings()
  const pages = () => settings().sheetColumns
  const lines = createMemo(() => props.sheet.notes.split("\n"))
  const matches = () => settings().transpose === props.sheet.transpose

  function turn(direction: 1 | -1) {
    const style = getComputedStyle(notes)
    if (pages() === 1) {
      notes.scrollTop += direction * Math.max(notes.clientHeight - KEPT_LINES * parseFloat(style.lineHeight), 40)
      return
    }
    const step = (notes.clientWidth + parseFloat(style.columnGap)) / pages()
    notes.scrollLeft = (Math.round(notes.scrollLeft / step) + direction) * step
  }

  createEffect(
    () => [props.sheet.id, pages()],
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
      if (pages() === 1 || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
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
      {/* Set before playing, so they come first. */}
      <div class="sheet-toolbar">
        <Button
          class="sheet-btn sheet-transpose"
          data-matches={matches() ? "" : undefined}
          disabled={matches()}
          focusableWhenDisabled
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
        <span class="sheet-tool">
          <span class="sheet-label" aria-hidden="true">Pages</span>
          <SegmentedControl
            class="sheet-pages"
            aria-label="Pages"
            value={String(pages())}
            onValueChange={(value) => value && props.sonata.change({ sheetColumns: Number(value) })}
          >
            <SegmentedControlIndicator />
            <For each={PAGES}>{(count) => <SegmentedControlItem class="num" value={count}>{count}</SegmentedControlItem>}</For>
          </SegmentedControl>
        </span>
      </div>

      <ScrollArea class="sheet-scroll">
        <ScrollAreaViewport
          class="sheet-notes"
          ref={notes}
          role="region"
          aria-label={`Notes of ${props.sheet.title}`}
          tabindex="0"
          data-columns={pages() > 1 ? "" : undefined}
          style={{ "font-size": `${settings().sheetText / 16}rem`, "--columns": pages() }}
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
        <SheetActions {...props} />
      </div>
    </div>
  )
}

/** What can be done with the Sheet, as icons named by their tips. */
function SheetActions(props: Props) {
  const [copied, setCopied] = createSignal(false)
  let settle: ReturnType<typeof setTimeout>
  onCleanup(() => clearTimeout(settle))

  async function copy() {
    if (!(await props.sheets.copy(props.sheet))) return
    clearTimeout(settle)
    setCopied(true)
    settle = setTimeout(() => setCopied(false), COPIED_MS)
  }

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
