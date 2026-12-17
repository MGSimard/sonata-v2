import { nameOfKey } from "../../input/layouts"
import type { Sonata } from "../../sonata"

export const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0")
export const percent = (value: number) => `${Math.round(value * 100)}%`
export const sustainKey = (sonata: Sonata) => nameOfKey(sonata.settings().bindings.sustain, sonata.keyNames())
