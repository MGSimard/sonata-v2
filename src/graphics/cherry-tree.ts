import {
  BufferGeometry, type CubeTexture, DoubleSide, Float32BufferAttribute, GLSL3, Mesh, RawShaderMaterial, Vector3,
} from "three"
import { ATMOSPHERE } from "./atmosphere"

// Build one mesh in metres. The same branches and petals are visible to
// the orbit camera and its reflection, including from underneath the crown.
export function cherryTree(environment: CubeTexture) {
  let state = 1031
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const jitter = () => random() * 2 - 1
  const tau = 2 * Math.PI
  const radial = (angle: number, radius: number, y: number) =>
    new Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
  const positions: number[] = []
  const tones: number[] = []
  const indices: number[] = []
  const vertex = (v: Vector3, tone: number) => {
    positions.push(v.x, v.y, v.z)
    tones.push(tone)
  }

  // Each slightly bent limb tapers through a series of connected rings.
  function limb(points: Vector3[], radii: number[], sides = 6) {
    let axis = new Vector3(1, 0, 0)
    points.forEach((p, i) => {
      const tangent = (points[i+1] ?? p).clone().sub(points[i-1] ?? p).normalize()
      const across = tangent.clone().cross(axis).normalize()
      axis = across.clone().cross(tangent).normalize()
      const first = tones.length
      for (let j = 0; j < sides; j++) {
        const angle = tau*j/sides
        const normal = axis.clone().multiplyScalar(Math.cos(angle)).addScaledVector(across, Math.sin(angle))
        vertex(p.clone().addScaledVector(normal, radii[i]!), -1 + .25*normal.x + .1*normal.z)
        if (i) {
          const a = first+j, b = first+(j+1)%sides
          indices.push(a-sides,b-sides,b, a-sides,b,a)
        }
      }
    })
  }

  // Small, irregular diamonds catch the light in groups at twig tips.
  function spray(center: Vector3, size: number) {
    const shade = .32 + .15*(center.y-3.4) - .08*center.x - .055*center.z + .12*jitter()
    for (let i = 0; i < 62; i++) {
      const offset = radial(tau*random(), Math.sqrt(random()), jitter()*.68)
      const p = center.clone().addScaledVector(offset, size)
      const angle = tau*random()
      const length = size*(.12+.17*random())
      const u = radial(angle,length,length*jitter())
      const v = radial(angle+1.57,length*.65,length*jitter()*.63)
      const tone = Math.min(1, Math.max(.01, shade + .13*jitter() + .16*offset.y + (random()<.06 ? .23 : 0)))
      const a = tones.length
      vertex(p.clone().add(u), tone)
      vertex(p.clone().add(v), tone*.89)
      vertex(p.clone().addScaledVector(u,-.72), tone*.78)
      vertex(p.addScaledVector(v,-.8), tone)
      indices.push(a,a+1,a+2, a,a+2,a+3)
    }
  }

  const fork = new Vector3(.045,1.27,.02)
  const core = new Vector3(-.12,1.88,.09)
  const leader = new Vector3(.13,2.65,.05)
  limb([new Vector3(), new Vector3(-.018,.17,.015), new Vector3(.01,.52,.06),
    new Vector3(.07,1.01,.025), fork,core,leader], [.203,.154,.116,.105,.11,.083,.04], 12)

  // Low spreading boughs, a staggered middle tier and a few tall leaders.
  for (let i = 0; i < 17; i++) {
    const angle = i * 2.39996
    const tier = i < 8 ? 0 : i < 14 ? 1 : 2
    const spread = [1.64,1.22,.53][tier]! + jitter()*.19
    const height = [2.86,3.69,4.34][tier]! + jitter()*.37
    const base = tier === 0 ? fork.clone().lerp(core, (i*3%8)*.11)
      : core.clone().lerp(leader, (i*5%9)*.12)
    const elbow = radial(angle+.34*jitter(),spread*.46,base.y + (height-base.y)*.48+.13*jitter())
    const tip = radial(angle,spread,height)
    const join = elbow.clone().lerp(tip,.55).add(radial(angle+.7,.12,.06*jitter()))
    const crook = base.clone().lerp(elbow,.48).add(radial(angle+.8,.12,.025))
    limb([base,crook,elbow,join,tip],[.054,.048,.034,.022,.009],8)
    for (let j = 0; j < 6; j++) {
      const az = angle + j*tau/6 + jitter()*.31
      const end = tip.clone().add(radial(az,.26+random()*.3,.13+jitter()*.34))
      const start = j%2 ? join : tip
      const bend = start.clone().lerp(end,.58).add(radial(az,.08,-.05))
      limb([start,bend,end],[.021,.013,.005])
      for (let k = 0; k < 5; k++) {
        const bud = end.clone().add(radial(az+k*tau/5,.12+random()*.23,.21*jitter()))
        limb([k%2 ? end : bend,bud],[.009,.002],4)
        spray(bud,.19+.17*random())
      }
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new Float32BufferAttribute(positions,3))
  geometry.setAttribute("tone", new Float32BufferAttribute(tones,1))
  geometry.setIndex(indices)
  const tree = new Mesh(geometry, new RawShaderMaterial({
    glslVersion: GLSL3,
    side: DoubleSide,
    uniforms: { environment: { value: environment } },
    vertexShader: `
      precision highp float;
      uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
      uniform vec3 cameraPosition;
      in vec3 position;
      in float tone;
      out float light;
      out vec3 world;
      flat out float visibility;
      void main(){
        // Clear the sightline when the orbit crosses behind the tree.
        // Use the same clearance for the camera below the mirror.
        vec3 eye = vec3(cameraPosition.x,abs(cameraPosition.y),cameraPosition.z);
        vec3 target = vec3(0.,.8,-.8);
        vec3 path = eye - target;
        vec3 crown = modelMatrix[3].xyz + vec3(0.,3.,0.);
        float t = clamp(dot(crown-target,path)/dot(path,path),0.,1.);
        visibility = smoothstep(3.25,4.25,length(crown-target-t*path));
        world = (modelMatrix * vec4(position,1.)).xyz;
        light = tone;
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }`,
    fragmentShader: `
      precision highp float;
      uniform vec3 cameraPosition;
      in vec3 world;
      in float light;
      flat in float visibility;
      out vec4 color;
      ${ATMOSPHERE}
      // Linear light: twilight blue in the shade, sunset on the lit side.
      vec3 bark(float l) { return vec3(.085,.042,.040) * mix(vec3(.16,.17,.38),vec3(1.15,.82,.80),smoothstep(.65,1.35,l)); }
      vec3 blossom(float l) {
        vec3 shade = mix(vec3(.016,.010,.045),vec3(.23,.050,.135),smoothstep(0.,.55,l));
        return mix(shade,vec3(1.,.43,.47),smoothstep(.36,1.,l));
      }
      void main(){
        // Share a coverage mask across all leaves so their overlap doesn't
        // make the centre of the crown opaque during the transition.
        float mask = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        if (mask >= visibility) discard;
        vec3 fromEye = world - cameraPosition;
        // Thin petals glow when the low sun is behind them.
        float toward = max(dot(normalize(vec3(fromEye.x,abs(fromEye.y),fromEye.z)),SUN),0.);
        float through = .45*pow(toward,5.) + 1.5*pow(toward,60.);
        vec3 c = light < 0. ? bark(-light) : blossom(light) * (1. + through);
        color = vec4(atmosphere(toDisplay(c),fromEye),1.);
      }`,
  }))
  tree.position.set(-.8,0,-8.8)
  return tree
}
