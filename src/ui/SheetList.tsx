import { Button } from "@ui-sdk/solid/button"
import { Input } from "@ui-sdk/solid/input"
import { ScrollArea, ScrollAreaContent, ScrollAreaViewport } from "@ui-sdk/solid/scroll-area"
import { For, Show, createSignal, type Ref } from "solid-js"
import { searchSheets } from "../sheets/sheet"
import type { Sheets } from "../sheets/sheets"
import { BlurEdges } from "./BlurEdges"

export function SheetList(props: { sheets: Sheets; onChoose: (id: string) => void; searchRef?: Ref<HTMLInputElement> }) {
  const [query, setQuery] = createSignal("")
  const found = () => searchSheets(props.sheets.presets(), query())

  function openFirst(event: KeyboardEvent) {
    // Enter also confirms a word in Japanese or Chinese, and may still be held from pressing the title.
    if (event.key !== "Enter" || event.isComposing || !query().trim()) return
    const first = found()[0]
    if (!first) return
    // The title takes the focus, and would be pressed by the same key.
    event.preventDefault()
    props.onChoose(first.id)
  }

  return (
    <div class="sheet-list">
      <div class="sheet-tools">
        <Input
          ref={props.searchRef}
          type="search"
          aria-label="Search Sheets by title or author"
          placeholder="Search title or author"
          value={query()}
          enterkeyhint="go"
          onValueChange={setQuery}
          onKeyDown={openFirst}
        />
      </div>

      <ScrollArea class="sheet-scroll">
        <ScrollAreaViewport class="sheet-rows">
          <ScrollAreaContent>
            <ul>
              <For each={found()} keyed={(sheet) => sheet.id}>
                {(sheet) => (
                  <li>
                    <Button onClick={() => props.onChoose(sheet().id)}>
                      <span>
                        {sheet().title}
                        <Show when={sheet().author}><small>{sheet().author}</small></Show>
                      </span>
                      <Show when={sheet().year}><small>{sheet().year}</small></Show>
                    </Button>
                  </li>
                )}
              </For>
            </ul>
            <Show when={!found().length}>
              <p class="sheet-empty">No Sheets found</p>
            </Show>
          </ScrollAreaContent>
        </ScrollAreaViewport>
        <BlurEdges />
      </ScrollArea>
    </div>
  )
}
