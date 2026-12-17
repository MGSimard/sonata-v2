import { Button } from "@ui-sdk/solid/button"
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@ui-sdk/solid/menu"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/solid/segmented-control"
import { For, Show, createEffect, createMemo, onSettled } from "solid-js"
import { MAX_SHEET_COLUMNS } from "../settings"
import type { StoredSheet } from "../sheets/library"
import { readLine } from "../sheets/sheet"
import type { Sheets } from "../sheets/sheets"
import type { Sonata } from "../sonata"

const PAGES = Array.from({ length: MAX_SHEET_COLUMNS }, (_, i) => String(i + 1))
/** Lines of the last page that stay in view on the next one. */
const KEPT_LINES = 2
/** How far a wheel turns, in pixels, to move one page. */
const WHEEL_STEP = 80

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

      <div
        class="sheet-notes"
        ref={notes}
        role="region"
        aria-label={`Notes of ${props.sheet.title}`}
        tabindex="0"
        data-columns={pages() > 1 ? "" : undefined}
        style={{ "font-size": `${settings().sheetText / 16}rem`, "--columns": pages() }}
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

      <div class="sheet-toolbar sheet-foot">
        <SheetMenu {...props} />
      </div>
    </div>
  )
}

interface Action {
  id: string
  label: string
  run?: () => void
  href?: string
}

/** The Sheet's actions, behind its name. */
function SheetMenu(props: Props) {
  const actions = (): Action[] => {
    const { sheets, sheet, sonata } = props
    const preset = sheets.isPreset(sheet)
    const list: Action[] = []
    // These lead back to Sonata's own window, so they stay there.
    if (!sheets.popout()) {
      list.push(
        preset
          ? { id: "copy", label: "Make a copy", run: () => sheets.copy(sheet) }
          : { id: "edit", label: "Edit", run: () => sheets.edit(sheet) },
      )
      list.push({ id: "export", label: "Export", run: () => sheets.export(sheet) })
      if (!preset) list.push({ id: "delete", label: "Delete", run: () => void sheets.remove(sheet) })
      if (!sonata.phone) list.push({ id: "popout", label: "Pop out", run: () => sheets.popOut() })
    }
    if (sheet.youtube) list.push({ id: "youtube", label: "Listen on YouTube", href: sheet.youtube })
    return list
  }
  const runs = () => actions().filter((action) => !action.href)
  const link = () => actions().find((action) => action.href)

  return (
    <Show when={actions().length}>
      <Menu onAction={(value) => runs().find((action) => action.id === value)?.run?.()}>
        <MenuTrigger class="sheet-btn">Sheet</MenuTrigger>
        <MenuContent class="sheet-menu" side="top" align="end" sideOffset={8}>
          <For each={runs()} keyed={(action) => action.id}>
            {(action) => <MenuItem class="sheet-menu-item" value={action().id}>{action().label}</MenuItem>}
          </For>
          <Show when={link()}>
            {(link) => (
              <>
                <Show when={runs().length}><MenuSeparator class="sheet-menu-line" /></Show>
                <MenuItem
                  class="sheet-menu-item"
                  render={(attrs) => (
                    <a {...(attrs as object)} href={link().href} target="_blank" rel="noopener noreferrer" />
                  )}
                >
                  {link().label}
                </MenuItem>
              </>
            )}
          </Show>
        </MenuContent>
      </Menu>
    </Show>
  )
}
