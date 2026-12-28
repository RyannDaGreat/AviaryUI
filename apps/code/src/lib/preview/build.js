/*
 * Build one self-contained HTML document from a workspace page, for an <iframe srcdoc> whose origin is opaque (sandbox
 * without allow-same-origin). Blob URLs made by the app are not reliable there, so everything the page references is
 * inlined: stylesheets as <style>, classic scripts and assets as data: URLs, ES modules through an import map of data: URLs.
 * The page's <base> is the workspace pseudo-origin (https://workspace.invalid/<dir>/), so URLs that JavaScript makes at
 * run time resolve to workspace paths, which runtime.js serves from the embedded files.
 *
 * Why the files are embedded in the page (a JSON script) instead of sent by postMessage after load: the page's first
 * fetch() can run before any message arrives, synchronous XMLHttpRequest cannot wait for one, and the page also works
 * when opened in its own window. The cost is the workspace's size once more in the srcdoc.
 */
import {parse as parseModule} from "es-module-lexer/js";  // the asm.js build: synchronous, no WebAssembly init to await
import {dirname} from "../paths.js";
import {WORKSPACE_ORIGIN, mimeType, dataUrl, fileText, toBase64, fileBytes, resolveReference, assetUrl, workspaceUrl} from "./assets.js";
import runtimeSource from "./runtime.js?raw";

const DATA_ELEMENT_ID = "penguin-preview-data";  // read and removed by runtime.js
const RUNTIME_URL = dataUrl(runtimeSource, "text/javascript");
const MODULE_TYPES = {json: "application/json", css: "text/css"};  // import attribute `type` -> MIME of the module
const URL_ATTRIBUTES = [  // [selector, attribute] of elements that load a workspace file
  ["img[src], source[src], audio[src], video[src], track[src], embed[src], input[type=image i][src]", "src"],
  ["video[poster]", "poster"], ["object[data]", "data"],
  ["link[href]:is([rel~=icon i], [rel~=apple-touch-icon i], [rel~=preload i]:not([as=script i]), [rel~=manifest i])", "href"],
];

/**
 * Pure function. Escape text for a <script> element's body, so "</script" and "<!--" inside it cannot end the element.
 *
 * @example scriptSafe('{"a":"</script>"}') // '{"a":"\\u003c/script>"}'
 */
function scriptSafe(json) {
  return json.replace(/</g, "\\u003c");
}

/**
 * Pure function. Parse an HTML srcset into its candidates.
 *
 * @param {string} srcset
 * @returns {{url: string, descriptor: string}[]}
 *
 * @example parseSrcset("a.png 1x, b.png 2x") // [{url: "a.png", descriptor: "1x"}, {url: "b.png", descriptor: "2x"}]
 * @example parseSrcset("data:image/png;base64,AA 100w") // [{url: "data:image/png;base64,AA", descriptor: "100w"}]
 */
export function parseSrcset(srcset) {
  const candidates = [];
  let at = 0;
  while (at < srcset.length) {
    while (at < srcset.length && /[\s,]/.test(srcset[at])) at++;
    let start = at;
    while (at < srcset.length && !/\s/.test(srcset[at])) at++;
    let url = srcset.slice(start, at), descriptor = "";
    if (/,$/.test(url)) url = url.replace(/,+$/, "");
    else { start = at; while (at < srcset.length && srcset[at] !== ",") at++; descriptor = srcset.slice(start, at).trim(); }
    if (url) candidates.push({url, descriptor});
  }
  return candidates;
}

/**
 * Pure function. Rewrite CSS so it needs no other file: @import rules are replaced by the imported sheet (wrapped in
 * @media or @layer when the rule has them), url(...) references to workspace files become data: URLs.
 *
 * @param {string} css
 * @param {string} cssPath - Path of the sheet (or of the page, for <style> and style="")
 * @param {Record<string, string | Uint8Array>} files
 * @param {Set<string>} missing - Receives referenced paths that do not exist (the only mutation)
 * @param {string[]} [chain] - Sheets importing this one, to cut @import cycles
 * @returns {string}
 *
 * @example rewriteCss('@import "b.css"; a { background: url(i.png) }', "/a.css", {"/b.css": "b {}", "/i.png": "x"}, new Set())
 * // 'b {}\n a { background: url("data:image/png;base64,eA==") }'
 */
