import { MAX_VOLUME } from "../../engine/engine"
import type { Sonata } from "../../sonata"
import { Dial, type Amount } from "./dial"

const volumeOf = (sonata: Sonata): Amount => ({
  label: "Volume", min: 0, max: MAX_VOLUME * 100, normal: 100, notch: 5,
  value: () => Math.round(sonata.settings().volume * 100),
  text: (value) => `${value}%`,
  change: (value) => sonata.change({ volume: value / 100 }),
})

/** Turning catches lightly on 100%, so it's easy to find again. */
const CATCH = 3
const caught = (value: number) => (Math.abs(value - 100) <= CATCH ? 100 : value)

/** Volume, as a thumbwheel beside the keys. */
export const Wheel = (props: { sonata: Sonata }) => <Dial amount={volumeOf(props.sonata)} settle={caught} />
