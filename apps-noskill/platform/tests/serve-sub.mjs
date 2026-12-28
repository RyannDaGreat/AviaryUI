// Serves dist/ under a nested sub-folder to prove the build works from any path.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve('dist'); const prefix = '/a/b/penguin/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
http.createServer((req, res) => {
  let u = decodeURIComponent(req.url.split('?')[0]);
  if (!u.startsWith(prefix)) { res.writeHead(404); res.end('not found'); return; }
  if (u.endsWith('/')) u += 'index.html'; const f = path.join(root, u.slice(prefix.length));
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end('nf'); } else { res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); res.end(d); } });
}).listen(49553, '0.0.0.0', () => console.log('listening'));
