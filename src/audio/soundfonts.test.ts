import { existsSync, statSync } from "node:fs"
import { expect, it } from "vitest"
import { SOUNDFONTS, SOUNDFONT_IDS, type Variant } from "./soundfonts"

for (const id of SOUNDFONT_IDS) {
  const { path, variants, keys } = SOUNDFONTS[id].manifest

  it(`${id} can play all 88 keys`, () => {
    expect(Object.keys(keys).map(Number)).toEqual(Array.from({ length: 88 }, (_, i) => 21 + i))
    for (const [note, [from, cents, db]] of Object.entries(keys)) {
      for (const { bytes } of Object.values(variants)) expect(bytes).toHaveProperty(String(from))
      expect(Math.abs(Number(note) - from!)).toBeLessThanOrEqual(4)
      expect(Math.abs(cents!)).toBeLessThan(30)
      expect(Number.isFinite(db)).toBe(true)
    }
  })

  it(`${id}'s recordings are the ones its manifest describes`, () => {
    for (const variant of ["full", "small"] satisfies Variant[]) {
      for (const [note, size] of Object.entries(variants[variant].bytes)) {
        const file = `public/${path}/${variant}/${note}.flac`
        expect(existsSync(file), file).toBe(true)
        expect(statSync(file).size, file).toBe(size)
      }
    }
  })
}
