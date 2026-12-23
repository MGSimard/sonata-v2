import * as T from "three"
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { dress, winterLight } from "./spruce-material"
import { AIR, NIGHT } from "../../src/graphics/winter-place"

// The spruces, modelled by tools/blender/spruce.py and packed into public/winter by `pnpm spruce:pack`.

/** Saved plans refer to these by index. They match the Spruce_A to Spruce_H roots of the models. */
export const varieties = ["Classic", "Staggered", "Young", "Sapling", "High crown", "Windswept", "Snowbound", "Old growth"] as const
export type Stand = { x: number, y: number, z: number, height: number, yaw: number, layout: number, breadth?: number }

// The pictures of distant trees: a row per variety, and a column per angle.
export const VIEWS = 8, WIDTH = 320, HEIGHT = 480
/** The height a picture covers, for a tree one unit tall. */
export const span = 1.05
export const scaleX = span * WIDTH / HEIGHT

// Interleaved gradient noise. Both meshes use the same fixed threshold at a
// pixel, so exactly one level owns it, even where needles overlap.
const threshold = "fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))"
const fadeStart = 3.5, fadeEnd = 4

// Like Horizon's sakura, clear a corridor to the piano, rounded at the eye.
// The ice camera sees the same cutout from below. Keep surviving pixels opaque.
const sightline = `
  float spruceVisibility(vec3 world) {
    vec3 eye = vec3(cameraPosition.x, abs(cameraPosition.y), cameraPosition.z);
    vec3 piano = vec3(0., .9, -.6), path = eye - piano;
    float t = clamp(dot(world - piano, path) / max(dot(path, path), .0001), 0., 1.);
    return smoothstep(.9, 1.9, length(world - piano - t * path));
  }
`

/** Loads every variety, each one unit tall with its foot at the origin. */
export async function family(url: string, bounds = true) {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)
  return varieties.map((_, i) => {
    const name = "Spruce_" + String.fromCharCode(65 + i)
    const tree = gltf.scene.getObjectByName(name)
    if (!tree) throw new Error(`${url} has no ${name}`)
    // GLTFLoader bounds the empty corners of a box too. Measure each shared
    // mesh once so grazing views can skip entire bands outside the frame.
    if (bounds) tree.traverse(obj => {
      if (obj instanceof T.Mesh) obj.geometry.computeBoundingSphere()
    })
    return tree
  })
}

/** Both levels of detail wear the same needles, so only one copy goes to the graphics card. */
function shareTextures(from: T.Object3D[], to: T.Object3D[]) {
  const maps = ["map", "normalMap", "aoMap"] as const
  const needles = (trees: T.Object3D[]) => {
    const found = new Set<T.MeshStandardMaterial>()
    for (const tree of trees) tree.traverse(obj => {
      if (obj instanceof T.Mesh && obj.material.map) found.add(obj.material)
    })
    return found
  }
  const [original] = needles(from)
  for (const material of needles(to)) for (const map of maps) material[map]!.source = original![map]!.source
}

export function prepare(tree: T.Object3D, sky: T.Texture, mode: "colour" | "normal" | "scene", level?: "near" | "middle") {
  tree.traverse(obj => {
    if (!(obj instanceof T.Mesh)) return
    dress(obj.material, sky, { value: true }, mode)
    if (mode === "scene") {
      // Let solid bark and snow fill depth before shading the cutout needles.
      const needles = !!obj.material.map
      obj.material.alphaToCoverage = needles
      if (needles) obj.renderOrder = 1
      if (level) {
        const material: T.MeshStandardMaterial = obj.material
        const dressShader = material.onBeforeCompile
        material.customProgramCacheKey = () => material.name + mode + level
        material.onBeforeCompile = (shader, renderer) => {
          dressShader.call(material, shader, renderer)
          // Both packed models have their origin at the foot and unit height.
          shader.vertexShader = "varying float fade;\n" + shader.vertexShader.replace("#include <project_vertex>", `
            #include <project_vertex>
            float heights = distance(cameraPosition, modelMatrix[3].xyz) / length(modelMatrix[1].xyz);
            fade = smoothstep(${fadeStart}, ${fadeEnd.toFixed(1)}, heights);`)
          shader.fragmentShader = sightline + "varying float fade;\n" + shader.fragmentShader.replace("#include <clipping_planes_fragment>", `
            #include <clipping_planes_fragment>
            float mask = ${threshold};
            if (mask ${level === "near" ? "<" : ">="} fade || mask >= spruceVisibility(point)) discard;`)
        }
      }
    }
  })
}

