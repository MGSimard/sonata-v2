import { Portal } from "@solidjs/web"
import { createEffect } from "solid-js"
import type { StoredSheet } from "../sheets/sheet"
import { songOf } from "../sheets/sheet"
import type { Sheets } from "../sheets/sheets"
import type { Sonata } from "../sonata"
import { Credit } from "./SheetPanel"
import { SheetReader } from "./SheetReader"

/** The Sheet being read, in a window the player can put anywhere. */
export function SheetPopout(props: { sonata: Sonata; sheets: Sheets; sheet: StoredSheet; window: Window }) {
  createEffect(
    () => [props.window, props.sheet.title] as const,
    ([popout, title]) => {
      popout.document.title = title
    },
  )

  return (
    <Portal mount={props.window.document.body}>
      <main class="sheet-popout">
        <hgroup class="sheet-heading">
          <h1 class="sheet-title">{songOf(props.sheet)}</h1>
          <Credit sheet={props.sheet} />
        </hgroup>
        <SheetReader sonata={props.sonata} sheets={props.sheets} sheet={props.sheet} />
      </main>
    </Portal>
  )
}
