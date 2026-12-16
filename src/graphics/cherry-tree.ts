import {
  AddEquation, BufferGeometry, type CubeTexture, CustomBlending, DoubleSide, Float32BufferAttribute, GLSL3, Group,
  InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, RawShaderMaterial, type Texture,
} from "three"
import { ATMOSPHERE } from "./atmosphere"
import { SLOPE_RANGE, barkTexture } from "./bark"
import { blossomTexture } from "./blossom"
import type { Quality } from "./protocol"
import { growSakura } from "./sakura-shape"

/** Where the sakura stands on the water. */
export const SAKURA = [-1.6, -10] as const

interface Shared { environment: CubeTexture; clock: { value: number }; noise: Texture }

const HEAD = `
precision highp float;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform vec3 cameraPosition;
uniform float time;
// Open a window where the crown would hide the piano or wrap around the eye.
// The camera below the mirror uses the same one.
float cleared(vec3 world, float from, float to) {
  vec3 eye = vec3(cameraPosition.x, abs(cameraPosition.y), cameraPosition.z);
  vec3 target = vec3(0., .9, -.6), path = eye - target;
  float t = clamp(dot(world - target, path) / dot(path, path), 0., 1.);
  return smoothstep(from, to, length(world - target - t * path) + (1. - smoothstep(0., .12, t)) * 3.);
}
vec3 breeze(vec3 p, float loose) {
  float gust = .6 + .4 * sin(time * .23 + p.x * .12);
  return vec3(sin(time * .7 + p.x * .5 + p.y * .3), .45 * sin(time * .9 + p.z * .7), cos(time * .6 + p.z * .45)) * loose * gust;
}`

const FIRE = `
// Light from the roots, going from white-gold at the source to rose.
const vec3 GOLD = vec3(1.,.50,.19), ROSE = vec3(1.,.16,.25);`