/** Pictures of the whole family. The colour's alpha is its coverage, and both hold values already multiplied by it. */
async function picture(name: string) {
  const response = await fetch(`/winter/${name}.webp`)
  if (!response.ok) throw new Error(`Could not load ${name}: ${response.status}`)
  const image = await createImageBitmap(await response.blob(), {
    imageOrientation: "flipY", premultiplyAlpha: "premultiply", colorSpaceConversion: "none",
  })
  const texture = new T.Texture(image)
  texture.flipY = false
  texture.colorSpace = T.NoColorSpace
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.needsUpdate = true
  return texture
}

export async function impostors(sky: T.Texture, capacity: number) {
  const [colour, normals] = await Promise.all([picture("spruce-far-colour"), picture("spruce-far-normal")])
  const mat = new T.ShaderMaterial({
    uniforms: { colour: { value: colour }, normals: { value: normals }, environment: { value: sky } },
    alphaToCoverage: true,
    vertexShader: `
      attribute float row;
      varying vec2 tile;
      varying vec2 turn;
      varying vec3 right, point;
      void main() {
        vec3 foot = instanceMatrix[3].xyz;
        vec3 view = isOrthographic ? vec3(0.,0.,1.) : normalize(vec3(cameraPosition.x-foot.x, 0., cameraPosition.z-foot.z));
        right = vec3(view.z, 0., -view.x);
        float spin = atan(instanceMatrix[2].x, instanceMatrix[2].z) - atan(view.x, view.z);
        float angle = mod(spin * ${VIEWS}. / 6.2831853, ${VIEWS}.);
        float frame = floor(angle);
        turn = vec2((mod(frame + 1., ${VIEWS}.) - frame) / ${VIEWS}., smoothstep(.36, .64, fract(angle)));
        tile = (vec2(frame,row) + uv) / vec2(${VIEWS}., ${varieties.length}.);
        point = foot + length(instanceMatrix[0].xyz) * right * position.x + instanceMatrix[1].xyz * position.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(point,1.);
      }`,
    fragmentShader: NIGHT + AIR + winterLight + sightline + `
      uniform sampler2D colour, normals;
      varying vec2 tile;
      varying vec2 turn;
      varying vec3 right, point;
      void main() {
        // Derive mip levels before jumping to the neighbouring atlas tile.
        vec2 dx = dFdx(tile), dy = dFdy(tile);
        // Only the ice reflection uses pictures for trees inside the orbit.
        if (cameraPosition.y < 0. && ${threshold} >= spruceVisibility(point)) discard;
        vec2 at = tile + vec2(${threshold} < turn.y ? turn.x : 0., 0.);
        vec4 c = textureGrad(colour, at, dx, dy);
        if (c.a < .35) discard;
        vec3 base = c.rgb / c.a;
        vec3 v = textureGrad(normals, at, dx, dy).rgb / c.a * 2. - 1.;
        vec3 up = vec3(0.,1.,0.);
        vec3 n = normalize(right*v.x + up*v.y + cross(right,up)*v.z);
        gl_FragColor = vec4(forestLight(point,n,base*base,.8),smoothstep(.35,.72,c.a));
      }`,
  })
  const mesh = impostorBatch(mat, capacity)
  mesh.addEventListener("dispose", () => { colour.dispose(); normals.dispose() })
  return mesh
}

export function impostorBatch(material: T.ShaderMaterial, capacity: number) {
  const geo = new T.PlaneGeometry(scaleX, span).translate(0, .5, 0)
  geo.setAttribute("row", new T.InstancedBufferAttribute(new Float32Array(capacity), 1))
  return new T.InstancedMesh(geo, material, capacity)
}

