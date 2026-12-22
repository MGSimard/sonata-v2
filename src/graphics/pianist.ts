import { Mesh, MeshStandardMaterial, NoColorSpace } from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { playing } from "./playing"

/** The Pianist from tools/blender/pianist.py at the piano. His right hand plays from middle C up and his left below it. `version` is the file to try. */
export async function seatedPianist(version: string, presses: Float32Array) {
  const { scene: figure } = await new GLTFLoader().loadAsync(`/pianist/${version}.glb`)
  figure.traverse(part => {
    if (part instanceof Mesh && part.material instanceof MeshStandardMaterial && part.material.map) gild(part.material)
  })
  return { figure, animate: playing(figure, presses) }
}

/** Draws the gold that mends the porcelain. Where its colour would be, the file keeps the distance to the gold in red, and in
 * green where the gold is rubbed off, down to the black lacquer under it. The normal map already has its shape. */
function gild(porcelain: MeshStandardMaterial) {
  porcelain.map!.colorSpace = NoColorSpace
  porcelain.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <map_fragment>", `
        vec2 mend = texture2D(map, vMapUv).rg;
        float fine = max(fwidth(mend.r) * .7, .004), gold = smoothstep(fine, -fine, mend.r - .5);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.88, .5, .13), vec3(.012, .01, .01), mend.g), gold);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, mix(.36, .25, mend.g), gold);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, .7 - .7 * mend.g, gold);")
  }
}