export function rewriteCss(css, cssPath, files, missing, chain = []) {
  const dir = dirname(cssPath);
  const imported = css.replace(/@import\s+(?:url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"\s]*))\s*\)|"([^"]*)"|'([^']*)')([^;]*);/g, (rule, ...groups) => {
    const reference = groups.slice(0, 5).find(group => group !== undefined), conditions = groups[5].trim();
    const target = resolveReference(dir, reference);
    if (!target) return rule;  // a sheet on the web stays a web import
    const text = fileText(files[target.path]);
    if (text === undefined) { missing.add(target.path); return `/* missing: ${target.path} */`; }
    if (chain.includes(target.path)) return `/* @import cycle: ${target.path} */`;
    let sheet = rewriteCss(text, target.path, files, missing, [...chain, cssPath]);
    const layer = conditions.match(/^layer(?:\(([^)]*)\))?\s*/);
    const media = layer ? conditions.slice(layer[0].length) : conditions;
    if (media) sheet = `@media ${media} {\n${sheet}\n}`;
    if (layer) sheet = `@layer${layer[1] ? ` ${layer[1]}` : ""} {\n${sheet}\n}`;
    return sheet + "\n";
  });
  return imported.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"\s]*))\s*\)/g, (match, double, single, bare) => {
    const {url, missing: absent} = assetUrl(dir, double ?? single ?? bare, files);
    if (absent) missing.add(absent);
    return url ? `url("${url}")` : match;
  });
}

/**
 * Pure function. A data: URL module that throws a clear error when imported (a missing file or an unavailable package).
 *
 * @example throwingModule("Missing file /a.js") // "data:text/javascript;base64,..." (throws Error("Missing file /a.js"))
 */
function throwingModule(message) {
  return dataUrl(`throw new Error(${JSON.stringify(message)});`, "text/javascript");
}

/**
 * Pure function. Whether an import map's `imports` maps a bare specifier (exactly, or by a prefix key ending in "/").
 *
 * @example isMapped({"three": "https://x/three.js"}, "three") // true
 * @example isMapped({"lib/": "https://x/lib/"}, "lib/a.js") // true
 * @example isMapped({}, "lodash") // false
 */
function isMapped(imports, specifier) {
  return Object.keys(imports).some(key => key === specifier || (key.endsWith("/") && specifier.startsWith(key)));
}

/**
 * Pure function. Rewrite the import specifiers of an ES module so it runs from a data: URL: workspace specifiers become
 * absolute pseudo-URLs (the import map maps them), `import.meta.url` becomes the module's pseudo-URL, and
 * `import(expression)` resolves relative specifiers at run time. Returns the new source and what it imports.
 *
 * @param {string} source
 * @param {string} fromDir - Directory relative specifiers resolve against
 * @param {string} selfUrl - The module's own pseudo-URL (for import.meta.url and import(expression))
 * @returns {{source: string, imports: {path: string, type: string}[], bare: string[], dynamic: boolean}}
 *   imports: workspace files imported (type is the import attribute type, "js" without one); bare: package specifiers;
 *   dynamic: whether an import() has a computed specifier (then every workspace module must be in the import map)
 *
 * @example rewriteModule('import {a} from "./lib/a.js"; import("./b.js")', "/", "https://workspace.invalid/main.js").source
 * // 'import {a} from "https://workspace.invalid/lib/a.js"; import("https://workspace.invalid/b.js")'
 */
