/** A short name for a shader's code. Numbers don't count, because some are worked out in the browser and may differ in the last digit. */
export function keyOf(code: string) {
  let a = 0xdeadbeef, b = 0x41c6ce57
  const plain = code.replace(/-?\d+(\.\d*)?/g, "#").replace(/\s+/g, " ")
  for (let i = 0; i < plain.length; i++) {
    const c = plain.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36)
}
export const variantOf = (stage: "vertex" | "fragment", entry: string, constants: Record<string, number> = {}) =>
  `${stage === "vertex" ? "v" : "f"}.${entry}${Object.entries(constants).sort(([a], [b]) => a < b ? -1 : 1).map(([name, value]) => `.${name}=${+value}`).join("")}`
/** Texels in a row of a picture that stands in for a storage buffer. */
export const ROW = 1024
/** What marks a sample as open in a picture that is averaged by the graphics card, where WebGPU uses 2: large enough to count the open ones afterwards. */
export const OPEN = 64
