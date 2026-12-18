import { Button } from "@ui-sdk/solid/button"
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@ui-sdk/solid/dialog"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/solid/field"
import {
  NumberInput, NumberInputControl, NumberInputDecrement, NumberInputGroup, NumberInputIncrement,
} from "@ui-sdk/solid/number-input"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/solid/segmented-control"
import { Select, SelectContent, SelectItem, SelectItemIndicator, SelectTrigger, SelectValue } from "@ui-sdk/solid/select"
import { Switch, SwitchThumb } from "@ui-sdk/solid/switch"
import { For, createEffect, createSignal } from "solid-js"
import { DEFAULT_BINDINGS, canBind, rebind, type Control } from "../engine/engine"
import type { Quality, SceneId } from "../graphics/protocol"
import { LAYOUTS, nameOfKey } from "../input/layouts"
import { MAX_SHEET_TEXT, MIN_SHEET_TEXT, type Settings } from "../settings"
import type { Sonata } from "../sonata"
import close from "../../docs/icons/close.svg?raw"
import { Credits } from "./Credits"
import { Tip } from "./Tip"

const CONTROLS: { control: Control; label: string }[] = [
  { control: "sustain", label: "Sustain" },
  { control: "stray", label: "Stray notes" },
  { control: "transposeUp", label: "Transpose up" },
  { control: "transposeDown", label: "Transpose down" },
  { control: "volumeUp", label: "Volume up" },
  { control: "volumeDown", label: "Volume down" },
  { control: "sheetBack", label: "Sheet back" },
  { control: "sheetForward", label: "Sheet forward" },
]

