import { Button } from "@ui-sdk/solid/button"
import { FileInput, FileInputTrigger } from "@ui-sdk/solid/file-input"
import { Input } from "@ui-sdk/solid/input"
import { For, Show, createSignal } from "solid-js"
import type { StoredSheet } from "../sheets/library"
import { searchSheets } from "../sheets/sheet"
import type { Sheets } from "../sheets/sheets"

export function SheetList(props: { sheets: Sheets }) {
  const [query, setQuery] = createSignal("")
  const presets = () => searchSheets(props.sheets.presets, query())
  const personal = () => searchSheets(props.sheets.personal(), query())
  const isEmpty = () => props.sheets.presets.length + props.sheets.personal().length === 0

  return (
    <div class="sheet-list">
      <div class="sheet-tools">
        <Button data-variant="solid" onClick={() => void props.sheets.create()}>New Sheet</Button>
        <FileInput
          multiple
          accept=".json,.txt"
          value={[]}
          announcement={() => null}
          onValueChange={(files, details) => {
            details.cancel()
            if (files.length) void props.sheets.import(files)
          }}
        >
          <FileInputTrigger>Import</FileInputTrigger>
        </FileInput>
        <Show when={!isEmpty()}>
          <Input
            type="search"
            aria-label="Search Sheets by title or author"
            placeholder="Search title or author"
            value={query()}
            onValueChange={setQuery}
          />
        </Show>
      </div>

      <Show when={props.sheets.draft()}>
        {(draft) => (
          <div class="sheet-draft">
            <span>Unsaved: {draft().title.trim() || "untitled Sheet"}</span>
            <Button onClick={() => props.sheets.resume()}>Continue</Button>
            <Button onClick={() => void props.sheets.discard()}>Discard</Button>
          </div>
        )}
      </Show>

      <div class="sheet-rows">
        <Group name="Presets" items={presets()} onOpen={(id) => props.sheets.open(id)} />
        <Group name="Your Sheets" items={personal()} onOpen={(id) => props.sheets.open(id)} />
        <Show when={isEmpty()}>
          <p class="sheet-empty">
            No Sheets yet. Paste one with New Sheet, or import a Sonata file or plain text. Yours are kept in this
            browser only, so export the ones you care about.
          </p>
        </Show>
        <Show when={!isEmpty() && presets().length + personal().length === 0}>
          <p class="sheet-empty">No Sheet matches “{query().trim()}”.</p>
        </Show>
      </div>
    </div>
  )
}

function Group(props: { name: string; items: StoredSheet[]; onOpen: (id: string) => void }) {
  return (
    <Show when={props.items.length}>
      <section>
        <h3>{props.name}</h3>
        <ul>
          <For each={props.items} keyed={(sheet) => sheet.id}>
            {(sheet) => (
              <li>
                <Button onClick={() => props.onOpen(sheet().id)}>
                  <span>{sheet().title}</span>
                  <small>{[sheet().author, sheet().year].filter(Boolean).join(" · ")}</small>
                </Button>
              </li>
            )}
          </For>
        </ul>
      </section>
    </Show>
  )
}
