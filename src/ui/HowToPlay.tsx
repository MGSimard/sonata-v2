import { For } from "solid-js"
import { inLayout } from "../input/layouts"
import type { Sonata } from "../sonata"

/** The same notes every time, so only the marks around them change. */
const WAYS = [
  ["a s d", "Steady"],
  ["asd", "Quicker"],
  ["[asd]", "Together"],
  ["{asd}", "Roll"],
  ["a - s", "Pause"],
] as const

export const HowToPlay = (props: { sonata: Sonata }) => (
  <section class="how-to-play" aria-labelledby="how-to-play">
    <h3 id="how-to-play">How to play</h3>
    <ul>
      <For each={WAYS}>
        {([notes, meaning]) => (
          <li><span class="written">{inLayout(notes, props.sonata.keyNames())}</span> {meaning}</li>
        )}
      </For>
    </ul>
  </section>
)
