// Tiny static file server for checking the production build from a sub-folder (like GitHub Pages).
// usage: node tests/serve-static.mjs <dir> <mount-prefix e.g. /suite/apps/penguin/> <port>
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const [dirArg, prefix = '/', port = '49590'] = process.argv.slice(2);
const dir = path.resolve(dirArg);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.onnx': 'application/octet-stream' };
http
  .createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/suite/' || u.pathname === '/suite') {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end('<title>Penguin Suite hub (test stub)</title><h1>hub</h1>');
    }
    if (!u.pathname.startsWith(prefix)) { res.writeHead(404); return res.end('not found'); }
    let rel = decodeURIComponent(u.pathname.slice(prefix.length)) || 'index.html';
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.join(dir, rel);
    if (!file.startsWith(path.resolve(dir)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    const stat = fs.statSync(file);
    const type = types[path.extname(file)] || 'application/octet-stream';
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (range) {
      const start = range[1] ? +range[1] : 0;
      const end = range[2] ? +range[2] : stat.size - 1;
      res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${start}-${end}/${stat.size}`, 'accept-ranges': 'bytes', 'content-length': end - start + 1 });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'content-type': type, 'content-length': stat.size, 'accept-ranges': 'bytes' });
    fs.createReadStream(file).pipe(res);
  })
  .listen(+port, '0.0.0.0', () => console.log(`serving ${dir} at ${prefix} on :${port}`));
