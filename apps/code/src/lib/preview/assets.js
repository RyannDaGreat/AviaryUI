/*
 * Workspace files as web resources: MIME types, base64, data: URLs and the pseudo-origin the preview page lives on.
 * Shared by the preview document builder and the Markdown renderer. All functions here are pure.
 */
import {resolve} from "../paths.js";

/** The preview page's pseudo-origin. The .invalid top-level domain is reserved (RFC 2606): it never resolves, so a URL we
 *  fail to rewrite fails fast instead of reaching the network or the app's own server. */
export const WORKSPACE_ORIGIN = "https://workspace.invalid";

const MIME_TYPES = {
  html: "text/html", htm: "text/html", css: "text/css", js: "text/javascript", mjs: "text/javascript", cjs: "text/javascript",
  json: "application/json", map: "application/json", webmanifest: "application/manifest+json", txt: "text/plain", md: "text/markdown",
  csv: "text/csv", tsv: "text/tab-separated-values", xml: "application/xml", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg",
  jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", ico: "image/x-icon", bmp: "image/bmp",
  woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg",
  oga: "audio/ogg", m4a: "audio/mp4", flac: "audio/flac", mp4: "video/mp4", webm: "video/webm", ogv: "video/ogg", mov: "video/quicktime",
  wasm: "application/wasm", pdf: "application/pdf", glsl: "text/plain", vert: "text/plain", frag: "text/plain", py: "text/x-python",
};
const BASE64_CHUNK = 0x8000;  // String.fromCharCode.apply takes one argument per byte; engines cap argument counts near 65536
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * Pure function. The MIME type for a file name, from its extension.
 *
 * @param {string} path
 * @returns {string}
 *
 * @example mimeType("/img/logo.SVG") // "image/svg+xml"
 * @example mimeType("/main.js") // "text/javascript"
 * @example mimeType("/blob.bin") // "application/octet-stream"
 */
export function mimeType(path) {
  const name = path.slice(path.lastIndexOf("/") + 1), dot = name.lastIndexOf(".");
  return (dot > 0 && MIME_TYPES[name.slice(dot + 1).toLowerCase()]) || "application/octet-stream";
}

/**
 * Pure function. Standard base64 of bytes.
 *
 * @param {Uint8Array} bytes
 * @returns {string}
 *
 * @example toBase64(new TextEncoder().encode("hi!")) // "aGkh"
 */
export function toBase64(bytes) {
  let binary = "";
  for (let at = 0; at < bytes.length; at += BASE64_CHUNK) binary += String.fromCharCode.apply(null, bytes.subarray(at, at + BASE64_CHUNK));
  return btoa(binary);
}

/**
 * Pure function. A file's content as bytes (text is UTF-8 encoded).
 *
 * @param {string | Uint8Array} data
 * @returns {Uint8Array}
 *
 * @example fileBytes("é") // Uint8Array [195, 169]
 */
export function fileBytes(data) {
  return typeof data === "string" ? encoder.encode(data) : data;
}

/**
 * Pure function. A file's content as text (bytes are decoded as UTF-8); undefined stays undefined.
 *
 * @param {string | Uint8Array | undefined} data
 * @returns {string | undefined}
 *
 * @example fileText(new Uint8Array([104, 105])) // "hi"
 * @example fileText("body {}") // "body {}"
 */
export function fileText(data) {
  return data === undefined || typeof data === "string" ? data : decoder.decode(data);
}

/**
 * Pure function. A data: URL holding a file. `name` (the workspace path) is added as a MIME parameter so error messages and
 * stack traces can name the file instead of printing the whole URL.
 *
 * @param {string | Uint8Array} data - File content
 * @param {string} type - MIME type
 * @param {string} [name] - Workspace path, kept in the URL as `;name=`
 * @returns {string}
 *
 * @example dataUrl("hi!", "text/plain") // "data:text/plain;base64,aGkh"
 * @example dataUrl("hi!", "text/javascript", "/a.js") // "data:text/javascript;name=%2Fa.js;base64,aGkh"
 */
