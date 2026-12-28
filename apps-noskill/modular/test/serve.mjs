// Static server for the BUILT app (dist/) under a sub-folder, to prove it works when served from a subpath.
// usage: node test/serve.mjs [port=49540] [prefix=/apps/penguin/]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const port = +(process.argv[2] || 49540);
const prefix = process.argv[3] || '/apps/penguin/';
const root = path.resolve(new URL('../dist', import.meta.url).pathname);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.wav': 'audio/wav' };

http.createServer((req, res) => {
  let url = decodeURIComponent(req.url.split('?')[0]);
  if (!url.startsWith(prefix)) {
    res.writeHead(404); res.end('not found (app lives under ' + prefix + ')'); return;
  }
  let rel = url.slice(prefix.length) || 'index.html';
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(root, rel);
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); res.end('404'); return; }
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(port, '0.0.0.0', () => console.log(`serving dist at http://0.0.0.0:${port}${prefix}`));
