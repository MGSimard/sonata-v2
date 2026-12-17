import { Portal } from "@solidjs/web"
import { Show, createEffect } from "solid-js"
import type { StoredSheet } from "../sheets/library"
import { creditOf } from "../sheets/sheet"
import type { Sheets } from "../sheets/sheets"
import type { Sonata } from "../sonata"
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
          <h1 class="sheet-title">{props.sheet.title}</h1>
          <Show when={creditOf(props.sheet)}>{(credit) => <p class="sheet-credit">{credit()}</p>}</Show>
        </hgroup>
        <SheetReader sonata={props.sonata} sheets={props.sheets} sheet={props.sheet} />
      </main>
    </Portal>
  )
}
