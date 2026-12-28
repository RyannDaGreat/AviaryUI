/**
 * A minimal static file handler for the built site (docs/), shared by the hub's dev server and the preview script.
 * No dependencies, so it runs from any folder.
 */
import fs from 'node:fs';
import path from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream',
};

/**
 * Query. The file a URL path names under root: the path itself, or its index.html for a folder. null when there is none
 * or when the path leaves root.
 *
 * @param {string} root - Absolute folder to serve
 * @param {string} urlPath - Request path, e.g. "/beats/" or "/previews/beats.png?x=1"
 * @returns {string|null} Absolute file path
 *
 * @example resolveFile('/site/docs', '/beats/')  // '/site/docs/beats/index.html' (when it exists)
 * @example resolveFile('/site/docs', '/../etc/passwd')  // null
 */
export function resolveFile(root, urlPath) {
  const decoded = decodeURIComponent(urlPath.split(/[?#]/)[0]);
  const file = path.join(root, decoded);
  if (file !== root && !file.startsWith(root + path.sep)) return null;
  if (!fs.existsSync(file)) return null;
  const stat = fs.statSync(file);
  if (stat.isFile()) return file;
  const index = path.join(file, 'index.html');
  return stat.isDirectory() && fs.existsSync(index) ? index : null;
}

/**
 * Command. A connect/node request handler that serves files under root. A folder without a trailing slash redirects
 * to one, so the apps' relative paths ('./assets/…') resolve. A path it owns but cannot find answers 404 (never a
 * fallback page, so a missing previews.json reads as missing); a path it does not own goes to next().
 *
 * @param {string} root - Absolute folder to serve
 * @param {(path: string) => boolean} [owns] - Which request paths belong to this handler (default: all)
 * @returns {(request, response, next?: Function) => void}
 *
 * @example http.createServer(staticHandler('/site/docs')).listen(0)
 */
export function staticHandler(root, owns = () => true) {
  return (request, response, next) => {
    const urlPath = request.url.split(/[?#]/)[0];
    if (!owns(urlPath)) return next();
    const file = resolveFile(root, urlPath);
    if (!file) {
      response.writeHead(404, {'Content-Type': 'text/plain'});
      return response.end(`Not found: ${urlPath}`);
    }
    if (file.endsWith('index.html') && !urlPath.endsWith('/') && !urlPath.endsWith('.html')) {
      response.writeHead(301, {Location: urlPath + '/'});
      return response.end();
    }
    response.writeHead(200, {'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store'});
    fs.createReadStream(file).pipe(response);
  };
}
