import {
  CubeTexture, GLSL3, Mesh, PerspectiveCamera, HalfFloatType, PlaneGeometry,
  RawShaderMaterial, type Texture, Vector3, WebGLRenderTarget, type Scene, type WebGLRenderer,
} from "three"
import { LIGHT } from "./atmosphere"
import { MUSIC } from "../../src/graphics/music"
import { SAKURA, SAKURA_SCALE } from "./stage"

/** Fills a cube texture with the six images in a public folder. */
export async function loadFaces(cube: CubeTexture, folder: string) {
  cube.images = await Promise.all(["px", "nx", "py", "ny", "pz", "nz"].map(async face => {
    const response = await fetch(`/${folder}/${face}.webp`)
    if (!response.ok) throw new Error(`Could not load the Infinite Horizon ${folder} (${face})`)
    return createImageBitmap(await response.blob(), { premultiplyAlpha: "premultiply" })
  }))
  cube.needsUpdate = true
}

// Draw sky and ground together at the far plane. Only the foreground needs
// another camera pass. Its transparent pixels reveal the reflected sky.
export class Horizon {
  #reflection: WebGLRenderTarget
  #camera = new PerspectiveCamera()
  // Keep the latest eight wave fronts. Simultaneous notes share the same cap.
  #waves = new Float32Array(16).fill(-100)
  #surface: Mesh
  #ahead = new Vector3()
  /** The painted sky, shared with everything that reflects it or fades into it. */
  readonly environment = new CubeTexture()

