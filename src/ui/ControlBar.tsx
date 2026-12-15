import { Button } from "@ui-sdk/solid/button"
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/solid/slider"
import { Toggle } from "@ui-sdk/solid/toggle"
import { Show } from "solid-js"
import { MAX_VOLUME } from "../engine/engine"
import { MAX_TRANSPOSE, MIN_TRANSPOSE } from "../engine/keymap"
import type { Sheets } from "../sheets/sheets"
import type { Sonata } from "../sonata"

export function ControlBar(props: { sonata: Sonata; sheets: Sheets; onSettings: () => void }) {
  const settings = () => props.sonata.settings()
  const transpose = () => settings().transpose

  return (
    <header class="bar">
      <div class="bar-group" role="group" aria-label="Transpose">
        <span>Transpose</span>
        <Button
          aria-label="Transpose down"
          disabled={transpose() <= MIN_TRANSPOSE}
          onClick={() => props.sonata.change({ transpose: transpose() - 1 })}
        >
          −
        </Button>
        <output>{transpose() > 0 ? `+${transpose()}` : transpose()}</output>
        <Button
          aria-label="Transpose up"
          disabled={transpose() >= MAX_TRANSPOSE}
          onClick={() => props.sonata.change({ transpose: transpose() + 1 })}
        >
          +
        </Button>
      </div>
      <div class="bar-group">
        <span aria-hidden="true">Volume</span>
        <Slider
          min={0}
          max={MAX_VOLUME * 100}
          value={Math.round(settings().volume * 100)}
          onValueChange={(value) => props.sonata.change({ volume: Number(value) / 100 })}
        >
          <SliderControl>
            <SliderTrack>
              <SliderIndicator />
              <SliderThumb aria-label="Volume" />
            </SliderTrack>
          </SliderControl>
        </Slider>
        <output class="volume" aria-hidden="true">{Math.round(settings().volume * 100)}%</output>
      </div>
      <Toggle pressed={props.sonata.sustain()} onPressedChange={(on) => props.sonata.setSustain(on)}>
        Sustain
      </Toggle>
      <span class="bar-space" />
      <Toggle pressed={props.sheets.panelOpen()} onPressedChange={(open) => props.sheets.openPanel(open)}>
        Sheets
      </Toggle>
      <Show when={!props.sonata.sceneFailed()}>
        <Toggle pressed={props.sonata.firstPerson()} onPressedChange={(on) => props.sonata.setFirstPerson(on)}>
          First person
        </Toggle>
        <Toggle pressed={settings().overlay} onPressedChange={(overlay) => props.sonata.change({ overlay })}>
          Piano
        </Toggle>
      </Show>
      <Show when={props.sonata.canFullscreen}>
        <Toggle pressed={props.sonata.fullscreen()} onPressedChange={(on) => void props.sonata.setFullscreen(on)}>
          Fullscreen
        </Toggle>
      </Show>
      <Button onClick={() => props.onSettings()}>Settings</Button>
    </header>
  )
}
