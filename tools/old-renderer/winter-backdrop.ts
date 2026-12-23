import {
  DepthTexture, GLSL3, HalfFloatType, Matrix4, Mesh, type Object3D, type PerspectiveCamera,
  PlaneGeometry, RawShaderMaterial, type Scene, WebGLRenderTarget, type WebGLRenderer,
} from "three"

/** The moonlit forest, rocks and sky as seen from one stationary camera. */
export class WinterBackdrop {
  #target: WebGLRenderTarget
  #screen: Mesh
  #view = new Matrix4()
  #projection = new Matrix4()
  #ready = false
  #objects: Object3D[]
  #ground: Mesh
  #pass: { value: number }

  constructor(samples: number, objects: Object3D[], ground: Mesh) {
    this.#objects = objects
    this.#ground = ground
    this.#pass = (ground.material as RawShaderMaterial).uniforms.uGroundPass!
    const target = this.#target = new WebGLRenderTarget(1, 1, {
      type: HalfFloatType, samples, depthTexture: new DepthTexture(1, 1),
    })
    const screen = this.#screen = new Mesh(new PlaneGeometry(2, 2), new RawShaderMaterial({
      glslVersion: GLSL3,
      uniforms: { colour: { value: target.texture }, depth: { value: target.depthTexture } },
      vertexShader: `in vec3 position;
        void main() { gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `precision highp float;
        uniform sampler2D colour;
        uniform highp sampler2D depth;
        out vec4 pixel;
        void main() {
          ivec2 at = ivec2(gl_FragCoord.xy);
          pixel = texelFetch(colour, at, 0);
          gl_FragDepth = texelFetch(depth, at, 0).r;
        }`,
    }))
    screen.frustumCulled = false
    screen.renderOrder = -1
    screen.visible = false
  }

  invalidate() {
    this.#ready = false
    this.#view.identity()
  }

  draw(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, drawScene: () => void) {
    // A moving camera never pays for a capture. The mirror always renders live.
    if (!this.#view.equals(camera.matrixWorld) || !this.#projection.equals(camera.projectionMatrix)) {
      this.#view.copy(camera.matrixWorld)
      this.#projection.copy(camera.projectionMatrix)
      this.#ready = false
      return drawScene()
    }
    if (!this.#ready) {
      const { width, height } = renderer.domElement
      this.#target.setSize(width, height)
      const hidden = scene.children.filter(child => child.visible && child !== this.#ground && !("isLight" in child) && !this.#objects.includes(child))
      for (const child of hidden) child.visible = false
      try {
        this.#pass.value = 1
        renderer.setRenderTarget(this.#target)
        renderer.render(scene, camera)
      } finally {
        this.#pass.value = 0
        for (const child of hidden) child.visible = true
      }
      if (!this.#screen.parent) scene.add(this.#screen)
      this.#ready = true
    }
    for (const child of this.#objects) child.visible = false
    this.#screen.visible = true
    try {
      this.#pass.value = 2
      drawScene()
    } finally {
      this.#pass.value = 0
      this.#screen.visible = false
      for (const child of this.#objects) child.visible = true
    }
  }
}
