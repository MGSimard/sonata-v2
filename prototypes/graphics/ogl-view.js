import { Renderer, Camera, Transform, Program, Mesh, Geometry, Texture } from 'ogl';
export function create(canvas, s, { aa }) {
  const r = new Renderer({ canvas, dpr: 1, antialias: aa, webgl: 2, powerPreference: 'high-performance' }), gl = r.gl, scene = new Transform(), cam = new Camera(gl, { fov: 50, near: .05, far: 120 });
  gl.clearColor(13 / 255, 9 / 255, 25 / 255, 1);
  const tex = new Texture(gl, { image: s.noise.data, width: s.noise.size, height: s.noise.size, wrapS: gl.REPEAT, wrapT: gl.REPEAT, generateMipmaps: true, minFilter: gl.LINEAR_MIPMAP_LINEAR, magFilter: gl.LINEAR, flipY: false });
  const u = { uTime: { value: 0 }, uEnergy: { value: 0 }, uNoise: { value: tex } }, live = {}; let pill, calls = 0;
  s.meshes.forEach((m, i) => {
    const at = {};
    for (const [k, a] of Object.entries(m.geo)) at[k] = k === 'index' ? { data: new Uint16Array(a) } : { size: a.size, data: a.data, ...(a.inst ? { instanced: 1, usage: gl.DYNAMIC_DRAW } : {}) };
    const g = new Geometry(gl, at); for (const k in m.geo) if (m.geo[k].inst) (live[k] ??= []).push(g.attributes[k]);
    const own = Object.fromEntries(Object.entries(m.uniforms ?? {}).map(([k, v]) => [k, { value: v }]));
    const p = new Program(gl, { vertex: m.vert, fragment: m.frag, uniforms: { ...u, ...own }, cullFace: false, transparent: !!m.blend, depthWrite: !m.blend }); if (m.blend) p.setBlendFunc(gl.ONE, gl.ONE);
    const o = new Mesh(gl, { geometry: g, program: p, frustumCulled: false, renderOrder: i }); if (m.pos) o.position.set(...m.pos); o.setParent(scene); calls++; if (m.name === 'pill') pill = o;
  });
  return {
    gl, calls: () => calls,
    size(w, h) { r.setSize(w, h); cam.perspective({ aspect: w / h }); },
    touch(k) { for (const a of live[k]) a.needsUpdate = true; },
    render(t, e, eye, at, first) { u.uTime.value = t; u.uEnergy.value = e; pill.visible = !first; cam.position.set(...eye); cam.lookAt(at); r.render({ scene, camera: cam }); }
  };
}