  constructor(scene: Scene, clock: { value: number }, energy: { value: number }, samples: number, noise: Texture) {
    this.#reflection = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples, resolveDepthBuffer: false })
    this.#surface = new Mesh(new PlaneGeometry(2, 2), new RawShaderMaterial({
      glslVersion: GLSL3,
      depthWrite: false,
      uniforms: {
        environment: { value: this.environment }, reflection: { value: this.#reflection.texture },
        time: clock, energy, waves: { value: this.#waves }, windNoise: { value: noise }, ...MUSIC,
      },
      vertexShader: `
        precision highp float;
        uniform mat4 projectionMatrix, viewMatrix;
        in vec3 position;
        out vec3 ray;
        out vec2 screen;
        void main() {
          screen = position.xy * .5 + .5;
          gl_Position = vec4(position.xy, 1., 1.);
          ray = transpose(mat3(viewMatrix)) * (inverse(projectionMatrix) * gl_Position).xyz;
        }`,
      fragmentShader: `
        precision highp float;
        uniform sampler2D reflection, windNoise;
        uniform highp samplerCube environment;
        uniform float time, energy;
        uniform vec2 waves[8];
        uniform vec3 cameraPosition;
        in vec3 ray;
        in vec2 screen;
        out vec4 color;
        ${LIGHT}
        // The painting stops at white. Restore the light of the sun itself behind everything.
        vec3 sunlight(vec3 dir, float strength) {
          float angle = acos(clamp(dot(normalize(dir), SUN), -1., 1.));
          float disc = 1. - smoothstep(.017, .023, angle);
          return vec3(1.,.80,.62) * 48. * disc * strength
            + vec3(1.,.66,.46) * 1.25 * exp(-angle * 22.)
            + vec3(1.,.45,.46) * .26 * exp(-angle * 7.);
        }
        // Wind crosses the sky in world space. Only add scattered light,
        // keeping the painted silhouettes and the sunset stationary.
        vec3 cirrus(vec3 dir) {
          vec2 wind = vec2(.8, -.6);
          vec2 pos = dir.xz / (dir.y + sqrt(dir.y * dir.y + .065));
          vec2 uv = vec2(dot(pos, wind), dot(pos, vec2(.6, .8)));
          uv.x -= time * .0018;
          uv *= vec2(.22, .72);
          vec2 flow = texture(windNoise, uv * .54).rg;
          uv.y += .21 * (flow.g - .5);
          float strands = texture(windNoise, uv).r * .72 + texture(windNoise, uv * 2.81).g * .28;
          float veil = smoothstep(.49, .76, strands) * smoothstep(.22, .68, flow.r);
          float warmth = max(0., dot(dir, SUN));
          return mix(vec3(.047,.063,.096), vec3(.105,.062,.066), warmth * warmth)
            * veil * smoothstep(.06, .22, dir.y);
        }
        // Light pours from the sakura's roots and runs outward through the water.
        vec3 rootlight(vec2 p) {
          vec2 q = (p - vec2(${SAKURA.join(",")})) / ${SAKURA_SCALE.toFixed(3)};
          float far = max(length(q), .3), turn = atan(q.y, q.x) / 6.2832, outward = log(far);
          // Follow the pixel's true footprint, so the seam behind the tree stays invisible.
          vec2 dx = dFdx(p), dy = dFdy(p), fit = vec2(4. / 6.2832, .22);
          vec2 gx = vec2(q.x * dx.y - q.y * dx.x, dot(q, dx)) / (far * far) * fit;
          vec2 gy = vec2(q.x * dy.y - q.y * dy.x, dot(q, dy)) / (far * far) * fit;
          float slow = textureGrad(windNoise, vec2(turn * 2., outward * .3 - time * .012), gx, gy).g;
          float run = textureGrad(windNoise, vec2(turn * 4., outward * .22 - time * .022 + slow * .12), gx, gy).r;
          float streams = smoothstep(.42, .72, run);
          float pool = exp(-max(far - 1.2, 0.) * .46);
          vec3 tint = mix(vec3(1.,.50,.19), vec3(1.,.16,.25), smoothstep(1.2, 4., far));
          tint = mix(tint, vec3(.50,.14,.62), smoothstep(3.5, 8., far));
          return tint * (pool * (.35 + 1.5 * streams) + .42 * streams * exp(-far * .21));
        }
        uniform vec4 uRing[12]; uniform vec3 uRingTint[12]; uniform highp int uRings;
        uniform float uNight, uDawn;
        const vec2 ROOT = vec2(${SAKURA.join(",")});
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        // Light from a note: thin fronts crossing the water, with finer ones following.
        vec3 rings(vec2 p, inout float wave) {
          vec3 sum = vec3(0.);
          float foot = fwidth(p.x) + fwidth(p.y);
          for (int i = 0; i < uRings; i++) {
            float r = uRing[i].z, d = length(p - uRing[i].xy);
            d += (texture(windNoise, p * .11 + uRing[i].xy * .37).r - .5) * .22 * r;
            float behind = r - d;
            for (int k = 0; k < 4; k++) {
              float b = behind - float(k) * (.20 + .10 * r), w = max(.022 + .012 * r, foot * .55);
              float line = exp(-b * b / (w * w)), skirt = exp(-max(b, 0.) * 3.2) * step(0., b) * .16;
              float weak = pow(.52, float(k)) * min(1., (.022 + .012 * r) / (foot * .55) + .25);
              sum += uRingTint[i] * uRing[i].w * weak * (line * 1.25 + skirt);
              wave += line * .010 * uRing[i].w * weak;
            }
          }
          return sum;
        }
        // One ragged front sweeps outward from the roots, burning along its edge.
        // x: whether it has passed this place, y: light along the edge.
        vec2 front(vec2 p, float reach) {
          float ragged = (texture(windNoise, p * .045).r - .5) * 13. + (texture(windNoise, p * .16).g - .5) * 4.5;
          float left = reach + ragged * smoothstep(0., 12., reach) - length(p - ROOT);
          float passed = smoothstep(0., max(.12, fwidth(left)), left);
          return vec2(passed, exp(-max(left, 0.) * 1.6) * passed) * step(.001, reach);
        }
        vec3 starfield(vec3 d) {
          vec3 c = mix(vec3(.030,.036,.155), vec3(.010,.012,.060), smoothstep(0., .45, d.y));
          vec2 uv = d.xz / (d.y + .35);
          float band = dot(uv, normalize(vec2(.83,-.56))) + .62 + .55 * (texture(windNoise, uv * .17).r - .5);
          float milk = exp(-band * band * 4.), dust = smoothstep(.40, .66, texture(windNoise, uv * .42 + .3).g);
          float cloud = texture(windNoise, uv * .8).r;
          c += milk * 1.5 * (vec3(.16,.15,.46) + vec3(.62,.24,.50) * smoothstep(.45, .75, cloud)) * (.30 + 1.9 * cloud * cloud) * (1. - .75 * dust * exp(-band * band * 26.));
          for (int k = 0; k < 3; k++) {
            float size = 34. + float(k) * 38.; vec2 g = uv * size, id = floor(g); float h = hash(id + float(k) * 17.);
            vec2 o = vec2(hash(id + 3.1), hash(id + 7.7)) * .7 + .15; float l = length(fract(g) - o);
            float keep = step(.935 - .40 * milk, h), px = fwidth(g.x) + fwidth(g.y), w = max(.030 + .035 * h * h * h, px * .42);
            c += keep * exp(-l * l / (w * w)) * mix(vec3(.65,.78,1.), vec3(1.,.82,.72), hash(id + 9.)) * (.35 + 5. * pow(hash(id + 5.), 6.)) * min(1., .16 / px);
          }
          return c;
        }
        void main() {
          vec3 d = normalize(ray);
          float elevation = abs(d.y);
          float wave = 0.;
          if (d.y < 0. && energy > .001) {
            vec2 p = cameraPosition.xz + d.xz * cameraPosition.y / max(.001, elevation);
            for (int i = 0; i < 8; i++) {
              float age = time - waves[i].y;
              if (age < 0. || age > 4.) continue;
              float radius = length(p - vec2(waves[i].x, -.25));
              float behind = age * 2.65 - radius;
              float envelope = smoothstep(-.18,.18,behind) * exp(-max(behind,0.) * .92);
              wave += sin(behind * 12.) * envelope * (1. - smoothstep(.5,4.,age));
            }
            wave = .0042 * tanh(.72 * wave) * smoothstep(.02,.13,elevation);
          }
          // A tilted surface turns the far sky more than what stands close by.
          float tilt = wave * 3.5;
          vec3 sung = vec3(0.); vec2 here = cameraPosition.xz + d.xz * cameraPosition.y / max(.002, elevation);
          if (d.y < 0.) { sung = rings(here, wave); sung *= exp(-length(here - cameraPosition.xz) * .012); }
          vec3 direction = vec3(d.x, elevation + wave + tilt, d.z);
          vec3 c = texture(environment, direction).rgb;
          c += cirrus(direction) * (1. - c);
          c = toDisplay(toLight(c) + sunlight(direction, d.y < 0. ? .3 : 1.));
          float solid = 0.;
          float night = 0., rim = 0.;
          if (d.y < 0. && uNight > 0.) {
            vec2 gone = front(here, uNight), mended = front(here, uDawn);
            night = gone.x * (1. - mended.x);
            rim = gone.y * (1. - mended.x) + mended.y * gone.x;
            night *= mix(.12, 1., smoothstep(.004, .085, elevation));
            // The water swells under the edge.
            float crest = uNight - length(here - ROOT); wave += .010 * exp(-crest * crest * .10) * sin(crest * 2.2);
            c = mix(c, toDisplay(starfield(vec3(d.x, elevation + wave * 2. + tilt, d.z))), night);
          }
          if (d.y < 0.) {
            vec4 object = texture(reflection, vec2(screen.x, 1. - screen.y + wave));
            c = c * (1. - object.a) + object.rgb;
            solid = object.a;
            // At grazing angles the mirror meets the sky at full brightness.
            float depth = smoothstep(0., .25, elevation);
            c = mix(c, c * vec3(.82,.84,.91) + vec3(.042,.04,.064), depth);
            vec2 water = cameraPosition.xz + d.xz * cameraPosition.y / max(.002, elevation);
            c = toDisplay(toLight(c) * (1. + night * solid * .35) + rootlight(water) * (1. + night * .9) + sung + rim * vec3(2.5,1.05,.78));
          }
          // Alpha tells the glare pass what is an object rather than sky.
          color = vec4(c, solid);
        }`,
    }))
    this.#surface.frustumCulled = false
    // After everything solid, so it only fills what they leave open.
    this.#surface.renderOrder = 3
    scene.add(this.#surface)
  }