export function rewriteModule(source, fromDir, selfUrl) {
  let found;
  try { [found] = parseModule(source); }
  catch (error) {  // the lexer stops at a syntax error (often a half-typed line); the browser then reports it with its exact position
    if (error.idx === undefined) throw error;
    return {source, imports: [], bare: [], dynamic: false};
  }
  const edits = [], imports = [], bare = [];
  let dynamic = false;
  for (const item of found) {
    if (item.type === "import-meta") {
      if (source.startsWith(".url", item.end)) edits.push([item.start, item.end + ".url".length, JSON.stringify(selfUrl)]);
      continue;
    }
    if (item.type === "dynamic" && (item.specifier === undefined || item.glob)) {
      dynamic = true;
      edits.push([item.start, item.end, `__penguinResolve(${source.slice(item.start, item.end)}, ${JSON.stringify(selfUrl)})`]);
      continue;
    }
    const specifier = item.specifier;
    if (/^[a-z][a-z0-9+.-]*:/i.test(specifier) && !specifier.startsWith(WORKSPACE_ORIGIN + "/")) continue;  // a full URL (https:, data:) loads as written
    if (!/^(\.{0,2}\/|https?:)/.test(specifier)) { bare.push(specifier); continue; }
    const target = resolveReference(fromDir, specifier);
    const url = workspaceUrl(target.path);
    const type = item.attributes?.find(([key]) => key === "type")?.[1] ?? "js";
    imports.push({path: target.path, type});
    edits.push(item.type === "dynamic" ? [item.start, item.end, JSON.stringify(url)] : [item.start, item.end, url]);
  }
  let rewritten = source;
  for (const [start, end, text] of edits.sort((a, b) => b[0] - a[0])) rewritten = rewritten.slice(0, start) + text + rewritten.slice(end);
  return {source: rewritten, imports, bare, dynamic};
}

/**
 * Pure function. Build the import map for a set of module scripts: every workspace module reachable from them (all
 * workspace JavaScript when some import() is computed), rewritten and mapped from its pseudo-URL to a data: URL. Missing
 * files and unmapped packages map to modules that throw a clear error.
 *
 * @param {{source: string, imports: object[], bare: string[], dynamic: boolean}[]} roots - Rewritten module scripts
 * @param {Record<string, string | Uint8Array>} files
 * @param {Record<string, string>} userImports - The page's own import map entries (they win for bare specifiers)
 * @param {Set<string>} missing - Receives missing paths
 * @param {Set<string>} bareFound - Receives unmapped package specifiers
 * @returns {Record<string, string>} imports for <script type="importmap">
 */
function buildImportMap(roots, files, userImports, missing, bareFound) {
  const imports = {}, queue = [];
  const visit = ({imports: needed, bare, dynamic}, importer) => {
    for (const specifier of bare) {
      if (isMapped(userImports, specifier)) continue;
      bareFound.add(specifier);
      imports[specifier] = throwingModule(`Package "${specifier}" is not available: the preview runs offline, without npm packages. Import a workspace file ("./${specifier}.js"), or map "${specifier}" to a URL in a <script type="importmap">.`);
    }
    if (dynamic) for (const path of Object.keys(files)) if (/\.m?js$/i.test(path)) queue.push({path, type: "js", importer});
    for (const item of needed) queue.push({...item, importer});
  };
  roots.forEach(root => visit(root, "the page"));
  while (queue.length) {
    const {path, type, importer} = queue.shift();
    const url = workspaceUrl(path);
    if (url in imports) continue;
    if (files[path] === undefined) {
      missing.add(path);
      imports[url] = throwingModule(`File not found: ${path} (imported by ${importer})`);
      continue;
    }
    if (type !== "js") { imports[url] = dataUrl(files[path], MODULE_TYPES[type] ?? mimeType(path), path); continue; }
    const module = rewriteModule(fileText(files[path]), dirname(path), url);
    imports[url] = dataUrl(`${module.source}\n//# sourceURL=${url}`, "text/javascript", path);
    visit(module, path);
  }
  return imports;
}

/**
 * Pure function. The page shown when the entry file does not exist.
 *
 * @example notFoundPage("/x.html") // "<!DOCTYPE html><html>…File not found: /x.html…</html>"
 */
