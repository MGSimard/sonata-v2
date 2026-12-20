import { Button } from "@ui-sdk/solid/button"
import { Input } from "@ui-sdk/solid/input"
import { ScrollArea, ScrollAreaContent, ScrollAreaViewport } from "@ui-sdk/solid/scroll-area"
import { For, Show, createSignal } from "solid-js"
import { searchSheets } from "../sheets/sheet"
import type { Sheets } from "../sheets/sheets"
import { BlurEdges } from "./BlurEdges"

export function SheetList(props: { sheets: Sheets }) {
  const [query, setQuery] = createSignal("")
  const found = () => searchSheets(props.sheets.presets(), query())

  return (
    <div class="sheet-list">
      <div class="sheet-tools">
        <Input
          type="search"
          aria-label="Search Sheets by title or author"
          placeholder="Search title or author"
          value={query()}
          onValueChange={setQuery}
        />
      </div>

      <ScrollArea class="sheet-scroll">
        <ScrollAreaViewport class="sheet-rows">
          <ScrollAreaContent>
            <ul>
              <For each={found()} keyed={(sheet) => sheet.id}>
                {(sheet) => (
                  <li>
                    <Button onClick={() => props.sheets.open(sheet().id)}>
                      <span>
                        {sheet().title}
                        <Show when={sheet().author}><small>{sheet().author}</small></Show>
                      </span>
                      <Show when={sheet().year}><small class="num">{sheet().year}</small></Show>
                    </Button>
                  </li>
                )}
              </For>
            </ul>
            <Show when={!found().length}>
              <p class="sheet-empty">No Sheet matches “{query().trim()}”.</p>
            </Show>
          </ScrollAreaContent>
        </ScrollAreaViewport>
        <BlurEdges />
      </ScrollArea>
    </div>
  )
}
