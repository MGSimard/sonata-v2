import {
  GLSL3, HalfFloatType, LinearFilter, Mesh, NoBlending, OrthographicCamera, PlaneGeometry, RawShaderMaterial, Scene,
  Vector2, Vector3, WebGLRenderTarget, type PerspectiveCamera, type Texture, type WebGLRenderer,
} from "three"
import { LIGHT, SUN } from "./atmosphere"

const LEVELS = 7
/** Height of the sharpest glare level. Fixed, so the glow keeps its size at every resolution. */
const TALLEST = 540

const vertexShader = `
precision highp float;
in vec3 position;
out vec2 uv;
void main() { uv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`

const HEAD = `precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D source;
${LIGHT}`

// Keep the light that spills over edges. Compress the disc so the bright sky around it
// still glows past a silhouette that covers the sun.
const EXTRACT = `${HEAD}
uniform vec2 texel;
void main() {
  vec3 sum = vec3(0.);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec3 c = toLight(texture(source, uv + (vec2(x, y) - 1.5) * .25 * texel).rgb);
    float peak = max(c.r, max(c.g, c.b));
    sum += c * max(peak - .62, 0.) / max(peak, .001) / (1. + peak / 9.);
  }
  color = vec4(sum / 16., 1.);
}`

const DOWN = `${HEAD}
uniform vec2 texel;
void main() {
  vec3 c = texture(source, uv).rgb * .125;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)
    c += texture(source, uv + vec2(x, y) * texel * .5).rgb * (x == 0 && y == 0 ? .125 : x == 0 || y == 0 ? .1 : .0875);
  color = vec4(c, 1.);
}`

const UP = `${HEAD}
uniform sampler2D wide;
uniform vec2 texel;
uniform vec3 tint, wideTint;
void main() {
  vec3 c = vec3(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)
    c += texture(wide, uv + vec2(x, y) * texel).rgb * float((2 - abs(x)) * (2 - abs(y))) / 16.;
  color = vec4(texture(source, uv).rgb * tint + c * wideTint, 1.);
}`

// March from each pixel toward the sun. Whatever stands in front of it casts a shadow through the air.
const SHAFTS = `${HEAD}
uniform vec2 sun;
uniform float aspect;
void main() {
  vec3 sum = vec3(0.);
  for (int i = 0; i < 64; i++) {
    float t = (float(i) + .5) / 64.;
    vec2 p = mix(uv, sun, t);
    vec2 inside = step(vec2(0.), p) * step(p, vec2(1.));
    // Only the sun itself, not its reflection just below.
    float near = 1. - smoothstep(.035, .062, length((p - sun) * vec2(aspect, 1.)));
    sum += min(texture(source, p).rgb, vec3(24.)) * near * inside.x * inside.y;
  }
  float far = length((uv - sun) * vec2(aspect, 1.));
  color = vec4(sum / 64. * exp(-far * 2.6), 1.);
}`

const COMPOSITE = `${HEAD}
uniform sampler2D glow, shafts, core;
uniform vec3 sun;
uniform float aspect, squint, rayStrength, streakStrength, exposure;
void main() {
  // How much of the disc is uncovered right now, from its own blurred surroundings.
  float shining = sun.z * clamp(dot(texture(core, sun.xy).rgb, vec3(.3333)) / 1.5, 0., 1.);
  vec4 drawn = texture(source, uv);
  // The piano flags strings, hardware and rolled edges with negative glow weight.
  // Four bilinear taps suppress alternating subpixel highlights before tone mapping.
  if (drawn.a < 0.) {
    vec2 d = .56 / vec2(textureSize(source, 0));
    vec3 nearby = textureLod(source, uv + d, 0.).rgb + textureLod(source, uv - d, 0.).rgb
                + textureLod(source, uv + vec2(d.x,-d.y), 0.).rgb
                + textureLod(source, uv - vec2(d.x,-d.y), 0.).rgb;
    drawn.rgb = mix(drawn.rgb, nearby * .25, .82);
    drawn.a = -drawn.a;
  }
  vec3 c = toLight(drawn.rgb);
  // Eyes narrow against the sun, so its surroundings sink and it reads as brighter.
  c *= mix(1., squint, shining);
  // Alpha marks objects. Wrap them in more light than the sky, which is already near white by
  // the sun, so outlines dissolve without swelling the sun itself.
  // The ceiling keeps a figure darker than the light behind it, however close it is to the sun.
  vec3 bloom = texture(glow, uv).rgb;
  vec3 wrap = bloom * 3.2;
  c += mix(bloom, wrap / (1. + wrap * 1.9), drawn.a);
  vec3 rays = texture(shafts, uv).rgb * 5. * sun.z;
  c += rays / (1. + rays * .8) * vec3(.95,.50,.52) * rayStrength;
  vec2 d = (uv - sun.xy) * vec2(aspect, 1.);
  float streak = exp(-abs(d.y) * 330.) * .55 + exp(-abs(d.y) * 65.) * .13;
  c += mix(vec3(1.,.72,.76), vec3(.48,.50,1.), smoothstep(.05,.7,abs(d.x))) * streak * streakStrength * shining / (1. + d.x * d.x * 9.);
  // Leave the painting alone and roll only the brightest light off toward white.
  c *= exposure;
  const float knee = .78;
  vec3 over = max(c - knee, 0.) / (1. - knee);
  c = min(c, knee) + (1. - knee) * (1. - exp(-over));
  float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584)))) - .5;
  color = vec4(toDisplay(c) + grain / 255., 1.);
}`

