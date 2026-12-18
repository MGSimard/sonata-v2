// The four rocks side by side in the Scene's own light, close enough to judge the stone and the snow's edge.
import { PerspectiveCamera, Scene, WebGLRenderer } from "three"
import { NightSky } from "../../src/graphics/night-sky"
import { rocks } from "../../src/graphics/rocks"
import { buildScene } from "../../src/graphics/scene"
import { Shadows } from "../../src/graphics/shadows"
import { noiseTexture } from "../../src/graphics/view"
import { ROCKS } from "../../src/graphics/winter-place"

const renderer = new WebGLRenderer({ canvas: document.querySelector("canvas")!, antialias: true, preserveDrawingBuffer: true })
renderer.setSize(innerWidth, innerHeight, false)
renderer.setClearColor(0x10151f)
renderer.autoClear = false
const sky = new NightSky()
sky.capture(renderer)
const scene = new Scene()
scene.add(await rocks(noiseTexture(buildScene("high", "winter")), { value: sky.environment }, new Shadows("low").target.texture))
renderer.setScissorTest(true)
const w = innerWidth / 2, h = innerHeight / 2
;["a", "b", "c", "d"].forEach((kind, i) => {
  const rock = ROCKS.filter(r => r.kind === kind).sort((p, q) => q.size - p.size)[0]!
  const camera = new PerspectiveCamera(34, w / h, .05, 60)
  // From the clearing's middle, as the player sees them.
  const away = Math.hypot(rock.x, rock.z), reach = rock.size * 2
  camera.position.set(rock.x * (1 - reach / away), rock.y + rock.size * .75, rock.z * (1 - reach / away))
  camera.lookAt(rock.x, rock.y + rock.size * .28, rock.z)
  renderer.setViewport(i % 2 * w, (i < 2 ? 1 : 0) * h, w, h)
  renderer.setScissor(i % 2 * w, (i < 2 ? 1 : 0) * h, w, h)
  renderer.clear()
  renderer.render(scene, camera)
})
document.body.dataset.ready = "true"
