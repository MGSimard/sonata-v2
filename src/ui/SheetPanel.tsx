import { Button } from "@ui-sdk/solid/button"
import { For, Match, Show, Switch, createSignal, onSettled } from "solid-js"
import close from "../../docs/icons/close.svg?raw"
import { centredBox, fitBox, type Area } from "../sheets/panel-box"
import { creditOf } from "../sheets/sheet"
import type { Sheets } from "../sheets/sheets"
import type { Sonata } from "../sonata"
import { FloatingPanel, FloatingPanelBar, FloatingPanelGrip, FloatingPanelHandle } from "./floating-panel"
import { SheetEditor } from "./SheetEditor"
import { SheetList } from "./SheetList"
import { SheetReader } from "./SheetReader"

const EDGES = ["n", "e", "s", "w", "ne", "nw", "sw"] as const

/** A glass panel the player can move and resize anywhere on the screen. It first opens in the middle. */
export function SheetPanel(props: { sonata: Sonata; sheets: Sheets }) {
  let space!: HTMLDivElement
  const [area, setArea] = createSignal<Area | null>(null)
  const view = () => props.sheets.view()

  onSettled(() => {
    const measure = () => setArea({ width: space.clientWidth, height: space.clientHeight })
    const resized = new ResizeObserver(measure)
    resized.observe(space)
    measure()
    return () => resized.disconnect()
  })

  const title = () => {
    if (view() === "list") return "Sheets"
    if (view() === "edit") return props.sheets.draft()?.target ? "Edit Sheet" : "New Sheet"
    return props.sheets.current()?.title
  }
  const credit = () => {
    const sheet = view() === "read" ? props.sheets.current() : null
    return sheet && creditOf(sheet)
  }

  return (
    <div class="sheet-space" ref={space}>
      <Show when={area()}>
        {(area) => (
          <FloatingPanel
            class="sheet-panel"
            aria-label="Sheets"
            box={fitBox(props.sonata.settings().sheetBox ?? centredBox(area()), area())}
            area={area()}
            onBoxChange={(next) => props.sonata.change({ sheetBox: next })}
          >
            <FloatingPanelBar class="sheet-head">
              <FloatingPanelGrip class="sheet-grip" aria-label="Move Sheets">Move</FloatingPanelGrip>
              <hgroup class="sheet-heading">
                <h2 class="sheet-title">{title()}</h2>
                <Show when={credit()}>{(credit) => <p class="sheet-credit">{credit()}</p>}</Show>
              </hgroup>
              <div class="sheet-nav">
                <Show when={view() !== "list"}>
                  <Button
                    class="sheet-btn"
                    onClick={() => (view() === "edit" ? props.sheets.leave() : props.sheets.list())}
                  >
                    All Sheets
                  </Button>
                </Show>
                <Button
                  class="sheet-btn sheet-icon"
                  aria-label="Close Sheets"
                  onClick={() => props.sheets.openPanel(false)}
                >
                  <span class="icon" aria-hidden="true" innerHTML={close} />
                </Button>
              </div>
            </FloatingPanelBar>

            <p class="sheet-message" role="status">{props.sheets.message()}</p>

            <Switch>
              <Match when={view() === "list"}>
                <SheetList sheets={props.sheets} />
              </Match>
              <Match when={view() === "edit" && props.sheets.draft()}>
                {(draft) => <SheetEditor sheets={props.sheets} draft={draft()} />}
              </Match>
              <Match when={view() === "read" && props.sheets.current()}>
                {(sheet) => <SheetReader sonata={props.sonata} sheets={props.sheets} sheet={sheet()} />}
              </Match>
            </Switch>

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