  load() {
    return loadFaces(this.environment, "horizon")
  }

  ripple(place: number, time: number) {
    this.#waves.copyWithin(2, 0, 14)
    this.#waves.set([(place - .5) * 1.3, time])
  }

  resize(width: number, height: number) {
    this.#reflection.setSize(width, height)
  }

  /** How high the horizon lies in the picture, from -1 to 1. The view never rolls, so it is level. */
  #horizonAt(camera: PerspectiveCamera) {
    const ahead = camera.getWorldDirection(this.#ahead)
    ahead.y = 0
    if (ahead.lengthSq() < 1e-6) return 1
    const { y } = ahead.normalize().multiplyScalar(100).add(camera.position).project(camera)
    return Math.min(1, Math.max(-1, y))
  }

  reflect(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    const mirror = this.#camera
    mirror.copy(camera)
    mirror.position.y *= -1
    mirror.quaternion.x *= -1
    mirror.quaternion.z *= -1
    // Mirror the off-centre projection used when the overlay covers the bottom.
    mirror.projectionMatrix.elements[9] *= -1
    this.#surface.visible = false
    // The water only shows the mirror image from its horizon up, plus what a wave can reach.
    const { width, height } = this.#reflection
    const below = Math.max(0, Math.floor((.5 - this.#horizonAt(camera) * .5 - .04) * height))
    this.#reflection.scissor.set(0, below, width, height - below)
    this.#reflection.scissorTest = true
    renderer.setRenderTarget(this.#reflection)
    renderer.setClearColor(0, 0)
    renderer.render(scene, mirror)
    renderer.setRenderTarget(null)
    this.#surface.visible = true
  }
}
