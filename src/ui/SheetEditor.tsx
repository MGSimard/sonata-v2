import { Button } from "@ui-sdk/solid/button"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import {
  NumberInput, NumberInputControl, NumberInputDecrement, NumberInputGroup, NumberInputIncrement,
} from "@ui-sdk/solid/number-input"
import { Textarea } from "@ui-sdk/solid/textarea"
import { onSettled } from "solid-js"
import { MAX_TRANSPOSE, MIN_TRANSPOSE } from "../engine/keymap"
import type { Draft } from "../sheets/library"
import type { Sheets } from "../sheets/sheets"

export function SheetEditor(props: { sheets: Sheets; draft: Draft }) {
  let form!: HTMLFormElement

  onSettled(() => {
    // On touch this would bring up the on-screen keyboard before anyone asked for it.
    if (!matchMedia("(pointer: coarse)").matches) form.querySelector("input")?.focus()
  })

  return (
    <form
      class="sheet-editor"
      ref={form}
      novalidate
      onSubmit={(event) => {
        event.preventDefault()
        props.sheets.save()
      }}
    >
      <Field>
        <FieldLabel>Title</FieldLabel>
        <Input required value={props.draft.title} onValueChange={(title) => props.sheets.change({ title })} />
      </Field>
      <div class="sheet-details">
        <Field>
          <FieldLabel>Author (optional)</FieldLabel>
          <Input value={props.draft.author} onValueChange={(author) => props.sheets.change({ author })} />
        </Field>
        <Field class="sheet-year">
          <FieldLabel>Year (optional)</FieldLabel>
          <Input
            inputmode="numeric"
            maxlength={4}
            value={props.draft.year}
            onValueChange={(year) => props.sheets.change({ year })}
          />
        </Field>
        <Field class="sheet-transpose">
          <FieldLabel>Transpose</FieldLabel>
          <NumberInput
            min={MIN_TRANSPOSE}
            max={MAX_TRANSPOSE}
            value={props.draft.transpose}
            onValueChange={(transpose) => props.sheets.change({ transpose: transpose ?? 0 })}
          >
            <NumberInputGroup>
              <NumberInputDecrement />
              <NumberInputControl />
              <NumberInputIncrement />
            </NumberInputGroup>
          </NumberInput>
        </Field>
        <Field>
          <FieldLabel>YouTube link (optional)</FieldLabel>
          <Input
            inputmode="url"
            value={props.draft.youtube}
            onValueChange={(youtube) => props.sheets.change({ youtube })}
          />
        </Field>
      </div>
      <Field class="sheet-write">
        <FieldLabel>Notes</FieldLabel>
        <Textarea
          required
          spellcheck={false}
          autocomplete="off"
          autocapitalize="off"
          placeholder="Paste or write the Sheet here. Spacing and line breaks are kept."
          value={props.draft.notes}
          onValueChange={(notes) => props.sheets.change({ notes })}
        />
      </Field>
      <div class="sheet-tools">
        <Button type="submit" data-variant="solid">Save</Button>
        <Button type="button" onClick={() => void props.sheets.discard()}>Discard</Button>
      </div>
    </form>
  )
}
