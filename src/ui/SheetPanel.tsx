import { Button } from "@ui-sdk/solid/button"
import { For, Match, Show, Switch, createSignal, onSettled } from "solid-js"
import { dockedBox, firstBox, fitBox, type Area } from "../sheets/panel-box"
import { creditOf } from "../sheets/sheet"
import type { Sheets } from "../sheets/sheets"
import type { Sonata } from "../sonata"
import { FloatingPanel, FloatingPanelBar, FloatingPanelGrip, FloatingPanelHandle } from "./floating-panel"
import { SheetEditor } from "./SheetEditor"
import { SheetList } from "./SheetList"
import { SheetReader } from "./SheetReader"

const EDGES = ["n", "e", "s", "w", "ne", "nw", "sw"] as const

/** Fills the space between the controls and the Overlay piano, and keeps the panel inside it. */
export function SheetPanel(props: { sonata: Sonata; sheets: Sheets }) {
  let space!: HTMLDivElement
  const [area, setArea] = createSignal<Area | null>(null)
  const settings = () => props.sonata.settings()
  const view = () => props.sheets.view()

  onSettled(() => {
    const measure = () => setArea({ width: space.clientWidth, height: space.clientHeight })
    const resized = new ResizeObserver(measure)
    resized.observe(space)
    measure()
    return () => resized.disconnect()
  })

  const box = (area: Area) => {
    const { sheetBox, sheetHeight } = settings()
    return props.sonata.phone ? dockedBox(sheetHeight, area) : fitBox(sheetBox ?? firstBox(area), area)
  }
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
            box={box(area())}
            area={area()}
            docked={props.sonata.phone}
            onBoxChange={(next) =>
              props.sonata.change(props.sonata.phone ? { sheetHeight: next.height } : { sheetBox: next })
            }
          >
            <FloatingPanelBar class="sheet-bar">
              <FloatingPanelGrip
                class="sheet-grip"
                aria-label={props.sonata.phone ? "Resize the Sheet panel" : "Move the Sheet panel"}
              >
                <svg viewBox="0 0 10 16" aria-hidden="true">
                  <path d="M2 3h0M8 3h0M2 8h0M8 8h0M2 13h0M8 13h0" />
                </svg>
              </FloatingPanelGrip>
              <Show when={view() !== "list"}>
                <Button
                  aria-label="Back to all Sheets"
                  onClick={() => (view() === "edit" ? props.sheets.leave() : props.sheets.list())}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
                </Button>
              </Show>
              <h2>
                <span>{title()}</span>
                <Show when={credit()}><small>{credit()}</small></Show>
              </h2>
              <Button aria-label="Close Sheets" onClick={() => props.sheets.openPanel(false)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </Button>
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
              render={(attrs) => <button {...(attrs as object)} type="button" aria-label="Resize the Sheet panel" />}
            />
          </FloatingPanel>
        )}
      </Show>
    </div>
  )
}
