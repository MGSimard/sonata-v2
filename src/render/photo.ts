import TURN from "./shaders/turn.wgsl?raw"
import { depthOf, type Film, fresh, side } from "./film"
import { DEPTH, HDR, type Gpu } from "./gpu"
import { drawAll, type Batch } from "./surfaces"
import { onHdr, type Workshop } from "./workshop"

export async function photoPipes({ layout }: Gpu, { code, make }: Workshop) {
  const group = layout("picture")
  return { group, turn: await make(code(TURN), { group, fragment: "turned", targets: onHdr }) }
}

/** Photographs what stands around a point onto the sides of a cube, for polished things to mirror. */
export function photographer({ target, bind, shrinker, drop }: Gpu, film: Film, { group, turn }: Awaited<ReturnType<typeof photoPipes>>, size: number) {
  const textures = [target(size, size, HDR, 4), target(size, size, DEPTH, 4), target(size, size, HDR)], [samples, depth, straight] = textures.map(texture => texture.createView()) as [GPUTextureView, GPUTextureView, GPUTextureView], turning = bind(group, straight)
  return {
    /** `camera` is the first of six that look straight out. */
    take(into: GPUTexture, common: GPUBindGroup, camera: number, seen: (camera: number) => Batch[], clearValue: GPUColor = [0, 0, 0, 0]) {
      for (let i = 0; i < 6; i++) {
        drawAll(seen(camera + i), (shading, cleared) => {
          const on = film.pass(shading ? [{ ...fresh(samples, straight), clearValue }] : [], depthOf(depth, cleared ? "clear" : "load"))
          on.setBindGroup(0, common, [(camera + i) * 256])
          return on
        }).end()
        const on = film.pass([fresh(side(into, i))])
        on.setPipeline(turn)
        on.setBindGroup(0, common, [0])
        on.setBindGroup(1, turning)
        on.draw(3)
        on.end()
      }
      shrinker(into)(film.encoder)
    },
    done() { textures.forEach(drop) },
  }
}
