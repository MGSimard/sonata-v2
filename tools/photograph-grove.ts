// Runs in the browser for prepare-grove.mjs. Returns the six faces as WebP data URLs.
import {
  CubeCamera, CubeTexture, DataTexture, FloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Scene,
  WebGLCubeRenderTarget, WebGLRenderer,
} from "three"
import { cherryTree } from "../src/graphics/cherry-tree"
import { loadFaces } from "../src/graphics/horizon"
import { PLACE } from "../src/graphics/reflection"
import { buildScene } from "../src/graphics/scene"

const SIZE = 512
/** Photographed this many times larger, then averaged down. */
const FINE = 4

export async function photographGrove() {
  const renderer = new WebGLRenderer({ canvas: new OffscreenCanvas(1, 1) })
  const { data, size } = buildScene("high").noise
  const noise = new DataTexture(data, size, size)
  noise.wrapS = noise.wrapT = RepeatWrapping
  noise.magFilter = LinearFilter
  noise.minFilter = LinearMipmapLinearFilter
  noise.generateMipmaps = true
  noise.needsUpdate = true
  // The sky tints the tree with distance.
  const environment = new CubeTexture()
  await loadFaces(environment, "horizon")
  const scene = new Scene().add(cherryTree({ environment, clock: { value: 0 }, noise }, "high"))

  const wide = SIZE * FINE
  const target = new WebGLCubeRenderTarget(wide, { type: FloatType })
  const camera = new CubeCamera(.1, 60, target)
  camera.position.set(...PLACE)
  renderer.setClearColor(0, 0)
  camera.update(renderer, scene)

  const faces: string[] = []
  for (let face = 0; face < 6; face++) {
    const fine = new Float32Array(wide * wide * 4)
    await renderer.readRenderTargetPixelsAsync(target, 0, 0, wide, wide, fine, face)
    const pixels = new ImageData(SIZE, SIZE)
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const sum = [0, 0, 0, 0]
      for (let v = 0; v < FINE; v++) for (let u = 0; u < FINE; u++) for (let c = 0; c < 4; c++) {
        sum[c]! += fine[((y * FINE + v) * wide + x * FINE + u) * 4 + c]! / FINE ** 2
      }
      // Glow adds light without covering anything. Give it just enough cover to survive in an ordinary image.
      const [r, g, b] = sum.slice(0, 3).map(c => Math.min(c, 1)) as [number, number, number]
      const cover = Math.max(r, g, b, Math.min(sum[3]!, 1))
      if (cover > 0) pixels.data.set([r / cover * 255, g / cover * 255, b / cover * 255, cover * 255], (y * SIZE + x) * 4)
    }
    const canvas = new OffscreenCanvas(SIZE, SIZE)
    canvas.getContext("2d")!.putImageData(pixels, 0, 0)
    const image = await canvas.convertToBlob({ type: "image/webp", quality: .88 })
    faces.push(await new Promise(done => {
      const reader = new FileReader()
      reader.onload = () => done(reader.result as string)
      reader.readAsDataURL(image)
    }))
  }
  return faces
}
