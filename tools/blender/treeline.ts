import * as T from "three"
import { AIR, NIGHT } from "../../src/graphics/winter-place"
import { updateImpostors, type Stand } from "../../src/graphics/spruces"

// Project a planting onto two octagons from the piano. Adjacent tiles share
// the same rays at the corners. The two radii retain parallax when orbiting.
export function treeline(renderer: T.WebGLRenderer, sky: T.Texture, cards: T.InstancedMesh<T.PlaneGeometry,T.ShaderMaterial>) {
  const sides = 8, half = Math.tan(Math.PI/sides)
  const radii = [49,63]
  const bottom = -.08, top = .66, eye = 1.52
  const size = 640
  // One multisampled tile at a time. Retain only the resolved colour atlas.
  const target = new T.WebGLRenderTarget(4*size,4*size,{depthBuffer:false})
  renderer.initRenderTarget(target)
  const positions: number[]=[], uv: number[]=[], indices: number[]=[]
  const camera = new T.PerspectiveCamera()
  camera.position.set(0,eye,0)
  camera.projectionMatrix.makePerspective(-half,half,top,bottom,1,100)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  for (const [layer,r] of radii.entries()) for (let side=0;side<sides;side++) {
    const tile = layer*sides+side, start = tile*4
    for (const [x,y] of [[0,0],[1,0],[0,1],[1,1]] as const) {
      const vertex = new T.Vector3((x*2-1)*half*r,eye+(y?top:bottom)*r,-r)
      vertex.applyAxisAngle(T.Object3D.DEFAULT_UP,side*2*Math.PI/sides)
      positions.push(...vertex.toArray())
      uv.push((tile%4*size+.5+x*(size-1))/(4*size),(Math.floor(tile/4)*size+.5+y*(size-1))/(4*size))
    }
    indices.push(start,start+1,start+2,start+2,start+1,start+3)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute("position",new T.Float32BufferAttribute(positions,3))
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  const mat = new T.ShaderMaterial({
    uniforms:{strip:{value:target.texture},environment:{value:sky}},
    alphaToCoverage:true,
    vertexShader:`
      varying vec2 tile;
      varying vec3 point;
      void main(){
        tile=uv;
        point=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:NIGHT+AIR+`
      uniform sampler2D strip;
      varying vec2 tile;
      varying vec3 point;
      void main(){
        vec4 c=texture2D(strip,tile);
        if(c.a < .28) discard;
        gl_FragColor=vec4(atmosphere(c.rgb/max(.65,c.a),point-cameraPosition),smoothstep(.28,.75,c.a));
      }`
  })
  const mesh = new T.Mesh(geo,mat)
  const scene = new T.Scene()
  // Share the individual impostor atlas. Bake the fixed night lights and
  // apply atmospheric perspective at display time from the active camera.
  const capture = new T.ShaderMaterial({
    uniforms:cards.material.uniforms,vertexShader:cards.material.vertexShader,
    fragmentShader:cards.material.fragmentShader,defines:{TREELINE:1},alphaToCoverage:true,
  })
  function bake(stands: Stand[]) {
    mesh.visible = !!stands.length
    if (!mesh.visible) return
    const scratch = new T.WebGLRenderTarget(size,size,{samples:4,resolveDepthBuffer:false})
    const previous = renderer.getRenderTarget()
    const color = renderer.getClearColor(new T.Color()), alpha=renderer.getClearAlpha()
    const parent=cards.parent, original=cards.material
    scene.add(cards)
    cards.material=capture
    renderer.setClearColor(0,0)
    try {
      for (let layer=0;layer<2;layer++) {
        updateImpostors(cards,stands.filter(s=>Number(Math.hypot(s.x,s.z)>=59)===layer))
        for(let side=0;side<sides;side++){
          const tile=layer*sides+side
          camera.rotation.y=side*2*Math.PI/sides
          renderer.setRenderTarget(scratch)
          renderer.render(scene,camera)
          renderer.setRenderTarget(null)
          renderer.copyTextureToTexture(scratch.texture,target.texture,null,new T.Vector2(tile%4*size,Math.floor(tile/4)*size))
        }
      }
    } finally {
      renderer.setRenderTarget(previous)
      scratch.dispose()
      renderer.setClearColor(color,alpha)
      cards.material=original
      cards.removeFromParent()
      parent?.add(cards)
    }
  }
  return {mesh,bake}
}
