// What the music does to the tree and the water. The conductor writes these; their shaders read them.

export const MAX_LAMPS = 64
export const MAX_RINGS = 12
export const SAPS = 7

export const MUSIC = {
  /** Light that wakes blossom: centre and reach, then colour and how far it has burnt out. */
  uLamp: { value: new Float32Array(MAX_LAMPS * 4) },
  uLampTint: { value: new Float32Array(MAX_LAMPS * 4) },
  uLamps: { value: 0 },
  /** Rings on the water: place, radius and strength, then colour. */
  uRing: { value: new Float32Array(MAX_RINGS * 4) },
  uRingTint: { value: new Float32Array(MAX_RINGS * 3) },
  uRings: { value: 0 },
  /** Light in the furrows of the bark: angle, height, length and strength, then colour. */
  uSap: { value: new Float32Array(SAPS * 4) },
  uSapTint: { value: new Float32Array(SAPS * 3) },
  uSaps: { value: 0 },
  /** How far the crown's own light has spread from the heart of the tree, and how strong it is. */
  uFront: { value: 0 },
  uAwake: { value: 0 },
  /** How far the night has torn through the water from the roots, and the sunset mending it behind. */
  uNight: { value: 0 },
  uDawn: { value: 0 },
}