export function cherryTree({ environment, clock, noise }: Shared, quality: Quality) {
  const shape = growSakura(quality)
  const tree = new Group()
  tree.position.set(SAKURA[0], 0, SAKURA[1])
  const shared = { environment: { value: environment }, time: clock, windNoise: { value: noise } }

  const wood = new BufferGeometry()
  wood.setAttribute("position", new Float32BufferAttribute(shape.wood.position, 3))
  wood.setAttribute("normal", new Float32BufferAttribute(shape.wood.normal, 3))
  wood.setAttribute("grain", new Float32BufferAttribute(shape.wood.grain, 3))
  wood.setAttribute("shelter", new Float32BufferAttribute(shape.wood.shelter, 1))
  wood.setIndex(shape.wood.index)
  tree.add(new Mesh(wood, new RawShaderMaterial({
    glslVersion: GLSL3, side: DoubleSide, uniforms: { ...shared, barkSurface: { value: barkTexture() } },
    vertexShader: `${HEAD}
      in vec3 position, normal, grain;
      in float shelter;
      out float open;
      out vec3 world, local, facing, bark;
      out float visibility;
      void main() {
        local = position; facing = normal; bark = grain; open = shelter;
        world = (modelMatrix * vec4(position, 1.)).xyz;
        world += breeze(world, .028 * smoothstep(1.8, 6., length(position.xz)));
        // Roots lie too low to hide the piano.
        visibility = max(cleared(world, .9, 1.9), smoothstep(1.3, 1., world.y));
        // Draw fine twigs over the blossom just in front of them.
        vec4 seen = viewMatrix * vec4(world, 1.);
        gl_Position = projectionMatrix * seen;
        vec4 nearer = projectionMatrix * (seen + vec4(0., 0., .30 * smoothstep(.06, .02, grain.z), 0.));
        gl_Position.z = nearer.z / nearer.w * gl_Position.w;
      }`,
    fragmentShader: `
      precision highp float;
      uniform vec3 cameraPosition;
      uniform sampler2D barkSurface;
      uniform float time;
      in vec3 world, local, facing, bark;
      in float visibility, open;
      out vec4 color;
      ${ATMOSPHERE} ${FIRE}
      void main() {
        float mask = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))));
        if (mask >= visibility || world.y < 0.) discard;
        vec3 n = normalize(facing);
        // Keep the bark one size on every limb: blend the two nearest whole numbers of repeats around it.
        float octave = max(0., log2(6.2832 * bark.z / .85)), whole = floor(octave);
        vec2 turned = vec2(bark.x, bark.y / 1.9);
        vec2 tx = dFdx(turned), ty = dFdy(turned), around = vec2(exp2(whole), 1.), twice = vec2(2., 1.) * around;
        vec4 near = textureGrad(barkSurface, turned * around, tx * around, ty * around);
        vec4 finer = textureGrad(barkSurface, turned * twice + vec2(0., .37), tx * twice, ty * twice);
        float blend = smoothstep(.2, .8, octave - whole);
        vec4 surface = mix(near, finer, blend);
        vec2 slopes = mix((near.xy - .5) * around, (finer.xy - .5) * twice, blend) * ${SLOPE_RANGE.toFixed(2)};
        float depth = smoothstep(.012, .16, bark.z), furrow = surface.b;
        float crack = (1. - surface.a) * depth;
        // Tilt the normal by the baked slopes, carried onto the limb as a surface gradient.
        vec3 px = dFdx(world), py = dFdy(world), r1 = cross(py, n), r2 = cross(n, px);
        float area = dot(px, r1);
        vec2 gx = tx * sign(area) / max(abs(area), 1e-9), gy = ty * sign(area) / max(abs(area), 1e-9);
        vec3 push = (slopes.x * (r1 * gx.x + r2 * gy.x) + slopes.y * (r1 * gx.y + r2 * gy.y)) * mix(.010, .034, depth);
        n = normalize(n - push / max(1., length(push) / 1.6));
        vec3 fromEye = world - cameraPosition, eye = normalize(fromEye);

        vec3 skin = mix(vec3(.060,.034,.040), vec3(.012,.007,.014), crack) * (.45 + 1.1 * furrow) * .34 * (.12 + .88 * open * open);
        // The painting is lit from the left, so the trunk is too.
        vec3 light = normalize(vec3(-.98,.05,.03));
        vec3 c = skin * mix(vec3(.10,.09,.30), vec3(.55,.45,1.1), .5 + .5 * n.y);
        // The low sun skims the side that turns toward it.
        c += skin * vec3(5.2,2.1,1.35) * max(dot(n, normalize(light + vec3(0.,.08,0.))), 0.) * 2.94;
        float graze = pow(1. - abs(dot(n, eye)), 3.);
        c += vec3(1.,.34,.26) * graze * smoothstep(-.3, .6, dot(n, light)) * .5 * open * open * (1. - .8 * crack);

        // Light wells up from under the roots and climbs the furrows.
        float low = max(local.y, 0.), far = length(local.xz);
        float rising = exp(-low * 1.15) * exp(-max(far - 1.2, 0.) * .32);
        float pulse = .85 + .15 * sin(time * .8 - low * 2.6);
        vec3 glow = vec3(1.,.27,.10);
        c += skin * mix(glow, ROSE, smoothstep(0., 1.3, low)) * rising * (2.2 + 9. * max(.25 - n.y, 0.));
        float vein = pow(1. - open, 2.5) * (.15 + .85 * crack) * .8;
        c += mix(glow * 1.5, ROSE, smoothstep(.1, 1.5, low)) * vein * exp(-low * 1.3) * pulse * 1.15;
        c += glow * 1.7 * exp(-low * 24.) * exp(-max(far - 1.6, 0.) * .5) * pulse;
        color = vec4(atmosphere(toDisplay(c), fromEye), 1.);
      }`,
  })))

  const { place, facing, light, count } = shape.sprays
  const blossoms = new Mesh(squares({ place, facing, light }, count), new RawShaderMaterial({
    glslVersion: GLSL3, side: DoubleSide, alphaToCoverage: quality !== "low",
    uniforms: { ...shared, sprays: { value: blossomTexture() } },
    vertexShader: `${HEAD}
      in vec3 position;
      in vec4 place, facing, light;
      out vec3 world;
      out vec2 uv;
      flat out vec4 lit;
      flat out vec3 normal;
      flat out float seed;
      void main() {
        vec3 centre = (modelMatrix * vec4(place.xyz, 1.)).xyz;
        centre += breeze(centre, .028 * smoothstep(1.8, 6., length(place.xz)));
        centre += vec3(sin(time * 1.7 + facing.w * 40.), cos(time * 1.4 + facing.w * 70.), 0.) * .007;
        float size = place.w * cleared(centre, 1.5, 2.7);
        // Sprays keep their own facing but never turn edge-on to the eye.
        vec3 toEye = normalize(cameraPosition - centre);
        vec3 n = facing.xyz * (dot(facing.xyz, toEye) < 0. ? -1. : 1.);
        n = normalize(n + toEye * 1.1);
        vec3 side = normalize(cross(n, vec3(.02, 1., .01))), up = cross(side, n);
        float turn = facing.w * 6.283 + .07 * sin(time * 1.1 + facing.w * 50.);
        vec2 p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy;
        world = centre + (side * p.x + up * p.y) * size;
        float tile = floor(fract(facing.w * 17.3) * 4.);
        uv = (position.xy * .5 + .5 + vec2(mod(tile, 2.), floor(tile * .5))) * .5;
        lit = light; normal = facing.xyz; seed = facing.w;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: `
      precision highp float;
      uniform sampler2D sprays;
      uniform vec3 cameraPosition;
      uniform float time;
      in vec3 world;
      in vec2 uv;
      flat in vec4 lit;
      flat in vec3 normal;
      flat in float seed;
      out vec4 color;
      ${ATMOSPHERE} ${FIRE}
      void main() {
        vec4 spray = texture(sprays, uv);
        // Keep edges one pixel wide at every distance.
        float alpha = clamp((spray.a - .42) / max(fwidth(spray.a), .0001) + .5, 0., 1.);
        ${quality === "low" ? "if (alpha < .5) discard; alpha = 1.;" : "if (alpha < .02) discard;"}
        float value = spray.r / max(spray.a, .01), throat = spray.g / max(spray.a, .01);
        vec3 fromEye = world - cameraPosition;

        // Sunlight soaks in from one side: white-gold, then hot pink, then deep mauve.
        float facingSun = .5 + .5 * dot(normal, SUN);
        float sun = clamp(lit.x, 0., 1.) * (.62 + .38 * facingSun) * (.55 + .6 * value) + (seed - .5) * .07;
        vec3 c = mix(vec3(.185,.036,.165), vec3(.58,.055,.235), smoothstep(0., .24, sun));
        c = mix(c, vec3(1.18,.110,.250), smoothstep(.20, .50, sun));
        c = mix(c, vec3(1.95,.84,.50), smoothstep(.54, .92, sun));
        c *= .30 + .95 * value * value;
        // Cool light from the open sky settles on top.
        c += vec3(.26,.17,.44) * lit.y * (.45 + .55 * normal.y) * value * value * .62;
        c = mix(c, c * vec3(.95,.34,.48), throat * .75);
        // Thin petals glow when the low sun is behind them.
        float toward = max(dot(normalize(vec3(fromEye.x, abs(fromEye.y), fromEye.z)), SUN), 0.);
        c *= 1. + .3 * pow(toward, 4.) + 1.1 * pow(toward, 50.);
        // Embers and the glow from the roots.
        float flicker = .8 + .2 * sin(time * (.9 + lit.w) + lit.w * 40.);
        c += mix(ROSE * .8, vec3(1.45,.44,.20), smoothstep(.3, 1.2, lit.z)) * min(lit.z, 1.6) * flicker * (.25 + value) * 1.283;
        c += ROSE * .24 * exp(-max(world.y - 1.5, 0.) * .62) * (.6 - .4 * normal.y) * value;
        color = vec4(atmosphere(toDisplay(c), fromEye), alpha);
      }`,
  }))
  blossoms.frustumCulled = false
  tree.add(blossoms)

  const glow = (geometry: BufferGeometry, vertexShader: string, fragmentShader: string) => {
    const mesh = new Mesh(geometry, new RawShaderMaterial({
      glslVersion: GLSL3, side: DoubleSide, transparent: true, depthWrite: false,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
      uniforms: shared, vertexShader: HEAD + vertexShader, fragmentShader,
    }))
    mesh.frustumCulled = false
    tree.add(mesh)
  }

  glow(squares({ place: shape.embers }, shape.embers.length / 4), `
    in vec3 position;
    in vec4 place;
    out vec2 p;
    flat out float power;
    void main() {
      vec3 centre = (modelMatrix * vec4(place.xyz, 1.)).xyz;
      centre += breeze(centre, .028 * smoothstep(1.8, 6., length(place.xz)));
      power = (.75 + .25 * sin(time * (.9 + place.w) + place.w * 40.)) * cleared(centre, 1.5, 2.7);
      p = position.xy;
      vec4 v = viewMatrix * vec4(centre, 1.);
      v.xy += p * (.24 + .22 * fract(place.w * 7.));
      v.z += .35;
      gl_Position = projectionMatrix * v;
    }`, `
    precision highp float;
    in vec2 p;
    flat in float power;
    out vec4 color;
    ${FIRE}
    void main() {
      float d = length(p), f = max(1. - d, 0.);
      color = vec4((vec3(1.8,1.25,.75) * exp(-d * d * 60.) + GOLD * f * f * f * .55 + ROSE * f * f * .16) * power * .55, 0.);
    }`)

  // Lit mist gathers where the roots meet the water.
  const veil = new BufferGeometry()
  veil.setAttribute("position", new Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3))
  veil.setIndex([0, 1, 2, 0, 2, 3])
  glow(veil, `
    in vec3 position;
    out vec2 p;
    void main() {
      p = position.xy;
      vec3 centre = vec3(modelMatrix[3].x, 0., modelMatrix[3].z);
      vec2 toEye = normalize(cameraPosition.xz - centre.xz);
      centre.xz += toEye * .9 + vec2(toEye.y, -toEye.x) * position.x * 6.5;
      centre.y = position.y * 3.2;
      gl_Position = projectionMatrix * viewMatrix * vec4(centre, 1.);
    }`, `
    precision highp float;
    uniform sampler2D windNoise;
    uniform float time;
    in vec2 p;
    out vec4 color;
    ${FIRE}
    void main() {
      vec2 uv = vec2(p.x * .55, p.y * .22 - time * .006);
      float mist = texture(windNoise, uv + .08 * texture(windNoise, uv * 1.7 + time * .004).g).r;
      float wide = max(1. - p.x * p.x, 0.), a = wide * wide * wide * (.35 + 1.1 * smoothstep(.3, .75, mist));
      float body = exp(-p.y * (5. + 9. * abs(p.x))) * (1. - p.y);
      color = vec4((GOLD * exp(-p.y * 26.) * .8 + ROSE * body * .55) * a, 0.);
    }`)
  return tree
}

/** One square per instance, with four numbers per instance in each attribute. */
function squares(instances: Record<string, Float32Array>, count: number) {
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute("position", new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  for (const [name, data] of Object.entries(instances)) geometry.setAttribute(name, new InstancedBufferAttribute(data, 4))
  geometry.instanceCount = count
  return geometry
}
