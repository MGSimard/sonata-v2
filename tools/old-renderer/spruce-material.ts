import * as T from "three"
import { AIR, NIGHT } from "../../src/graphics/winter-place"

// WinterView stores display values in a linear render target. Keep the mesh and
// impostor on the same transfer curve, including the sky at the end of the ray.
export const winterLight = `
vec3 forestLight(vec3 p, vec3 n, vec3 base, float access) {
  float sky = smoothstep(-.55, .85, n.y);
  float rim = pow(1. - abs(dot(n, normalize(cameraPosition-p))), 2.);
  float edge = smoothstep(.12, .53, base.g) * rim;
  vec3 fill = SKYGLOW * (.24 + .61 * sky) * mix(.6, 1., access);
  fill += SKYGLOW * exp(-max(0., p.y) * 1.35);
  vec3 key = vec3(.075,.099,.17) * max(0.,dot(KEY,n)) * mix(.27,1.,access);
  vec3 lit = base * (fill + key + lanternLight(p,n) * (1. + 2.5 * edge));
  lit += SKYGLOW * access * (edge*.39 + .06 * sky);
  #ifdef TREELINE
    return toDisplay(lit);
  #else
    return atmosphere(toDisplay(lit), p-cameraPosition);
  #endif
}
`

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
`

export function dress(material: T.MeshStandardMaterial, environment: T.Texture, winter: { value: boolean }, mode: "study" | "scene" | "colour" | "normal" = "study") {
  material.needsUpdate = true
  material.normalScale.setScalar(.78)
  material.aoMapIntensity = .65
  material.alphaToCoverage = true
  material.customProgramCacheKey = () => material.name + mode
  material.onBeforeCompile = shader => {
    shader.uniforms.environment = { value: environment }
    shader.uniforms.winter = winter
    shader.vertexShader = "varying vec3 point;\nvarying vec3 localPoint;\n" + shader.vertexShader.replace(
      "#include <project_vertex>",
      "#include <project_vertex>\npoint = (modelMatrix * vec4(transformed, 1.)).xyz; localPoint = position;"
    )
    const isBark = material.name === "Bark"
    const isSnow = material.name === "Settled snow"
    if (isBark || isSnow) {
      const surface = isBark ? bark + `
        float relief = .003 * (ridge*.49 + scale*.46 + fine*.25);
      ` : `
        // Small, shallow undulations soften the transition from the sculpt
        // to the baked pockets. Use object space so they rotate with the tree.
        float powder = grainAt(localPoint*186.);
        float crust = grainAt(localPoint*517.);
        float relief = .007 * powder + .0016 * crust;
        diffuseColor.rgb *= .915 + .10*powder + .07*crust;
      `
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", surface)
        .replace("#include <normal_fragment_maps>", `
          vec3 gradX = dFdx(-vViewPosition), gradY = dFdy(-vViewPosition);
          vec3 bx = cross(gradY, normal), by = cross(normal, gradX);
          float area = dot(gradX, bx);
          normal = normalize(abs(area)*normal - sign(area)*(bx*dFdx(relief) + by*dFdy(relief)));
        `)
    } else if (material.map) {
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
        #include <map_fragment>
        // At a distance the tiny brown stems and needles blend into the
        // same mip. Keep the green of the living tips in this mixture.
        float needles = 1. - smoothstep(.11,.38,diffuseColor.g);
        float growth = smoothstep(.014,.088,diffuseColor.g);
        vec3 fir = mix(vec3(.012,.041,.038),vec3(.065,.15,.117),growth);
        diffuseColor.rgb = mix(diffuseColor.rgb, fir, .84*needles);
      `)
    }
    shader.fragmentShader = NIGHT + AIR + winterLight + (isBark || isSnow ? grain : "") + `
      uniform bool winter;
      varying vec3 point;
      varying vec3 localPoint;
    ` + shader.fragmentShader.replace("#include <opaque_fragment>", `
      vec3 n = inverseTransformDirection(normal, viewMatrix);
      vec3 albedo = diffuseColor.rgb;
      ${mode === "study" ? `
      float skyAccess = smoothstep(-.55, .85, n.y);
      float radius = max(.015, (.98 - localPoint.y)*.31);
      float openAir = smoothstep(.10, .85, length(localPoint.xz) / radius);
      float snow = smoothstep(.12, .53, diffuseColor.g);
      vec3 ambient = winter ? SKYGLOW : vec3(.18,.208,.32);
      vec3 skyFill = ambient * (.24 + .61 * skyAccess) * mix(.6, 1., openAir);
      #ifdef USE_AOMAP
        // Reuse Three's occlusion for indirect sky light only.
        skyFill *= ambientOcclusion;
      #endif
      vec3 lit = outgoingLight + albedo * skyFill;
      float bounce = exp(-max(0., point.y)*1.35);
      lit += albedo * ambient * bounce * 1.15;
      if (winter) {
        float glancing = pow(1. - abs(dot(n, normalize(cameraPosition-point))), 2.);
        float edge = snow * glancing;
        lit += SKYGLOW * openAir * (edge*.39 + .06 * skyAccess);
        vec3 warm = lanternLight(point,n) * (1. + 2.5 * edge);
        lit += warm * albedo;
        lit = toLight(atmosphere(toDisplay(lit), point-cameraPosition));
      }
      outgoingLight = lit;` : `
      float radius = max(.015, (.98 - localPoint.y)*.31);
      float openAir = smoothstep(.10, .85, length(localPoint.xz) / radius);
      #ifdef USE_AOMAP
        albedo *= ambientOcclusion;
      #endif
      ${mode === "colour" ? "outgoingLight = sqrt(albedo);" :
        mode === "normal" ? "outgoingLight = n * .5 + .5;" :
        "outgoingLight = forestLight(point, n, albedo, openAir);"}`}
      #include <opaque_fragment>
    `)
  }
}
