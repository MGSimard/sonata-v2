import { readFileSync } from "node:fs"
import solid from "@solidjs/vite-plugin"
import { defineConfig } from "vitest/config"
import { collection } from "./tools/collection.ts"
import { webglShaders } from "./tools/webgl/shaders.ts"

/** The site-wide headers of public/_headers, so `vite preview` behaves like the deployed site. */
const headers = Object.fromEntries(
  readFileSync(new URL("./public/_headers", import.meta.url), "utf8")
    .split(/\n\s*\n/)[0]!
    .split("\n")
    .slice(1)
    .map((line) => line.trim().split(/:\s+(.*)/).slice(0, 2)),
)
// The dev server injects inline scripts, so it goes without the content policy.
const { "Content-Security-Policy": _, ...devHeaders } = headers

export default defineConfig({
  plugins: [solid(), collection(), webglShaders()],
  optimizeDeps: { exclude: ["@ui-sdk/core"] },
  build: { target: ["chrome120", "edge120", "firefox120", "safari17"], assetsInlineLimit: 0 },
  worker: { format: "es", plugins: () => [webglShaders()] },
  server: { headers: devHeaders },
  preview: { headers },
  test: { include: ["{src,tools}/**/*.test.ts"], environment: "node" },
})
