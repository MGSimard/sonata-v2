import { For } from "solid-js"

const LAYERS = [1, 2, 3, 4]

/** Blurs what scrolls past the top and bottom of a ScrollArea, more the closer it is to the edge. Place inside the root. */
export function BlurEdges() {
  return (
    <For each={["start", "end"]}>
      {(edge) => (
        <div class="blur-edge" data-edge={edge} aria-hidden="true">
          <For each={LAYERS}>{(layer) => <span style={{ "--layer": layer }} />}</For>
        </div>
      )}
    </For>
  )
}
