// PROTOTYPE. All drawing happens here, off the main thread. The page only posts key presses, releases and camera moves.
import { build, MAX, LIFE } from './scene.js';
const now = () => performance.timeOrigin + performance.now(), open = new Map(), cam = { yaw: .55, pitch: .62, dist: 11.5 }, sm = { ...cam };
let T0, v, s, slot = 0, energy = 0, W, H, last = 0, fr = [], cpu = [], bench = false;
const down = (id, n, t) => { const i = slot++ % MAX * 4; s.inst.set([(n - 21) / 87, t, -1, slot * .618034 % 1], i); s.press[n - 21] = 1; open.set(id, [i, n]); energy = Math.min(1, energy + .10); v.touch('aStem'); v.touch('aPress'); };
const up = (id, t) => { const h = open.get(id); if (!h) return; open.delete(id); s.inst[h[0] + 2] = t; if (![...open.values()].some(x => x[1] === h[1])) s.press[h[1] - 21] = 0; v.touch('aStem'); v.touch('aPress'); };
function view() {
  if (sm.dist < 2.6) return [[0, 1.78, 1.12], [0, .74, -1.5], true]; // first person
  const c = Math.cos(sm.pitch), d = sm.dist; return [[Math.sin(sm.yaw) * c * d, .7 + Math.sin(sm.pitch) * d, Math.cos(sm.yaw) * c * d], [0, .7, -.8], false];
}
const pct = (a, p) => { a = [...a].sort((x, y) => x - y); return a.length ? +a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(3) : null; };
function frame() {
  if (!bench) {
    const t = (now() - T0) / 1e3, dt = Math.min(.1, t - last); last = t; for (const k in sm) sm[k] += (cam[k] - sm[k]) * (1 - Math.exp(-dt * 9)); energy *= Math.exp(-dt * .8);
    const a = performance.now(); v.render(t, energy, ...view()); cpu.push(performance.now() - a); fr.push(dt * 1e3);
    if (fr.length >= 60) { postMessage({ stat: { fps: 6e4 / fr.reduce((a, b) => a + b), worst: pct(fr, .99), cpu: pct(cpu, .99), calls: v.calls(), w: W, h: H } }); fr = []; cpu = []; }
  }
  requestAnimationFrame(frame);
}
// Scripted stress passage on its own clock: 20 keys held plus about 60 quick taps a second, so about 200 visible stems.
function stress() {
  let t = 0, nt = 0, seed = 3, id = 0, re = 0; const q = [], rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; s.inst.fill(-1e4); open.clear();
  return dt => {
    t += dt;
    if (t >= re) { for (let i = 0; i < 20; i++) { up('h' + i, t); down('h' + i, 24 + Math.floor(i * 4.1), t); } re = t + 4; }
    while (nt < t) { const k = 'x' + id++; down(k, 21 + Math.floor(rnd() * 88), nt); q.push([nt + .12, k]); nt += 1 / 60; }
    while (q.length && q[0][0] <= t) { const [e, k] = q.shift(); up(k, e); }
    energy = .8; return t;
  };
}
async function runBench({ frames, angle }) {
  bench = true; const gl = v.gl, ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  Object.assign(sm, angle); Object.assign(cam, angle); const step = stress(), out = {}; let t = 0;
  for (let i = 0; i < 480; i++) { t = step(1 / 120); if (i % 4 === 0) v.render(t, energy, ...view()); }
  out.visible = 0; for (let i = 0; i < MAX; i++) if (s.inst[i * 4 + 1] > -9e3 && (s.inst[i * 4 + 2] < 0 || t - s.inst[i * 4 + 2] < LIFE)) out.visible++; out.held = [...open.keys()].filter(k => k[0] === 'h').length;
  const mark = [performance.now()], lap = n => { mark.push(performance.now()); (out.laps ??= {})[n] = Math.round(mark.at(-1) - mark.at(-2)); };
  // Real frames, as fast as the browser will present them (needs the uncapped flags in measure.mjs).
  const c = [], iv = []; let prev = 0; await new Promise(ok => { const f = () => { const b = performance.now(); if (prev) iv.push(b - prev); prev = b; t = step(1 / 240); v.render(t, energy, ...view()); c.push(performance.now() - b); c.length < frames ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f); });
  out.fps = Math.round(1000 * iv.length / iv.reduce((x, y) => x + y)); out.frameP99 = pct(iv, .99); out.cpuMedian = pct(c, .5); out.cpuP95 = pct(c, .95); out.cpuP99 = pct(c, .99);
  lap('frames');
  if (ext) {
    const g = [];
    for (let b = 0; b < 12; b++) {
      const qs = []; for (let i = 0; i < 40; i++) { t = step(1 / 240); const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); v.render(t, energy, ...view()); gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); } gl.flush();
      for (const q of qs) { while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) await new Promise(r => setTimeout(r, 1)); g.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
    }
    out.gpuMedian = pct(g, .5); out.gpuP95 = pct(g, .95); out.gpuP99 = pct(g, .99);
  }
  lap('gpu'); const d = gl.getExtension('WEBGL_debug_renderer_info'); out.gpu = d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : ''; out.calls = v.calls(); out.size = [gl.drawingBufferWidth, gl.drawingBufferHeight]; out.error = gl.getError();
  T0 = now() - t * 1e3; last = t; for (const k of [...open.keys()]) up(k, t); bench = false; return out;
}
onmessage = async ({ data: m }) => {
  if (m.init) { const lib = m.lib === 'ogl' ? await import('./ogl-view.js') : await import('./three-view.js'); s = build(m); v = lib.create(m.init, s, m); W = m.w; H = m.h; v.size(W, H); T0 = now(); frame(); postMessage({ ready: true }); }
  else if (m.size) { [W, H] = m.size; v.size(W, H); } else if (m.down) down(m.down, m.n, (m.t - T0) / 1e3); else if (m.up) up(m.up, (m.t - T0) / 1e3);
  else if (m.cam) Object.assign(cam, m.cam); else if (m.snap) { Object.assign(cam, m.snap); Object.assign(sm, m.snap); } else if (m.bench) postMessage({ bench: await runBench(m.bench) });
};
