import { Button } from "@ui-sdk/solid/button"
import { Show } from "solid-js"
import { SOUNDFONTS } from "../audio/soundfonts"
import type { Sonata } from "../sonata"

/** How a Soundfont change is going. Shows nothing once it has worked. */
export function SoundfontStatus(props: { sonata: Sonata; class?: string }) {
  return (
    <>
      <Show when={props.sonata.switchingTo()}>
        {(id) => (
          <p class={props.class} data-soundfont="loading">
            Loading {SOUNDFONTS[id()].name}… {Math.round(props.sonata.progress() * 100)}%
          </p>
        )}
      </Show>
      <Show when={props.sonata.switchFailed()}>
        {(id) => (
          <div class={props.class} data-soundfont="failed" role="alert">
            <p>
              {SOUNDFONTS[id()].name} could not be loaded, so you are still playing{" "}
              {SOUNDFONTS[props.sonata.settings().soundfont].name}.
            </p>
            <Button onClick={() => void props.sonata.chooseSoundfont(id())}>Try again</Button>
            <Button onClick={() => props.sonata.dismissSwitchFailure()}>Dismiss</Button>
          </div>
        )}
      </Show>
    </>
  )
}
