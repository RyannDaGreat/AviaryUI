// Tiny static server that serves ./dist under a sub-folder, to prove the build works away from the web root.
// Usage: node tests/serve.mjs [prefix]   (default prefix /suite/apps/penguin-graph-3d/)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT || 49610);
const prefix = process.argv[2] || '/suite/apps/penguin-graph-3d/';
const root = path.resolve('dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const hits = [];

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  hits.push(url.pathname);
  if (url.pathname === '/__hits') { res.end(JSON.stringify(hits)); return; }
  if (url.pathname === '/suite/' || url.pathname === '/') {
    res.setHeader('content-type', 'text/html');
    res.end('<!doctype html><title>Penguin Suite hub</title><h1>Penguin Suite hub</h1>');
    return;
  }
  if (!url.pathname.startsWith(prefix)) { res.statusCode = 404; res.end('not found'); return; }
  let rel = url.pathname.slice(prefix.length) || 'index.html';
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(root, rel);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; res.end('not found'); return; }
  res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
}).listen(PORT, '0.0.0.0', () => console.log('serving dist at http://0.0.0.0:' + PORT + prefix));
