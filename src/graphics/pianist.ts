import { DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, type Texture } from "three"
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { playing } from "./playing"

/** The Pianist from tools/blender/pianist.py, seated at the piano. He plays the notes in `presses`. */
export async function seatedPianist(presses: Float32Array) {
  const { scene: figure } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync("/pianist/pianist.glb")
  figure.traverse(part => {
    if (part instanceof Mesh && part.material instanceof MeshStandardMaterial && part.material.map) glaze(part.material)
  })
  return { figure, animate: playing(figure, presses) }
}

/** Draws the carving in the porcelain and the gold that mends it. Both are in one picture: the normal's x and y in red and
 * green, the distance to the gold in blue, and in alpha where the gold is rubbed off, down to the black lacquer under it. */
function glaze(porcelain: MeshStandardMaterial) {
  const map = porcelain.map = porcelain.normalMap = joined(porcelain.normalMap as Texture<ImageBitmap>, porcelain.map as Texture<ImageBitmap>)
  map.anisotropy = 4
  porcelain.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <map_fragment>", `
        vec4 baked = texture2D(map, vMapUv);
        float fine = max(fwidth(baked.b) * .7, .004), gold = smoothstep(fine, -fine, baked.b - .5), worn = baked.a;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.88, .5, .13), vec3(.012, .01, .01), worn), gold);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, mix(.36, .25, worn), gold);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, .7 - .7 * worn, gold);")
      .replace("#include <normal_fragment_maps>", `
        vec2 carved = (baked.rg * 2. - 1.) * normalScale;
        normal = normalize(tbn * vec3(carved, sqrt(max(0., 1. - dot(carved, carved)))));`)
  }
}

/** One texture from the file's two pictures. The first is the normal's x above its y, in grey, because WebP blurs colour. */
function joined(normals: Texture<ImageBitmap>, mends: Texture<ImageBitmap>) {
  const carving = pixels(normals), gold = pixels(mends), { width, height } = mends.image, below = width * height * 4
  const data = new Uint8Array(below)
  for (let i = 0; i < below; i += 4) {
    data[i] = carving[i]!
    data[i + 1] = carving[below + i]!
    data[i + 2] = gold[i]!
    data[i + 3] = gold[i + 1]!
  }
  const map = new DataTexture(data, width, height)
  // The packed file counts positions on the picture in steps of its own.
  map.offset.copy(mends.offset)
  map.repeat.copy(mends.repeat)
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  for (const { image } of [normals, mends]) image.close()
  return map
}

function pixels({ image }: Texture<ImageBitmap>) {
  const context = new OffscreenCanvas(image.width, image.height).getContext("2d", { willReadFrequently: true })!
  context.drawImage(image, 0, 0)
  return context.getImageData(0, 0, image.width, image.height).data
}
