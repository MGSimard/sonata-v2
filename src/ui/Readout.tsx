import { Show } from "solid-js"
import type { Readout as Values } from "../sonata"

const ms = (value: number) => `${value.toFixed(value < 10 ? 2 : 0)} ms`

export function Readout(props: { readout: Values }) {
  const audio = () => props.readout.audio
  return (
    <dl class="readout">
      <Show when={props.readout.graphics}>
        {(graphics) => (
          <>
            <dt>Frames</dt>
            <dd>{graphics().fps.toFixed(0)} per second at {graphics().width}×{graphics().height}</dd>
            <dt>Frame cost</dt>
            <dd>
              CPU {ms(graphics().cpu)}, GPU {graphics().gpu === null ? "not reported" : ms(graphics().gpu!)}
            </dd>
          </>
        )}
      </Show>
      <dt>Note delay</dt>
      <dd>
        <Show when={audio().delay} fallback="play a note">
          {(delay) => (
            <>
              {audio().delayComplete ? "" : "over "}
              {delay().last.toFixed(1)} ms, slowest 5% {delay().p95.toFixed(1)} ms
            </>
          )}
        </Show>
      </dd>
      <dt>Sound</dt>
      <dd>
        {audio().voices} {audio().voices === 1 ? "voice" : "voices"}, {(audio().memoryBytes / 1e6).toFixed(0)} MB
        {audio().peakDb > 0 ? ", limiting" : ""}
      </dd>
    </dl>
  )
}
