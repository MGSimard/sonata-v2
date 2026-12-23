// Winter's pictures of distant trees: a row per variety and a column per angle, once as colour and once as normals.
import * as T from "three"
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"

const VARIETIES = "ABCDEFGH", VIEWS = 8, WIDTH = 320, HEIGHT = 480
/** The height a picture covers, for a tree one unit tall. */
const span = 1.05
const scaleX = span * WIDTH / HEIGHT

const grain = `
  float seedAt(vec3 p) {
    vec3 a = fract(p * vec3(.1031,.1030,.0973));
    a += dot(a, a.yzx + 33.33);
    return fract((a.x + a.y) * a.z);
  }
  float grainAt(vec3 p) {
    vec3 cell = floor(p), f = smoothstep(0.,1.,fract(p));
    vec3 x = vec3(1,0,0), y = x.zxy, z = x.yzx;
    return mix(
      mix(mix(seedAt(cell),seedAt(cell+x),f.x),mix(seedAt(cell+y),seedAt(cell+x+y),f.x),f.y),
      mix(mix(seedAt(cell+z),seedAt(cell+x+z),f.x),mix(seedAt(cell+y+z),seedAt(cell+1.),f.x),f.y),
      f.z);
  }
`

const bark = `
  // Irregular grey-brown plates, elongated with the grain of the trunk.
  vec3 p = localPoint * vec3(425., 177., 425.);
  vec3 warped = p + grainAt(p*.58)*.78 + grainAt(p*2.5)*.26;
  float fine = grainAt(p*vec3(3.7,2.3,3.7));
  float flake = grainAt(warped) + .32*(fine-.5);
  float ridge = smoothstep(.27,.34,flake);
  float scale = floor(clamp(flake,0.,.99)*6.)/6.;
  vec3 plate = mix(vec3(.057,.035,.026),vec3(.15,.121,.102),scale);
  diffuseColor.rgb = mix(vec3(.031,.021,.018),plate,ridge) * (.72+.59*fine);
  float relief = .003 * (ridge*.49 + scale*.46 + fine*.25);
`

const snow = `
  // Small, shallow undulations soften the transition from the sculpt
  // to the baked pockets. Use object space so they rotate with the tree.
  float powder = grainAt(localPoint*186.);
  float crust = grainAt(localPoint*517.);
  float relief = .007 * powder + .0016 * crust;
  diffuseColor.rgb *= .915 + .10*powder + .07*crust;
`

const raised = `
  vec3 gradX = dFdx(-vViewPosition), gradY = dFdy(-vViewPosition);
  vec3 bx = cross(gradY, normal), by = cross(normal, gradX);
  float area = dot(gradX, bx);
  normal = normalize(abs(area)*normal - sign(area)*(bx*dFdx(relief) + by*dFdy(relief)));
`

const needles = `
  #include <map_fragment>
  // At a distance the tiny brown stems and needles blend into the
  // same mip. Keep the green of the living tips in this mixture.
  float needles = 1. - smoothstep(.11,.38,diffuseColor.g);
  float growth = smoothstep(.014,.088,diffuseColor.g);
  vec3 fir = mix(vec3(.012,.041,.038),vec3(.065,.15,.117),growth);
  diffuseColor.rgb = mix(diffuseColor.rgb, fir, .84*needles);
`

/** Makes a material draw its own colour or normals, with no light on it. */
function dress(material: T.MeshStandardMaterial, mode: "colour" | "normal") {
  material.needsUpdate = true
  material.normalScale.setScalar(.78)
  material.aoMapIntensity = .65
  material.alphaToCoverage = true
  material.customProgramCacheKey = () => material.name + mode
  material.onBeforeCompile = shader => {
    shader.vertexShader = "varying vec3 localPoint;\n" + shader.vertexShader.replace(
      "#include <project_vertex>",
      "#include <project_vertex>\nlocalPoint = position;"
    )
    const surface = material.name === "Bark" ? bark : material.name === "Settled snow" ? snow : ""
    let source = shader.fragmentShader
    if (surface) source = source.replace("#include <map_fragment>", surface).replace("#include <normal_fragment_maps>", raised)
    else if (material.map) source = source.replace("#include <map_fragment>", needles)
    shader.fragmentShader = (surface && grain) + "varying vec3 localPoint;\n" + source.replace("#include <opaque_fragment>", `
      vec3 albedo = diffuseColor.rgb;
      #ifdef USE_AOMAP
        albedo *= ambientOcclusion;
      #endif
      outgoingLight = ${mode === "colour" ? "sqrt(albedo)" : "inverseTransformDirection(normal, viewMatrix) * .5 + .5"};
      #include <opaque_fragment>
    `)
  }
}

// Spin the model so the stored normals face the camera.
function capture(renderer: T.WebGLRenderer, trees: T.Object3D[], mode: "colour" | "normal") {
  const target = new T.WebGLRenderTarget(WIDTH * VIEWS, HEIGHT * trees.length, { samples: 4 })
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-scaleX/2, scaleX/2, .5+span/2, .5-span/2, .1, 40)
  camera.zoom = .1
  camera.updateProjectionMatrix()
  camera.position.set(0,4.5,20)
  renderer.setClearColor(0, 0)
  target.scissorTest = true
  trees.forEach((tree, row) => {
    // Match object-space relief derivatives to a ten metre tree.
    tree.position.set(0,0,0)
    tree.scale.setScalar(10)
    tree.traverse(obj => { if (obj instanceof T.Mesh) dress(obj.material, mode) })
    scene.add(tree)
    for (let i = 0; i < VIEWS; i++) {
      tree.rotation.y = i * Math.PI * 2 / VIEWS
      target.viewport.set(i * WIDTH, row * HEIGHT, WIDTH, HEIGHT)
      target.scissor.copy(target.viewport)
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
    }
    tree.removeFromParent()
  })
  return target
}

export async function createBake() {
  const renderer = new T.WebGLRenderer()
  // The full export from Blender, which stays out of the app.
  const url = "/assets/winter-clearing/trees/blender/Spruce.glb"
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)
  const trees = [...VARIETIES].map(letter => {
    const tree = scene.getObjectByName(`Spruce_${letter}`)
    if (!tree) throw Error(`${url} has no Spruce_${letter}`)
    return tree
  })
  return (mode: "colour" | "normal") => {
    const target = capture(renderer, trees, mode)
    const pixels = new Uint8Array(target.width * target.height * 4)
    renderer.readRenderTargetPixels(target,0,0,target.width,target.height,pixels)
    target.dispose()
    if (!pixels.some(value=>value)) throw Error("Empty spruce atlas")
    return pixels
  }
}
