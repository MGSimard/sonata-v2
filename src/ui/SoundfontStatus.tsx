import { Button } from "@ui-sdk/solid/button"
import { Show } from "solid-js"
import { SOUNDFONTS } from "../audio/soundfonts"
import type { Sonata } from "../sonata"
import { Loading } from "./Loading"

/** How a Soundfont change is going while the piano is hidden. Shows nothing once it has worked. */
export function SoundfontStatus(props: { sonata: Sonata }) {
  return (
    <>
      <Show when={props.sonata.switchingTo()}>
        {(id) => <Loading class="low-line" label={`Loading ${SOUNDFONTS[id()].name}`} value={props.sonata.progress()} />}
      </Show>
      <Show when={props.sonata.switchFailed()}>
        {(id) => (
          <div class="low-line" role="alert">
            <p>{SOUNDFONTS[id()].name} didn't load.</p>
            <div>
              <Button class="again" onClick={() => void props.sonata.chooseSoundfont(id())}>Try again</Button>
              <Button class="again" onClick={() => props.sonata.dismissSwitchFailure()}>Dismiss</Button>
            </div>
          </div>
        )}
      </Show>
    </>
  )
}