function notFoundPage(path) {
  const safe = path.replace(/[&<>"]/g, char => `&#${char.charCodeAt(0)};`);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Not found</title></head><body style="font: 14px system-ui, sans-serif; padding: 2em; color: #666">File not found: <code>${safe}</code></body></html>`;
}

/**
 * Pure function (in a browser: it uses DOMParser, which has no side effects). Build the preview document of a workspace page.
 *
 * @param {string} entryPath - Absolute path of the .html file to show
 * @param {Record<string, string | Uint8Array>} files - The workspace by absolute path, unsaved buffers included
 * @param {{storage?: {local?: object, session?: object}, scroll?: {x: number, y: number}, hash?: string, chain?: string[]}} [options]
 *   storage: localStorage / sessionStorage contents to start with; scroll: where to scroll after load; hash: a "#id" to
 *   jump to after load (a link to "about.html#team");
 *   chain: pages containing this one as an <iframe> (cuts cycles)
 * @returns {{html: string, missing: string[], bare: string[]}} html for srcdoc; missing: referenced workspace paths that do
 *   not exist (sorted); bare: package specifiers that cannot load (sorted)
 *
 * @example buildPreviewDocument("/index.html", {"/index.html": '<link rel="stylesheet" href="a.css"><img src="b.png">'})
 * // {html: "<!DOCTYPE html>…", missing: ["/a.css", "/b.png"], bare: []}
 */
export function buildPreviewDocument(entryPath, files, options = {}) {
  const source = fileText(files[entryPath]);
  if (source === undefined) return {html: notFoundPage(entryPath), missing: [entryPath], bare: []};
  const doc = new DOMParser().parseFromString(source, "text/html");
  const missing = new Set(), bare = new Set();
  const userBase = doc.querySelector("base[href]");
  const base = userBase ? resolveReference(dirname(entryPath), userBase.getAttribute("href"))?.path ?? dirname(entryPath) : dirname(entryPath);
  const baseDir = userBase && !userBase.getAttribute("href").endsWith("/") ? dirname(base) : base;  // the page itself: its directory
  doc.querySelectorAll("base").forEach(element => element.remove());
  const pagePath = `${baseDir === "/" ? "" : baseDir}/${entryPath.slice(entryPath.lastIndexOf("/") + 1)}`;  // relative URLs resolve as if the page sat in baseDir
  const asset = reference => {
    const {url, missing: absent} = assetUrl(baseDir, reference, files);
    if (absent) missing.add(absent);
    return url;
  };

  // Stylesheets and style attributes.
  for (const link of doc.querySelectorAll("link[rel~=stylesheet i][href]")) {
    const target = resolveReference(baseDir, link.getAttribute("href"));
    if (!target) continue;
    const text = fileText(files[target.path]);
    if (text === undefined) { missing.add(target.path); link.remove(); continue; }
    const style = doc.createElement("style");
    style.textContent = rewriteCss(text, target.path, files, missing);
    for (const name of ["media", "title", "id"]) if (link.hasAttribute(name)) style.setAttribute(name, link.getAttribute(name));
    style.dataset.href = target.path;  // which file this was, for the page's own scripts and for people reading the DOM
    link.replaceWith(style);
  }
  for (const style of doc.querySelectorAll("style")) if (!style.dataset.href) style.textContent = rewriteCss(style.textContent, pagePath, files, missing);
  for (const element of doc.querySelectorAll("[style]")) element.setAttribute("style", rewriteCss(element.getAttribute("style"), pagePath, files, missing));

  // Images, media, icons.
  for (const [selector, attribute] of URL_ATTRIBUTES) {
    for (const element of doc.querySelectorAll(selector)) {
      const url = asset(element.getAttribute(attribute));
      if (url) element.setAttribute(attribute, url);
    }
  }
  for (const element of doc.querySelectorAll("img[srcset], source[srcset]")) {
    element.setAttribute("srcset", parseSrcset(element.getAttribute("srcset")).map(({url, descriptor}) => `${asset(url) ?? url}${descriptor ? ` ${descriptor}` : ""}`).join(", "));
  }
  for (const element of doc.querySelectorAll("image[href], image[*|href]")) {  // SVG <image>, with href or xlink:href
    for (const attribute of [...element.attributes].filter(attribute => attribute.localName === "href")) {
      const url = asset(attribute.value);
      if (url) attribute.value = url;
    }
  }
  for (const frame of doc.querySelectorAll("iframe[src]")) {  // a workspace page in an <iframe> is built the same way
    const target = resolveReference(baseDir, frame.getAttribute("src"));
    if (!target || (options.chain ?? []).includes(target.path) || target.path === entryPath) continue;
    const nested = buildPreviewDocument(target.path, files, {chain: [...(options.chain ?? []), entryPath]});
    nested.missing.forEach(path => missing.add(path));
    nested.bare.forEach(specifier => bare.add(specifier));
    frame.removeAttribute("src");
    frame.setAttribute("srcdoc", nested.html);
  }

  // Scripts: modules through the import map, classic ones as data: URLs (keeps defer and async working).
  const userImports = {};
  for (const map of doc.querySelectorAll("script[type=importmap i]")) {
    Object.assign(userImports, JSON.parse(map.textContent).imports ?? {});  // invalid JSON throws here: the page's own error, shown to the user
    map.remove();
  }
  const roots = [];
  for (const script of doc.querySelectorAll("script")) {
    const type = (script.getAttribute("type") ?? "").trim().toLowerCase();
    const src = script.getAttribute("src");
    if (type === "module") {
      const pageUrl = workspaceUrl(pagePath);
      const target = src === null ? null : resolveReference(baseDir, src);
      const specifier = /^(\.{0,2}\/|https?:)/.test(src ?? "") ? src : `./${src}`;  // a bare "src/main.js" would be read as a package
      const text = src === null ? script.textContent : target ? `import ${JSON.stringify(specifier)};` : null;
      if (text === null) continue;  // a module from the web loads as written
      const module = rewriteModule(text, baseDir, pageUrl);
      roots.push(module);
      script.removeAttribute("src");
      script.textContent = module.source;
    } else if (src !== null && (type === "" || /javascript|ecmascript/.test(type))) {
      const target = resolveReference(baseDir, src);
      if (!target) continue;
      const text = fileText(files[target.path]);
      if (text === undefined) {
        missing.add(target.path);
        script.removeAttribute("src");
        script.textContent = scriptSafe(`throw new Error(${JSON.stringify(`Script not found: ${target.path}`)});`);
        continue;
      }
      script.setAttribute("src", dataUrl(`${text}\n//# sourceURL=${workspaceUrl(target.path)}`, "text/javascript", target.path));
    }
  }
  const imports = {...userImports, ...buildImportMap(roots, files, userImports, missing, bare)};

  // The head starts with the files, the runtime and the import map, on one line, so the page's own lines keep their numbers.
  const embedded = Object.fromEntries(Object.entries(files).map(([path, data]) => [path, typeof data === "string" ? [mimeType(path), "t", data] : [mimeType(path), "b", toBase64(fileBytes(data))]]));
  const data = doc.createElement("script");
  data.type = "application/json";
  data.id = DATA_ELEMENT_ID;
  data.textContent = scriptSafe(JSON.stringify({entry: entryPath, files: embedded, storage: options.storage ?? {}, scroll: options.scroll ?? null, hash: options.hash ?? ""}));
  const runtime = doc.createElement("script");
  runtime.src = RUNTIME_URL;
  const baseElement = doc.createElement("base");
  baseElement.href = workspaceUrl(baseDir === "/" ? "/" : `${baseDir}/`);
  const injected = [baseElement, data, runtime];
  if (Object.keys(imports).length) {
    const map = doc.createElement("script");
    map.type = "importmap";
    map.textContent = scriptSafe(JSON.stringify({imports}));
    injected.push(map);
  }
  doc.head.prepend(...injected);
  const doctype = doc.doctype ? new XMLSerializer().serializeToString(doc.doctype) : "";
  return {html: doctype + doc.documentElement.outerHTML, missing: [...missing].sort(), bare: [...bare].sort()};
}
