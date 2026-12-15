// PROTOTYPE - throwaway. npm install, then npm start, then open http://localhost:4174
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path'; import { build } from 'esbuild';
const dir = import.meta.dirname, types = { '.html': 'text/html', '.js': 'text/javascript' };
export async function start(port = 4174) {
  await build({ entryPoints: [dir + '/worker.js'], bundle: true, splitting: true, minify: true, format: 'esm', outdir: dir + '/dist', logLevel: 'error' });
  const s = http.createServer(async (q, r) => {
    const p = new URL(q.url, 'http://x').pathname, f = path.join(dir, p === '/' ? 'index.html' : p), h = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cache-Control': 'no-store' };
    try { if (!f.startsWith(dir + path.sep) || !types[path.extname(f)]) throw 0; const b = await readFile(f); r.writeHead(200, { ...h, 'Content-Type': types[path.extname(f)] }); r.end(b); } catch { r.writeHead(404, h); r.end(); }
  });
  await new Promise(a => s.listen(port, '127.0.0.1', a)); return s;
}
if (process.argv[1] === import.meta.filename) { await start(); console.log('Open http://localhost:4174'); }
