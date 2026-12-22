import { onSettled } from "solid-js"
import type { Sonata } from "../../sonata"

/** Lights the held keys for as long as the piano they belong to is shown. Straight to the DOM, without waiting for an interface update. */
export function lightKeys(sonata: Pick<Sonata, "onKeys">, keys: ReadonlyMap<number, Pick<Element, "toggleAttribute">>) {
  onSettled(() => sonata.onKeys((note, down) => keys.get(note)!.toggleAttribute("data-pressed", down)))
}