export function updateImpostors(mesh: T.InstancedMesh, stands: Stand[]) {
  const rows = mesh.geometry.getAttribute("row")
  mesh.count = stands.length
  stands.forEach((s, i) => {
    rows.setX(i, s.layout)
    const matrix = new T.Matrix4().makeRotationY(s.yaw)
    const w = s.height * (s.breadth ?? 1)
    matrix.scale(new T.Vector3(w, s.height, w)).setPosition(s.x, s.y, s.z)
    mesh.setMatrixAt(i, matrix)
  })
  rows.needsUpdate = mesh.instanceMatrix.needsUpdate = true
  mesh.boundingSphere = null
}

export function place(tree: T.Object3D, s: Stand) {
  tree.position.set(s.x, s.y, s.z)
  tree.rotation.y = s.yaw
  const w = s.height * (s.breadth ?? 1)
  tree.scale.set(w, s.height, w)
}

// The ice blurs away fine needle geometry. Render the inner grove as one
// extra batch from the same atlas. Leave the main camera's LOD state alone.
class InnerGrove extends T.LOD {
  override update(camera: T.Camera) {
    this.levels[0]!.object.visible = !camera.userData.iceReflection
    this.levels[1]!.object.visible = !!camera.userData.iceReflection
  }
}

const eye = new T.Vector3(), foot = new T.Vector3()
class SpruceLOD extends T.LOD {
  override update(camera: T.Camera) {
    // Shadow passes override the material, so draw a single silhouette there.
    if (camera instanceof T.OrthographicCamera) return super.update(camera)
    const heights = eye.setFromMatrixPosition(camera.matrixWorld)
      .distanceTo(foot.setFromMatrixPosition(this.matrixWorld)) / this.scale.y
    this.levels[0]!.object.visible = heights < fadeEnd
    this.levels[1]!.object.visible = heights > fadeStart
  }
}

/** Replaces the furthest trees with something else. A development experiment, see tools/blender/treeline.ts. */
type Backdrop = (cards: T.InstancedMesh<T.PlaneGeometry, T.ShaderMaterial>) => { mesh: T.Mesh, bake: (stands: Stand[]) => void }

/** The snowy forest. Trees near the piano are meshes with two levels of detail, and the rest are pictures that turn with the camera. */
export async function spruceForest(sky: T.Texture, trees: Stand[], capacity = trees.length, replaceFar?: Backdrop) {
  const [near, middle, cards] = await Promise.all([family("/winter/spruce-near.glb"), family("/winter/spruce-mid.glb"), impostors(sky, capacity)])
  shareTextures(near, middle)
  for (const tree of near) prepare(tree,sky,"scene","near")
  for (const tree of middle) prepare(tree,sky,"scene","middle")
  const root = new T.Group()
  const meshes = new T.Group()
  const backdrop = replaceFar?.(cards)
  const mirror = impostorBatch(cards.material,capacity)
  const inner = new InnerGrove()
  inner.addLevel(meshes,0)
  inner.addLevel(mirror,1)
  root.add(inner,cards)
  if (backdrop) root.add(backdrop.mesh)
  function update(plan: Stand[]) {
    meshes.clear()
    const front: Stand[] = [], single: Stand[] = [], behind: Stand[] = []
    for (const tree of plan) {
      const d = Math.hypot(tree.x,tree.z)
      if (d < 20) {
        front.push(tree)
        const model = new SpruceLOD()
        for (const [i,family] of [near,middle].entries()) {
          const treeMesh = family[tree.layout]!.clone()
          treeMesh.position.setScalar(0)
          model.addLevel(treeMesh,i * tree.height * fadeEnd)
        }
        place(model,tree)
        meshes.add(model)
      } else if (backdrop && d >= 45) behind.push(tree)
      else single.push(tree)
    }
    updateImpostors(mirror,front)
    backdrop?.bake(behind)
    updateImpostors(cards,single)
  }
  update(trees)
  return {root,update}
}
