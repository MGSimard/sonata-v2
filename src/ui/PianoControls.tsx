import { Button } from "@ui-sdk/solid/button"
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/solid/slider"
import { Toggle } from "@ui-sdk/solid/toggle"
import { MAX_VOLUME } from "../engine/engine"
import { MAX_TRANSPOSE, MIN_TRANSPOSE } from "../engine/keymap"
import type { Sonata } from "../sonata"

/** Temporary: keeps these controls reachable until the Overlay piano is redesigned. */
export function PianoControls(props: { sonata: Sonata }) {
  const settings = () => props.sonata.settings()
  const transpose = () => settings().transpose

  return (
    <div class="piano-controls">
      <div class="piano-control" role="group" aria-label="Transpose">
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
      <div class="piano-control">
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
    </div>
  )
}
