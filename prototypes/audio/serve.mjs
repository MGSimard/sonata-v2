// PROTOTYPE - throwaway. Run: node serve.mjs   then open http://localhost:4173
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.flac': 'audio/flac' };
export const start = (port = 4173) => new Promise(ok => { const s = http.createServer(async (q, r) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  // Isolation headers give the page finer clocks for measuring.
  const h = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cache-Control': 'no-store' };
  if (p === '/clock') { r.writeHead(200, h); return r.end(String(Number(process.hrtime.bigint()) / 1e6)); }
  const f = path.join(dir, p === '/' ? 'index.html' : p);
  if (!f.startsWith(dir + path.sep) || !types[path.extname(f)]) { r.writeHead(404, h); return r.end(); }
  try { const b = await readFile(f); r.writeHead(200, { ...h, 'Content-Type': types[path.extname(f)] }); r.end(b); } catch { r.writeHead(404, h); r.end(); }
}); s.listen(port, '127.0.0.1', () => ok(s)); });
if (process.argv[1] === fileURLToPath(import.meta.url)) { await start(); console.log('Open http://localhost:4173'); }
