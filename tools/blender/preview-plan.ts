import { readPlan, type Plan } from "../../src/graphics/groves"

// The graphics worker has no localStorage. Only the explicitly applied
// snapshot crosses from the brush's draft into the development player.
const name = "sonata-winter-preview-v2"
const key = "/tools/blender/winter-preview.json"
export function forestMode(value: string | null) {
  return value === "candidate" || value === "current" ? value : "individual"
}

export async function previewPlan() {
  if (!("caches" in globalThis)) return null
  const response = await caches.match(key,{cacheName:name})
  return response ? { ...readPlan(await response.text()), mode: forestMode(response.headers.get("X-Forest-Mode") ?? "current") } : null
}

export async function publish(plan: Plan | null, mode: ReturnType<typeof forestMode>) {
  if (plan) {
    const cache = await caches.open(name)
    await cache.put(key,new Response(JSON.stringify(plan),{headers:{"X-Forest-Mode":mode}}))
  } else {
    await caches.delete(name)
  }
}
