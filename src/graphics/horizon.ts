import {
  CubeTexture, GLSL3, Mesh, PerspectiveCamera, HalfFloatType, PlaneGeometry,
  RawShaderMaterial, type Texture, WebGLRenderTarget, type Scene, type WebGLRenderer,
} from "three"
import { LIGHT } from "./atmosphere"
import { SAKURA } from "./cherry-tree"

// Draw sky and ground together at the far plane. Only the foreground needs
// another camera pass. Its transparent pixels reveal the reflected sky.
export class Horizon {
  #reflection: WebGLRenderTarget
  #camera = new PerspectiveCamera()
  // Keep the latest eight wave fronts. Simultaneous notes share the same cap.
  #waves = new Float32Array(16).fill(-100)
  #surface: Mesh
  /** The painted sky, shared with everything that reflects it or fades into it. */
  readonly environment = new CubeTexture()

  constructor(scene: Scene, clock: { value: number }, energy: { value: number }, samples: number, noise: Texture) {
    this.#reflection = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples })
    this.#surface = new Mesh(new PlaneGeometry(2, 2), new RawShaderMaterial({
      glslVersion: GLSL3,
      depthWrite: false,
      uniforms: {
        environment: { value: this.environment }, reflection: { value: this.#reflection.texture },
        time: clock, energy, waves: { value: this.#waves }, windNoise: { value: noise },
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
          vec2 q = p - vec2(${SAKURA.join(",")});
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
            wave = .0018 * tanh(.72 * wave) * smoothstep(.02,.13,elevation);
          }
          vec3 direction = vec3(d.x, elevation + wave, d.z);
          vec3 c = texture(environment, direction).rgb;
          c += cirrus(direction) * (1. - c);
          c = toDisplay(toLight(c) + sunlight(direction, d.y < 0. ? .3 : 1.));
          float solid = 0.;
          if (d.y < 0.) {
            vec4 object = texture(reflection, vec2(screen.x, 1. - screen.y + wave));
            c = c * (1. - object.a) + object.rgb;
            solid = object.a;
            // At grazing angles the mirror meets the sky at full brightness.
            float depth = smoothstep(0., .25, elevation);
            c = mix(c, c * vec3(.82,.84,.91) + vec3(.042,.04,.064), depth);
            vec2 water = cameraPosition.xz + d.xz * cameraPosition.y / max(.002, elevation);
            c = toDisplay(toLight(c) + rootlight(water));
          }
          // Alpha tells the glare pass what is an object rather than sky.
          color = vec4(c, solid);
        }`,
    }))
    this.#surface.frustumCulled = false
    this.#surface.renderOrder = -1
    scene.add(this.#surface)
  }

  async load() {
    const faces = ["px", "nx", "py", "ny", "pz", "nz"]
    this.environment.images = await Promise.all(faces.map(async face => {
      const response = await fetch(`/horizon/${face}.webp`)
      if (!response.ok) throw new Error(`Could not load the Infinite Horizon sky (${face})`)
      return createImageBitmap(await response.blob())
    }))
    this.environment.needsUpdate = true
  }

  ripple(place: number, time: number) {
    this.#waves.copyWithin(2, 0, 14)
    this.#waves.set([(place - .5) * 1.3, time])
  }

  resize(width: number, height: number) {
    this.#reflection.setSize(width, height)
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
    renderer.setRenderTarget(this.#reflection)
    renderer.setClearColor(0, 0)
    renderer.render(scene, mirror)
    renderer.setRenderTarget(null)
    this.#surface.visible = true
  }
}
