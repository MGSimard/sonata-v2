import { Button } from "@ui-sdk/solid/button"
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@ui-sdk/solid/dialog"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/solid/field"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/solid/segmented-control"
import { Select, SelectContent, SelectItem, SelectItemIndicator, SelectTrigger, SelectValue } from "@ui-sdk/solid/select"
import { Switch, SwitchThumb } from "@ui-sdk/solid/switch"
import { For, createEffect, createSignal } from "solid-js"
import { SOUNDFONTS, SOUNDFONT_IDS, type SoundfontId } from "../audio/soundfonts"
import { DEFAULT_BINDINGS, canBind, rebind, type Control } from "../engine/engine"
import type { Quality } from "../graphics/protocol"
import { LAYOUTS, nameOfKey } from "../input/layouts"
import type { Settings } from "../settings"
import type { Sonata } from "../sonata"
import { Credits } from "./Credits"
import { SoundfontStatus } from "./SoundfontStatus"

const CONTROLS: { control: Control; label: string }[] = [
  { control: "sustain", label: "Sustain" },
  { control: "stray", label: "Stray notes, besides Ctrl" },
  { control: "transposeUp", label: "Transpose up" },
  { control: "transposeDown", label: "Transpose down" },
  { control: "volumeUp", label: "Volume up" },
  { control: "volumeDown", label: "Volume down" },
  { control: "sheetBack", label: "Sheet back" },
  { control: "sheetForward", label: "Sheet forward" },
]

export function SettingsDialog(props: { sonata: Sonata; open: boolean; onOpenChange: (open: boolean) => void }) {
  const settings = () => props.sonata.settings()
  const soundfont = () => props.sonata.switchingTo() ?? settings().soundfont
  const layouts = () => [
    { value: "auto", label: props.sonata.detectsLayout() ? "Detected from your keyboard" : "Automatic (QWERTY)" },
    ...LAYOUTS.map((layout) => ({ value: layout, label: layout })),
  ]

  return (
    <Dialog open={props.open} onOpenChange={(open) => props.onOpenChange(open)}>
      <DialogBackdrop />
      <DialogContent class="settings">
        <DialogTitle>Settings</DialogTitle>
        <DialogDescription>Saved in this browser.</DialogDescription>

        <div class="settings-scroll">
          <Field>
            <FieldLabel>Soundfont</FieldLabel>
            <SegmentedControl
              value={soundfont()}
              onValueChange={(id) => id && void props.sonata.chooseSoundfont(id as SoundfontId)}
            >
              <SegmentedControlIndicator />
              <For each={SOUNDFONT_IDS}>
                {(id) => <SegmentedControlItem value={id}>{SOUNDFONTS[id].name}</SegmentedControlItem>}
              </For>
            </SegmentedControl>
            <FieldDescription>{SOUNDFONTS[soundfont()].description}</FieldDescription>
            <SoundfontStatus sonata={props.sonata} />
          </Field>

          <Field>
            <FieldLabel>Keyboard layout</FieldLabel>
            <Select
              items={layouts()}
              value={settings().layout}
              onValueChange={(layout) => layout && props.sonata.change({ layout: layout as Settings["layout"] })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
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
            <FieldDescription>Changes the letters shown. The piano always runs left to right.</FieldDescription>
          </Field>

          <Field>
            <FieldLabel>Sustain key</FieldLabel>
            <SegmentedControl
              value={settings().sustainMode}
              onValueChange={(mode) => mode && props.sonata.change({ sustainMode: mode as Settings["sustainMode"] })}
            >
              <SegmentedControlIndicator />
              <SegmentedControlItem value="hold">Hold</SegmentedControlItem>
              <SegmentedControlItem value="toggle">Press on, press off</SegmentedControlItem>
            </SegmentedControl>
          </Field>

          <Field>
            <FieldLabel>Graphics</FieldLabel>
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

          <label class="switch-row">
            Background sound
            <Switch checked={settings().ambience} onCheckedChange={(ambience) => props.sonata.change({ ambience })}>
              <SwitchThumb />
            </Switch>
          </label>
          <label class="switch-row">
            Show the overlay piano
            <Switch checked={settings().overlay} onCheckedChange={(overlay) => props.sonata.change({ overlay })}>
              <SwitchThumb />
            </Switch>
          </label>
          <label class="switch-row">
            Show performance
            <Switch checked={settings().readout} onCheckedChange={(readout) => props.sonata.change({ readout })}>
              <SwitchThumb />
            </Switch>
          </label>

          <Bindings sonata={props.sonata} open={props.open} />
          <Credits />
        </div>

        <DialogClose data-variant="solid">Done</DialogClose>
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
    <section class="bindings">
      <h3>Control keys</h3>
      <For each={CONTROLS}>
        {({ control, label }) => (
          <div class="binding">
            <span>{label}</span>
            <Button
              aria-label={`${label}: ${waiting() === control ? "press a key" : nameFor(control)}`}
              onClick={() => {
                setRefused(false)
                setWaiting(control)
              }}
            >
              {waiting() === control ? "Press a key…" : nameFor(control)}
            </Button>
          </div>
        )}
      </For>
      <p role="status">{refused() && waiting() ? "That key is already used to play or by your browser. Try another." : ""}</p>
      <Button onClick={() => props.sonata.change({ bindings: DEFAULT_BINDINGS })}>Reset control keys</Button>
    </section>
  )
}