/** The one light a Scene's glare centres on, and how its glow is tinted from the sharpest halo to the widest veil. */
export interface GlareLook {
  direction: readonly [number, number, number]
  tints: [number, number, number][]
  /** How far the surroundings sink when looking into the light. 1 leaves them. */
  squint: number
  rays: number
  streak: number
}

// White-hot, then ember, then rose and violet.
export const HORIZON_GLARE: GlareLook = {
  direction: SUN,
  tints: [
    [.100, .088, .078], [.140, .100, .076], [.125, .074, .050], [.085, .044, .031],
    [.055, .026, .028], [.034, .0155, .027], [.021, .0120, .031],
  ],
  squint: .80,
  rays: .085,
  streak: 1,
}

/** Draws a scene in high dynamic range and lets its brightest light spill over whatever stands in front of it. */
export class Glare {
  #scene: WebGLRenderTarget
  #down = Array.from({ length: LEVELS }, () => target())
  #up = Array.from({ length: LEVELS - 1 }, () => target())
  #shafts = target()
  #quad = new Mesh(new PlaneGeometry(2, 2))
  #stage = new Scene()
  #camera = new OrthographicCamera()
  #sun = new Vector3()
  #facing = new Vector3()
  #extract = pass(EXTRACT, { texel: new Vector2() })
  #shrink = pass(DOWN, { texel: new Vector2() })
  #grow = pass(UP, { wide: null, texel: new Vector2(), tint: new Vector3(), wideTint: new Vector3() })
  #march = pass(SHAFTS, { sun: new Vector2(), aspect: 1 })
  #composite = pass(COMPOSITE, { glow: null, shafts: null, core: null, sun: this.#sun, aspect: 1, squint: 1, rayStrength: 0, streakStrength: 0, exposure: 1 })
  #look: GlareLook
  #direction: Vector3

  constructor(samples: number, look: GlareLook = HORIZON_GLARE) {
    this.#look = look
    this.#direction = new Vector3(...look.direction)
    const uniforms = this.#composite.uniforms
    uniforms.squint!.value = look.squint
    uniforms.rayStrength!.value = look.rays
    uniforms.streakStrength!.value = look.streak
    this.#scene = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples, resolveDepthBuffer: false })
    this.#quad.frustumCulled = false
    this.#stage.add(this.#quad)
  }

  resize(width: number, height: number) {
    this.#scene.setSize(width, height)
    const aspect = width / height
    this.#composite.uniforms.aspect!.value = this.#march.uniforms.aspect!.value = aspect
    const fit = (level: WebGLRenderTarget, i: number) => {
      const tall = TALLEST / 2 ** i
      level.setSize(Math.max(1, Math.round(tall * aspect)), Math.round(tall))
    }
    this.#down.forEach(fit)
    this.#up.forEach(fit)
    fit(this.#shafts, 1)
  }

  render(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, exposure = 1) {
    this.#composite.uniforms.exposure!.value = exposure
    renderer.setRenderTarget(this.#scene)
    renderer.render(scene, camera)

    // The sun is infinitely far away, so it moves with the eye.
    const ahead = camera.getWorldDirection(this.#facing).dot(this.#direction)
    this.#sun.copy(this.#direction).multiplyScalar(50).add(camera.position).project(camera)
    this.#sun.set(this.#sun.x * .5 + .5, this.#sun.y * .5 + .5, Math.min(1, Math.max(0, (ahead - .1) / .4)))

    const down = this.#down
    this.#draw(renderer, this.#extract, this.#scene.texture, down[0]!, down[0]!)
    for (let i = 1; i < LEVELS; i++) this.#draw(renderer, this.#shrink, down[i-1]!.texture, down[i]!, down[i-1]!)

    let wide = down[LEVELS - 1]!
    const grow = this.#grow.uniforms
    for (let i = LEVELS - 2; i >= 0; i--) {
      grow.wide!.value = wide.texture
      grow.tint!.value.set(...this.#look.tints[i]!)
      if (i === LEVELS - 2) grow.wideTint!.value.set(...this.#look.tints[LEVELS - 1]!)
      else grow.wideTint!.value.set(1, 1, 1)
      this.#draw(renderer, this.#grow, down[i]!.texture, this.#up[i]!, wide)
      wide = this.#up[i]!
    }

    const showRays = this.#look.rays !== 0 && this.#sun.z > 0
    if (showRays) {
      this.#march.uniforms.sun!.value.set(this.#sun.x, this.#sun.y)
      this.#draw(renderer, this.#march, down[2]!.texture, this.#shafts)
    }

    const { glow, shafts, core } = this.#composite.uniforms
    glow!.value = this.#up[0]!.texture
    shafts!.value = showRays ? this.#shafts.texture : null
    core!.value = down[4]!.texture
    this.#draw(renderer, this.#composite, this.#scene.texture, null)
  }

  #draw(renderer: WebGLRenderer, material: RawShaderMaterial, source: Texture, to: WebGLRenderTarget | null, grid?: WebGLRenderTarget) {
    material.uniforms.source!.value = source
    if (grid) material.uniforms.texel!.value.set(1 / grid.width, 1 / grid.height)
    this.#quad.material = material
    renderer.setRenderTarget(to)
    renderer.render(this.#stage, this.#camera)
  }
}

function target() {
  return new WebGLRenderTarget(1, 1, {
    type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false,
  })
}

function pass(fragmentShader: string, uniforms: Record<string, unknown>) {
  return new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader, fragmentShader, blending: NoBlending, depthTest: false, depthWrite: false,
    uniforms: Object.fromEntries(Object.entries({ source: null, ...uniforms }).map(([name, value]) => [name, { value }])),
  })
}
