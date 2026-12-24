import { Button } from "@ui-sdk/solid/button"
import { For, Show, createSignal, flush, onSettled } from "solid-js"
import close from "../../docs/icons/close.svg?raw"
import { centredBox, fitBox, type Area } from "../sheets/panel-box"
import { creditOf, songOf, type StoredSheet } from "../sheets/sheet"
import type { Sheets } from "../sheets/sheets"
import type { Sonata } from "../sonata"
import {
  FloatingPanel, FloatingPanelBar, FloatingPanelButton, FloatingPanelGrip, FloatingPanelHandle,
} from "./floating-panel"
import { SheetList } from "./SheetList"
import { SheetReader } from "./SheetReader"
import { Tip } from "./Tip"

const EDGES = ["n", "e", "s", "w", "ne", "nw", "sw"] as const
/** How far the pointer goes, in pixels, before a press on the title is a drag. */
const DRAG = 4

/** A glass panel the player can move and resize anywhere on the screen. It first opens in the middle. */
export function SheetPanel(props: { sonata: Sonata; sheets: Sheets }) {
  let space!: HTMLDivElement
  let search!: HTMLInputElement
  let title: HTMLButtonElement | undefined
  let barHeight = 0
  const [area, setArea] = createSignal<Area | null>(null)
  const current = () => props.sheets.current()
  const listing = () => props.sheets.view() === "list" || !current()

  function openList() {
    props.sheets.list()
    // On a touch screen, the on-screen keyboard would cover the list.
    if (matchMedia("(pointer: coarse)").matches) return
    flush()
    search.focus()
  }

  function choose(id: string) {
    props.sheets.open(id)
    flush()
    title?.focus()
  }

  function closePanel(event: MouseEvent) {
    props.sheets.openPanel(false)
    // The keyboard's clicks have no detail.
    if (!event.detail) document.querySelector<HTMLElement>('[data-name="sheets"]')?.focus()
  }

  onSettled(() => {
    const measure = () => {
      barHeight = document.querySelector<HTMLElement>(".bar")?.offsetHeight ?? 0
      setArea({ width: space.clientWidth, height: space.clientHeight })
    }
    const resized = new ResizeObserver(measure)
    resized.observe(space)
    measure()
    return () => resized.disconnect()
  })

  return (
    <div class="sheet-space" ref={space}>
      <Show when={area()}>
        {(area) => (
          <FloatingPanel
            class="sheet-panel glass-ui"
            aria-label="Sheets"
            box={fitBox(props.sonata.settings().sheetBox ?? centredBox(area(), barHeight), area())}
            area={area()}
            onBoxChange={(next) => props.sonata.change({ sheetBox: next })}
          >
            <FloatingPanelBar class="sheet-head">
              <FloatingPanelGrip class="sheet-grip" aria-label="Move Sheets">Move</FloatingPanelGrip>
              <hgroup class="sheet-heading">
                <Show when={current()} fallback={<h2 class="sheet-title">Sheets</h2>}>
                  {(sheet) => (
                    <>
                      <h2 class="sheet-title">
                        <TitleButton
                          ref={(button) => (title = button)}
                          title={songOf(sheet())}
                          open={listing()}
                          onPress={() => (listing() ? props.sheets.open(sheet().id) : openList())}
                        />
                      </h2>
                      <Credit sheet={sheet()} />
                    </>
                  )}
                </Show>
              </hgroup>
              <div class="sheet-nav">
                <Tip label="Close Sheets">
                  {(trigger) => (
                    <Button {...trigger} class="sheet-btn sheet-icon" onClick={closePanel}>
                      <span class="icon" aria-hidden="true" innerHTML={close} />
                    </Button>
                  )}
                </Tip>
              </div>
            </FloatingPanelBar>

            <Show when={listing()}>
              <SheetList sheets={props.sheets} onChoose={choose} searchRef={(input) => (search = input)} />
            </Show>
            {/* Hidden rather than gone while the list is open, so the notes keep their place. */}
            <Show when={!props.sheets.popout() && current()}>
              {(sheet) => <SheetReader sonata={props.sonata} sheets={props.sheets} sheet={sheet()} hidden={listing()} />}
            </Show>

            <For each={EDGES}>{(edge) => <FloatingPanelHandle handle={edge} aria-hidden="true" />}</For>
            <FloatingPanelHandle
              handle="se"
              render={(attrs) => <button {...(attrs as object)} type="button" aria-label="Resize Sheets" />}
            />
          </FloatingPanel>
        )}
      </Show>
    </div>
  )
}

/** Opens the list of Sheets and closes it again. */
function TitleButton(props: { title: string; open: boolean; onPress: () => void; ref: (button: HTMLButtonElement) => void }) {
  const lastSpace = () => props.title.lastIndexOf(" ") + 1
  let from = { x: 0, y: 0 }
  return (
    <FloatingPanelButton
      ref={props.ref}
      class="sheet-switch"
      aria-expanded={props.open ? "true" : "false"}
      onPointerDown={(event: PointerEvent) => (from = { x: event.clientX, y: event.clientY })}
      onClick={(event: MouseEvent) => {
        // A drag ends in a click too. The keyboard's clicks have no detail.
        if (event.detail && Math.hypot(event.clientX - from.x, event.clientY - from.y) > DRAG) return
        props.onPress()
      }}
    >
      {props.title.slice(0, lastSpace())}
      {/* Kept with the last word, so the arrow never starts a line. */}
      <span class="sheet-switch-end">
        {props.title.slice(lastSpace())}
        <i class="sheet-arrow" />
      </span>
      <span class="visually-hidden">, all Sheets</span>
    </FloatingPanelButton>
  )
}

export const Credit = (props: { sheet: StoredSheet }) => (
  <Show when={creditOf(props.sheet)}>{(credit) => <p class="sheet-credit">{credit()}</p>}</Show>
)
