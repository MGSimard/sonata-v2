import { resolve } from "node:path"
import { expect, it } from "vitest"
import { translateShaders } from "./shaders"

it("gives every shader of the engine a WebGL2 version", { timeout: 30000 }, async () => {
  const { translated: { parts, texts, shaders } } = await translateShaders(resolve("."))
  expect(Object.keys(shaders).length).toBeGreaterThan(200)
  for (const { text } of Object.values(shaders)) expect(texts[text]!.map(part => parts[part]).join("\n\n")).toMatch(/^#version 300 es/)
})