export function SettingsDialog(props: { sonata: Sonata; open: boolean; onOpenChange: (open: boolean) => void }) {
  const settings = () => props.sonata.settings()
  const layouts = () => [
    { value: "auto", label: props.sonata.detectsLayout() ? "Detected from your keyboard" : "Automatic (QWERTY)" },
    ...LAYOUTS.map((layout) => ({ value: layout, label: layout })),
  ]

  return (
    <Dialog open={props.open} onOpenChange={(open) => props.onOpenChange(open)}>
      <DialogBackdrop class="settings-backdrop" />
      <DialogContent class="settings glass glass-ui">
        <header class="settings-head">
          <div>
            <DialogTitle>Settings</DialogTitle>
            <DialogDescription>Saved in this browser.</DialogDescription>
          </div>
          <Tip label="Close">
            {(trigger) => (
              <DialogClose {...trigger} class="sheet-btn sheet-icon">
                <span class="icon" aria-hidden="true" innerHTML={close} />
              </DialogClose>
            )}
          </Tip>
        </header>

        <div class="settings-scroll">
          <section class="settings-group" aria-labelledby="settings-keyboard">
            <h3 id="settings-keyboard">Keyboard</h3>
            <Field class="setting">
              <div class="setting-text">
                <FieldLabel>Layout</FieldLabel>
                <FieldDescription>Changes the letters shown. The piano always runs left to right.</FieldDescription>
              </div>
              <Select
                items={layouts()}
                value={settings().layout}
                onValueChange={(layout) => layout && props.sonata.change({ layout: layout as Settings["layout"] })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent class="glass-ui">
                  <For each={layouts()}>
                    {(layout) => (
                      <SelectItem value={layout.value}>
                        {layout.label}
                        <SelectItemIndicator />
                      </SelectItem>
                    )}
                  </For>
                </SelectContent>
              </Select>
            </Field>

            <Field class="setting">
              <div class="setting-text">
                <FieldLabel>Sustain key</FieldLabel>
              </div>
              <SegmentedControl
                value={settings().sustainMode}
                onValueChange={(mode) => mode && props.sonata.change({ sustainMode: mode as Settings["sustainMode"] })}
              >
                <SegmentedControlIndicator />
                <SegmentedControlItem value="hold">Hold</SegmentedControlItem>
                <SegmentedControlItem value="toggle">Toggle</SegmentedControlItem>
              </SegmentedControl>
            </Field>
          </section>

          <section class="settings-group" aria-labelledby="settings-sheets">
            <h3 id="settings-sheets">Sheets</h3>
            <Field class="setting">
              <div class="setting-text">
                <FieldLabel>
                  Text size<span class="visually-hidden"> in pixels</span>
                </FieldLabel>
              </div>
              <NumberInput
                min={MIN_SHEET_TEXT}
                max={MAX_SHEET_TEXT}
                value={settings().sheetText}
                onValueChange={(size) => size !== null && props.sonata.change({ sheetText: size })}
              >
                <NumberInputGroup>
                  <NumberInputDecrement />
                  <span class="number-field">
                    <NumberInputControl class="num" />
                    <span class="unit" aria-hidden="true">px</span>
                  </span>
                  <NumberInputIncrement />
                </NumberInputGroup>
              </NumberInput>
            </Field>

            <Field class="setting">
              <div class="setting-text">
                <FieldLabel>Layout</FieldLabel>
                <FieldDescription>
                  Auto adds columns while the panel is wide enough, then carries on to the right. One column scrolls down.
                </FieldDescription>
              </div>
              <SegmentedControl
                value={settings().sheetLayout}
                onValueChange={(layout) => layout && props.sonata.change({ sheetLayout: layout as Settings["sheetLayout"] })}
              >
                <SegmentedControlIndicator />
                <SegmentedControlItem value="auto">Auto columns</SegmentedControlItem>
                <SegmentedControlItem value="single">One column</SegmentedControlItem>
              </SegmentedControl>
            </Field>
          </section>

          <section class="settings-group" aria-labelledby="settings-view">
            <h3 id="settings-view">View and sound</h3>
            <Field class="setting">
              <div class="setting-text">
                <FieldLabel>Scene</FieldLabel>
              </div>
              <SegmentedControl
                value={settings().scene}
                onValueChange={(scene) => scene && props.sonata.change({ scene: scene as SceneId })}
              >
                <SegmentedControlIndicator />
                <SegmentedControlItem value="horizon">Infinite Horizon</SegmentedControlItem>
                <SegmentedControlItem value="winter">Winter Clearing</SegmentedControlItem>
              </SegmentedControl>
            </Field>
            <Field class="setting">
              <div class="setting-text">
                <FieldLabel>Graphics</FieldLabel>
              </div>
              <SegmentedControl
                value={settings().quality}
                onValueChange={(quality) => quality && props.sonata.change({ quality: quality as Quality })}
              >
                <SegmentedControlIndicator />
                <SegmentedControlItem value="low">Low</SegmentedControlItem>
                <SegmentedControlItem value="medium">Medium</SegmentedControlItem>
                <SegmentedControlItem value="high">High</SegmentedControlItem>
              </SegmentedControl>
            </Field>
            <label class="setting switch-row">
              Ambience audio
              <Switch checked={settings().ambience} onCheckedChange={(ambience) => props.sonata.change({ ambience })}>
                <SwitchThumb />
              </Switch>
            </label>
            <label class="setting switch-row">
              Show the overlay piano
              <Switch checked={settings().overlay} onCheckedChange={(overlay) => props.sonata.change({ overlay })}>
                <SwitchThumb />
              </Switch>
            </label>
            <label class="setting switch-row">
              Show performance
              <Switch checked={settings().readout} onCheckedChange={(readout) => props.sonata.change({ readout })}>
                <SwitchThumb />
              </Switch>
            </label>
          </section>

          <section class="settings-group" aria-labelledby="settings-keys">
            <h3 id="settings-keys">Control keys</h3>
            <Bindings sonata={props.sonata} open={props.open} />
          </section>

          <Credits />
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Bindings(props: { sonata: Sonata; open: boolean }) {
  const [waiting, setWaiting] = createSignal<Control | null>(null)
  const [refused, setRefused] = createSignal(false)
  const bindings = () => props.sonata.settings().bindings
  const nameFor = (control: Control) => nameOfKey(bindings()[control], props.sonata.keyNames())

  createEffect(
    () => (props.open ? waiting() : null),
    (control) => {
      if (!control) return
      const capture = (event: KeyboardEvent) => {
        event.preventDefault()
        event.stopImmediatePropagation()
        if (event.code === "Escape") return setWaiting(null)
        if (!canBind(event.code)) return setRefused(true)
        props.sonata.change({ bindings: rebind(props.sonata.settings().bindings, control, event.code) })
        setWaiting(null)
      }
      const cancel = () => setWaiting(null)
      addEventListener("keydown", capture, { capture: true })
      addEventListener("pointerdown", cancel, { capture: true })
      return () => {
        removeEventListener("keydown", capture, { capture: true })
        removeEventListener("pointerdown", cancel, { capture: true })
      }
    },
  )

  return (
    <div class="bindings">
      <For each={CONTROLS}>
        {({ control, label }) => (
          <div class="setting binding">
            <span>{label}</span>
            <Button
              class="keycap"
              data-waiting={waiting() === control ? "" : undefined}
              aria-label={`${label}: ${waiting() === control ? "press a key" : control === "stray" ? `Ctrl and ${nameFor(control)}` : nameFor(control)}`}
              onClick={() => {
                setRefused(false)
                setWaiting(control)
              }}
            >
              {waiting() === control ? (
                "Press a key…"
              ) : control === "stray" ? (
                <>
                  <kbd>Ctrl</kbd> & <kbd>{nameFor(control)}</kbd>
                </>
              ) : (
                nameFor(control)
              )}
            </Button>
          </div>
        )}
      </For>
      <div class="bindings-foot">
        <p role="status">{refused() && waiting() ? "That key is already used to play or by your browser. Try another." : ""}</p>
        <Button class="sheet-btn" onClick={() => props.sonata.change({ bindings: DEFAULT_BINDINGS })}>Reset keys</Button>
      </div>
    </div>
  )
}
