import { existsSync, readFileSync, readdirSync } from "node:fs"
import { basename, extname, join, resolve } from "node:path"
import type { Plugin } from "vite"
import type { StoredSheet } from "../src/sheets/sheet.ts"
import { sheetFromMarkdown } from "../src/sheets/markdown.ts"
import { sheetFromJson } from "../src/sheets/sheet.ts"

const ID = "virtual:collection"
const RESOLVED = `\0${ID}`
const READERS: Record<string, typeof sheetFromJson> = { ".md": sheetFromMarkdown, ".json": sheetFromJson }

/** Reads every preset in a folder, except files starting with "_" or ".". */
export function readCollection(folder: string): StoredSheet[] {
  const presets = new Map<string, StoredSheet>()
  for (const file of existsSync(folder) ? readdirSync(folder).sort() : []) {
    const extension = extname(file)
    const read = READERS[extension]
    if (!read || /^[_.]/.test(file)) continue
    const id = `preset:${basename(file, extension)}`
    if (presets.has(id)) throw new Error(`collection/${file}: another file has the same name.`)
    try {
      presets.set(id, { ...read(readFileSync(join(folder, file), "utf8")), id })
    } catch (error) {
      throw new Error(`collection/${file}: ${(error as Error).message}`)
    }
  }
  return [...presets.values()]
}

/** Bundles the presets, so the app itself never reads Markdown. */
export function collection(folder = resolve("collection")): Plugin {
  return {
    name: "sonata-collection",
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load: (id) => (id === RESOLVED ? `export default ${JSON.stringify(readCollection(folder))}` : undefined),
    /** A change to a preset is pushed to the open page, which swaps its Presets in place instead of reloading. */
    configureServer(server) {
      server.watcher.add(folder)
      server.watcher.on("all", (_event, path) => {
        if (!resolve(path).startsWith(folder)) return
        const module = server.moduleGraph.getModuleById(RESOLVED)
        if (module) server.moduleGraph.invalidateModule(module)
        try {
          server.ws.send({ type: "custom", event: "sonata:collection", data: readCollection(folder) })
        } catch (error) {
          const { message } = error as Error
          server.config.logger.error(message, { timestamp: true })
          server.ws.send({ type: "error", err: { message, stack: "", plugin: "sonata-collection" } })
        }
      })
    },
  }
}
