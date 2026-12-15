import { WebGLRenderer, Scene, PerspectiveCamera, Mesh, BufferGeometry, InstancedBufferGeometry, BufferAttribute, InstancedBufferAttribute, RawShaderMaterial, GLSL3, DataTexture, RepeatWrapping, LinearFilter, LinearMipmapLinearFilter, CustomBlending, OneFactor, AddEquation, DoubleSide, NoBlending } from 'three';
export function create(canvas, s, { aa }) {
  const r = new WebGLRenderer({ canvas, antialias: aa, powerPreference: 'high-performance' }), scene = new Scene(), cam = new PerspectiveCamera(50, 1, .05, 120);
  r.setClearColor(0x0d0919, 1);
  const tex = new DataTexture(s.noise.data, s.noise.size, s.noise.size); tex.wrapS = tex.wrapT = RepeatWrapping; tex.magFilter = LinearFilter; tex.minFilter = LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
  const u = { uTime: { value: 0 }, uEnergy: { value: 0 }, uNoise: { value: tex } }, live = {}; let pill;
  s.meshes.forEach((m, i) => {
    const g = m.count ? new InstancedBufferGeometry() : new BufferGeometry();
    for (const [k, a] of Object.entries(m.geo)) if (k === 'index') g.setIndex(a); else { const b = new (a.inst ? InstancedBufferAttribute : BufferAttribute)(a.data, a.size); g.setAttribute(k, b); if (a.inst) (live[k] ??= []).push(b); }
    if (m.count) g.instanceCount = m.count;
    const own = Object.fromEntries(Object.entries(m.uniforms ?? {}).map(([k, v]) => [k, { value: v }])), strip = x => x.replace('#version 300 es\n', '');
    const mat = new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: strip(m.vert), fragmentShader: strip(m.frag), uniforms: { ...u, ...own }, side: DoubleSide, ...(m.blend ? { transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor } : { blending: NoBlending }) });
    const o = new Mesh(g, mat); if (m.pos) o.position.set(...m.pos); o.frustumCulled = false; o.renderOrder = i; scene.add(o); if (m.name === 'pill') pill = o;
  });
  return {
    gl: r.getContext(), calls: () => r.info.render.calls,
    size(w, h) { r.setPixelRatio(1); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); },
    touch(k) { for (const b of live[k]) b.needsUpdate = true; },
    render(t, e, eye, at, first) { u.uTime.value = t; u.uEnergy.value = e; pill.visible = !first; cam.position.set(...eye); cam.lookAt(...at); r.render(scene, cam); }
  };
}
