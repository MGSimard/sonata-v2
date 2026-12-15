// PROTOTYPE - throwaway. node measure.mjs <chrome|firefox|edge> [query] [--headless] [--keys N]
// Presses T in a separate, blank-profile browser and times the sound arriving at the Windows mixer.
import { spawn } from 'node:child_process'; import { mkdtemp, rm, writeFile } from 'node:fs/promises'; import os from 'node:os'; import path from 'node:path'; import { start } from './serve.mjs';
const [name, query = ''] = process.argv.slice(2).filter(a => !a.startsWith('--')), headless = process.argv.includes('--headless'), dist = process.argv.includes('--distortion');
const opt = k => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3), sink = opt('sink'), flags = opt('flags')?.split(' ') ?? [];
const N = 60, port = 4180, url = `http://localhost:${port}/?${query}`, sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await start(port), prof = await mkdtemp(path.join(os.tmpdir(), 'sonata-proto-'));
const PF = process.env.ProgramFiles, exe = { chrome: PF + '/Google/Chrome/Application/chrome.exe', edge: process.env['ProgramFiles(x86)'] + '/Microsoft/Edge/Application/msedge.exe', firefox: PF + '/Mozilla Firefox/firefox.exe' }[name];
const ff = name === 'firefox', dp = 20000 + Math.floor(Math.random() * 20000);
if (ff) await writeFile(path.join(prof, 'user.js'), 'user_pref("media.autoplay.default",0);user_pref("browser.shell.checkDefaultBrowser",false);user_pref("datareporting.policy.dataSubmissionEnabled",false);user_pref("toolkit.telemetry.enabled",false);user_pref("browser.aboutwelcome.enabled",false);');
const br = spawn(exe, ff ? ['--profile', prof, '--no-remote', `--remote-debugging-port=${dp}`, ...(headless ? ['--headless'] : []), 'about:blank'] : [`--user-data-dir=${prof}`, `--remote-debugging-port=${dp}`, '--no-first-run', '--no-default-browser-check', '--window-size=900,700', ...flags, ...(headless ? ['--headless=new'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let err = ''; br.stderr.on('data', d => err += d);
let rec;
try {
  let ws, id = 0; const wait = new Map();
  const open = async u => { for (let i = 0; ; i++) { try { const w = new WebSocket(u); await new Promise((a, b) => { w.onopen = a; w.onerror = b; }); return w; } catch (e) { if (i > 40) throw Error('cannot connect ' + u + ' ' + err.slice(-400)); await sleep(250); } } };
  if (ff) ws = await open(`ws://127.0.0.1:${dp}/session`);
  else { let t; for (let i = 0; !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${dp}/json`)).json()).find(x => x.type === 'page'); } catch { if (i > 40) throw Error(err.slice(-400)); } if (!t) await sleep(250); } ws = await open(t.webSocketDebuggerUrl); }
  ws.onmessage = m => { const d = JSON.parse(m.data), w = wait.get(d.id); if (w) { wait.delete(d.id); d.error ? w[1](Error(JSON.stringify(d))) : w[0](d.result); } };
  const send = (method, params = {}) => new Promise((a, b) => { wait.set(++id, [a, b]); ws.send(JSON.stringify({ id, method, params })); });
  let ev, down, up;
  if (ff) {
    const v = await send('session.new', { capabilities: {} }); console.log('Firefox', v.capabilities.browserVersion); const ctx = (await send('browsingContext.getTree')).contexts[0].context;
    await send('browsingContext.navigate', { context: ctx, url, wait: 'complete' });
    ev = async x => { const r = await send('script.evaluate', { expression: `(async()=>JSON.stringify(await (${x})))()`, target: { context: ctx }, awaitPromise: true, userActivation: true }); if (r.type !== 'success') throw Error(JSON.stringify(r.exceptionDetails.text)); return r.result.value === undefined ? undefined : JSON.parse(r.result.value); };
    const act = a => send('input.performActions', { context: ctx, actions: [{ type: 'key', id: 'k', actions: [a] }] }); down = () => act({ type: 'keyDown', value: 't' }); up = () => act({ type: 'keyUp', value: 't' });
  } else {
    const product = (await send('Browser.getVersion')).product; console.log(product); if (!product.startsWith(name === 'edge' ? 'Edg' : 'Chrome') && !product.startsWith('Headless')) throw Error('wrong browser: ' + product); var quit = () => send('Browser.close').catch(() => {}); await send('Page.enable'); await send('Emulation.setFocusEmulationEnabled', { enabled: true }); if (sink) await send('Browser.grantPermissions', { permissions: ['audioCapture', 'speakerSelection'] }); await send('Page.navigate', { url }); await sleep(800);
    ev = async x => { const r = await send('Runtime.evaluate', { expression: `(async()=>JSON.stringify(await (${x})))()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails.exception)); return r.result.value === undefined ? undefined : JSON.parse(r.result.value); };
    const k = t => send('Input.dispatchKeyEvent', { type: t, key: 't', code: 'KeyT', windowsVirtualKeyCode: 84, ...(t === 'keyDown' ? { text: 't' } : {}) }); down = () => k('keyDown'); up = () => k('keyUp');
  }
  for (let i = 0; !(await ev('!!window.loaded')); i++) { if (i > 50) throw Error('page did not load'); await sleep(200); }
  if (dist) console.log(JSON.stringify(await ev('bench.distortion()'), null, 1));
  else {
    console.log('setup', JSON.stringify(await ev('bench.begin()'))); if (sink) console.log('output:', await ev(`bench.sink(${JSON.stringify(sink)})`)); const c1 = await ev('bench.clock()');
    rec = spawn('./loopback.exe', sink ? [sink] : [], { cwd: import.meta.dirname }); let out = ''; rec.stdout.on('data', d => out += d); while (!out.includes('READY')) await sleep(50); await sleep(400);
    for (let i = 0; i < N; i++) { await down(); await sleep(60); await up(); await sleep(140 + Math.random() * 60); }
    await sleep(400); const end = new Promise(r => rec.on('exit', r)); rec.stdin.write('\n'); await end;
    const c2 = await ev('bench.clock()'), log = await ev('bench.log'), hits = out.match(/HITS ?(.*)/)[1].trim().split(' ').filter(Boolean).map(Number);
    const st = a => { a = [...a].sort((x, y) => x - y); return a.length ? `median ${a[a.length >> 1].toFixed(1)}  p95 ${a[Math.floor(a.length * .95)].toFixed(1)}  min ${a[0].toFixed(1)}  max ${a.at(-1).toFixed(1)}` : 'none'; };
    const off = c1[1], real = [], est = [], hnd = [], perf = [];
    for (const [ts, t, b, o] of log) { hnd.push(t - ts); est.push(t - ts + b + o); const q = ts + off, h = hits.find(x => x > q - 3 && x < q + 180); if (h) real.push(h - q); }
    console.log(`clock match ±${(c1[0] / 2).toFixed(2)} ms, drift ${(c2[1] - c1[1]).toFixed(2)} ms | keys ${log.length}, heard ${real.length}, hits ${hits.length} | ${out.match(/TONE.*/)[0]} ${out.match(/LOUDEST.*/)[0]}`);
    console.log('event to handler          ', st(hnd)); console.log('browser-reported estimate ', st(est)); console.log('MEASURED at Windows mixer ', st(real)); console.log('reported base/output', log.at(-1)?.slice(2).map(x => x.toFixed(1)).join(' / '));
  }
} catch (e) { console.log('FAILED', e.message); process.exitCode = 1; }
finally { rec?.kill(); if (typeof quit === 'function') { quit(); await sleep(800); } if (br.pid) spawn('taskkill', ['/pid', br.pid, '/T', '/F'], { stdio: 'ignore' }); await sleep(1200); server.close(); server.closeAllConnections(); await rm(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {}); process.exit(); }
