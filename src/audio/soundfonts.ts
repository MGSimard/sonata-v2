import bright from "./bright.json"
import felt from "./felt.json"
import grand from "./grand.json"
import mellow from "./mellow.json"

/** "small" is mono and shortened, for phones, where memory is tight. */
export type Variant = "full" | "small"

/** Written by tools/prepare-grand.py and tools/prepare-soundfonts.py. */
interface Manifest {
  path: string
  /** `bytes` holds the download size of each recording, by note. */
  variants: Record<Variant, { bytes: Record<string, number>; gainDb: number }>
  /** For each note: the recording it is played from, tuning in cents, volume in dB. */
  keys: Record<string, number[]>
}

export const SOUNDFONTS = {
  grand: { name: "Grand", description: "A Yamaha grand, clear and balanced.", manifest: grand as Manifest },
  bright: { name: "Bright", description: "A Steinway recorded up close, crisp and dry.", manifest: bright as Manifest },
  mellow: {
    name: "Mellow",
    description: "The Yamaha grand played gently, soft and long-ringing.",
    manifest: mellow as Manifest,
    /** Seconds a lifted key takes to fall to about a third, so notes ring on past the key. */
    release: 0.35,
  },
  felt: { name: "Felt", description: "An old upright with felt over its strings, muted and intimate.", manifest: felt as Manifest },
}

export type SoundfontId = keyof typeof SOUNDFONTS
export const SOUNDFONT_IDS = Object.keys(SOUNDFONTS) as SoundfontId[]