export function dataUrl(data, type, name) {
  return `data:${type}${name ? `;name=${encodeURIComponent(name)}` : ""};base64,${toBase64(fileBytes(data))}`;
}

/**
 * Pure function. The pseudo-URL of a workspace path, each segment percent-encoded (quotes too, so it can sit inside any
 * JavaScript string literal or import map key unchanged).
 *
 * @param {string} path - Absolute workspace path
 * @returns {string}
 *
 * @example workspaceUrl("/lib/util.js") // "https://workspace.invalid/lib/util.js"
 * @example workspaceUrl("/my file's.js") // "https://workspace.invalid/my%20file%27s.js"
 */
export function workspaceUrl(path) {
  return WORKSPACE_ORIGIN + path.split("/").map(part => encodeURIComponent(part).replace(/'/g, "%27")).join("/");
}

/**
 * Pure function. Percent-decode a URL path; a malformed escape (a literal "%" in a file name) keeps the text as written.
 *
 * @example decodePath("my%20file.png") // "my file.png"
 * @example decodePath("100%.png") // "100%.png"
 */
function decodePath(path) {
  try { return decodeURIComponent(path); }
  catch (error) { if (error instanceof URIError) return path; throw error; }  // URIError = not an escape: the "%" is part of the name
}

/**
 * Pure function. Resolve a reference found in a page (href, src, url(), import specifier) to a workspace file. Returns null
 * for what is not a workspace file: fragments ("#top"), other schemes (https:, data:, blob:, mailto:) and
 * protocol-relative URLs. URLs on the workspace pseudo-origin resolve to their path.
 *
 * @param {string} fromDir - Directory the reference is relative to
 * @param {string} reference
 * @returns {{path: string, query: string, hash: string} | null}
 *
 * @example resolveReference("/css", "../img/a%20b.png?v=2#x") // {path: "/img/a b.png", query: "?v=2", hash: "#x"}
 * @example resolveReference("/", "https://workspace.invalid/data.json") // {path: "/data.json", query: "", hash: ""}
 * @example resolveReference("/", "https://example.com/a.png") // null
 * @example resolveReference("/", "#top") // null
 */
export function resolveReference(fromDir, reference) {
  let ref = reference.trim();
  if (!ref || ref.startsWith("#") || ref.startsWith("//")) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(ref)) {
    if (!ref.startsWith(WORKSPACE_ORIGIN + "/")) return null;
    ref = ref.slice(WORKSPACE_ORIGIN.length);
  }
  const hashAt = ref.indexOf("#"), hash = hashAt < 0 ? "" : ref.slice(hashAt);
  const bare = hashAt < 0 ? ref : ref.slice(0, hashAt);
  const queryAt = bare.indexOf("?"), query = queryAt < 0 ? "" : bare.slice(queryAt);
  return {path: resolve(fromDir, decodePath(queryAt < 0 ? bare : bare.slice(0, queryAt))), query, hash};
}

/**
 * Pure function. The data: URL for a reference to a workspace file, or null when the reference is not a workspace file
 * or the file does not exist (then `missing` says which path).
 *
 * @param {string} fromDir - Directory the reference is relative to
 * @param {string} reference
 * @param {Record<string, string | Uint8Array>} files
 * @returns {{url: string | null, missing: string | null}}
 *
 * @example assetUrl("/", "a.txt", {"/a.txt": "hi!"}) // {url: "data:text/plain;base64,aGkh", missing: null}
 * @example assetUrl("/", "b.png", {}) // {url: null, missing: "/b.png"}
 * @example assetUrl("/", "https://x.org/b.png", {}) // {url: null, missing: null}
 */
export function assetUrl(fromDir, reference, files) {
  const target = resolveReference(fromDir, reference);
  if (!target) return {url: null, missing: null};
  const data = files[target.path];
  if (data === undefined) return {url: null, missing: target.path};
  return {url: dataUrl(data, mimeType(target.path)) + target.hash, missing: null};
}
