/*
 * The preview runtime: a classic script that build.js injects first in every preview page (as text, imported with ?raw).
 * The page runs in a sandboxed iframe with an opaque origin, so this script gives it what a normal page on a web server has:
 *  - console.*, uncaught errors and unhandled rejections reach the parent pane (postMessage);
 *  - fetch() and XMLHttpRequest GET, image/audio/video/script `src` set from JavaScript, `new Audio(url)` and
 *    `new Worker(url)` read workspace files (relative URLs and https://workspace.invalid/...);
 *  - localStorage, sessionStorage and document.cookie work in memory (an opaque origin throws on them); the parent keeps
 *    storage between reloads of the preview, so a game keeps its high score for the session;
 *  - links to other workspace pages ask the parent to navigate; "#hash" links scroll in the page.
 * The workspace files and settings come from <script type="application/json" id="penguin-preview-data"> placed just
 * before this script. Messages to the parent: {penguinPreview: 1, type, ...} (see PreviewPane.svelte).
 */
(() => {
  "use strict";
  const TAG = "penguinPreview";
  const ORIGIN = "https://workspace.invalid";
  const INSPECT_DEPTH = 3;  // nesting shown for objects; deeper ones print as [Object] (a huge tree would freeze the page and flood the console, as in DevTools)
  const INSPECT_MAX_ITEMS = 100;  // items shown per array, map or object: a million-item array would be one huge string sent by postMessage and drawn as one row
  const INSPECT_MAX_STRING = 10000;  // characters of one string argument; a megabyte string would stall postMessage and the console list
  const dataElement = document.getElementById("penguin-preview-data");
  const config = JSON.parse(dataElement.textContent);
  dataElement.remove();  // the page's own querySelectorAll("script") sees only its scripts
  const files = config.files;  // path -> [mime, "t" (text) | "b" (base64), content]
  const embedded = window.parent !== window;
  const native = {fetch: window.fetch.bind(window), open: XMLHttpRequest.prototype.open, setAttribute: Element.prototype.setAttribute, Audio: window.Audio, Worker: window.Worker};

  /** Command. Send a message to the preview pane (nothing when the page runs in its own window). */
  function post(message) {
    if (embedded) parent.postMessage({[TAG]: 1, ...message}, "*");
  }

  // ---- workspace files ----

  const bytesCache = new Map(), blobCache = new Map();

  /** Query. The workspace path a URL points to (relative URLs resolve against the page), or null for any other URL. */
  function workspacePath(url) {
    const parsed = new URL(String(url), document.baseURI);
    return parsed.origin === ORIGIN ? decodeURIComponent(parsed.pathname) : null;
  }

  /** Query. A workspace file's bytes (decoded once). */
  function fileBytes(path) {
    if (!bytesCache.has(path)) {
      const [, kind, content] = files[path];
      bytesCache.set(path, kind === "t" ? new TextEncoder().encode(content) : Uint8Array.from(atob(content), char => char.charCodeAt(0)));
    }
    return bytesCache.get(path);
  }

  /** Command. A blob: URL for a workspace file (made once per file, owned by this page's origin). */
  function blobUrl(path) {
    if (!blobCache.has(path)) blobCache.set(path, URL.createObjectURL(new Blob([fileBytes(path)], {type: files[path][0]})));
    return blobCache.get(path);
  }

  /** Command. The URL a resource loader should use: a blob: URL for an existing workspace file, else the URL unchanged. */
  function assetFor(url) {
    if (typeof url !== "string" && !(url instanceof URL)) return url;
    const path = workspacePath(url);
    return path !== null && files[path] ? blobUrl(path) : url;
  }

  window.fetch = function fetch(input, init) {
    const url = input instanceof Request ? input.url : input;
    const path = workspacePath(url);
    if (path === null) return native.fetch(input, init);
    const method = String(init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (method !== "GET" && method !== "HEAD") return Promise.resolve(new Response(`${method} is not supported: workspace files are read-only in the preview`, {status: 405, statusText: "Method Not Allowed"}));
    if (!files[path]) {
      report("warn", [`GET ${path} 404 (Not Found)`], callerLocation());
      return Promise.resolve(new Response(`Not found: ${path}`, {status: 404, statusText: "Not Found", headers: {"Content-Type": "text/plain"}}));
    }
    return Promise.resolve(new Response(method === "HEAD" ? null : fileBytes(path), {status: 200, statusText: "OK", headers: {"Content-Type": files[path][0]}}));
  };

  XMLHttpRequest.prototype.open = function open(method, url, ...rest) {
    return native.open.call(this, method, /^get$/i.test(method) ? assetFor(url) : url, ...rest);
  };

  /** Command. Make a src-like property of an element type load workspace files when set from JavaScript. */
  function patchUrlProperty(proto, name) {
    const descriptor = Object.getOwnPropertyDescriptor(proto, name);
    Object.defineProperty(proto, name, {...descriptor, set(value) { descriptor.set.call(this, assetFor(value)); }});
  }
  patchUrlProperty(HTMLImageElement.prototype, "src");
  patchUrlProperty(HTMLMediaElement.prototype, "src");
  patchUrlProperty(HTMLSourceElement.prototype, "src");
  patchUrlProperty(HTMLScriptElement.prototype, "src");
  patchUrlProperty(HTMLVideoElement.prototype, "poster");
  const URL_ELEMENTS = [HTMLImageElement, HTMLMediaElement, HTMLSourceElement, HTMLScriptElement];
  Element.prototype.setAttribute = function setAttribute(name, value) {
    const isUrl = /^(src|poster)$/i.test(name) && URL_ELEMENTS.some(type => this instanceof type);
    return native.setAttribute.call(this, name, isUrl ? assetFor(String(value)) : value);
  };
  window.Audio = function Audio(src) {
    const audio = new native.Audio();
    if (src !== undefined) audio.src = src;
    return audio;
  };
  window.Audio.prototype = native.Audio.prototype;
  window.Worker = class Worker extends native.Worker {
    constructor(url, options) { super(assetFor(url), options); }
  };
  /** Query. Used by build.js for import(expression): a relative specifier resolves against the importing module's pseudo-URL. */
  window.__penguinResolve = (specifier, base) => /^\.{0,2}\//.test(String(specifier)) ? new URL(String(specifier), base).href : specifier;

  // ---- storage and cookies (an opaque origin throws on the real ones) ----

  /** Pure function. A Storage-like object in memory; `onchange` gets the whole map after each change. */
  function memoryStorage(initial, onchange) {
    const map = new Map(Object.entries(initial ?? {}));
    const changed = () => onchange(Object.fromEntries(map));
    const api = {
      get length() { return map.size; },
      key(index) { return [...map.keys()][index] ?? null; },
      getItem(key) { return map.has(String(key)) ? map.get(String(key)) : null; },
      setItem(key, value) { map.set(String(key), String(value)); changed(); },
      removeItem(key) { map.delete(String(key)); changed(); },
      clear() { map.clear(); changed(); },
    };
    return new Proxy(api, {  // localStorage.score = 3 and Object.keys(localStorage) work as on a real Storage
      get: (target, key) => typeof key === "symbol" || key in api ? Reflect.get(target, key) : map.has(key) ? map.get(key) : undefined,
      set: (target, key, value) => { api.setItem(key, value); return true; },
      deleteProperty: (target, key) => { api.removeItem(key); return true; },
      has: (target, key) => key in api || map.has(key),
      ownKeys: () => [...map.keys()],
      getOwnPropertyDescriptor: (target, key) => map.has(key) ? {value: map.get(key), enumerable: true, configurable: true, writable: true} : undefined,
    });
  }
  for (const area of ["local", "session"]) {
    const storage = memoryStorage(config.storage?.[area], data => post({type: "storage", area, data}));
    Object.defineProperty(window, `${area}Storage`, {configurable: true, get: () => storage});
  }
  const cookies = new Map();
  Object.defineProperty(document, "cookie", {
    configurable: true,
    get: () => [...cookies].map(([name, value]) => `${name}=${value}`).join("; "),
    set(text) {
      const [pair, ...attributes] = String(text).split(";");
      const at = pair.indexOf("="), name = pair.slice(0, at).trim(), value = pair.slice(at + 1).trim();
      const expired = attributes.some(part => /^\s*max-age\s*=\s*(0|-)/i.test(part) || (/^\s*expires\s*=/i.test(part) && Date.parse(part.split("=")[1]) < Date.now()));
      if (expired) cookies.delete(name); else cookies.set(name, value);
    },
  });

  // ---- console bridge ----

  /** Pure function. Shorten URLs in a message: workspace URLs to paths, data: URLs to their `name`, the page to its path. */
  function shorten(text) {
    return String(text)
      .replaceAll(ORIGIN, "")
      .replace(/data:[^,\s)]*?;name=([^;,\s)]*)[^,\s)]*,[A-Za-z0-9+/=%]*/g, (match, name) => decodeURIComponent(name))
      .replace(/data:[^,\s)]*,[^\s)]*/g, "(inline)")
      .replaceAll("about:srcdoc", config.entry);
  }

  /** Query. "path:line:col" of the page code that called the console (the first stack frame outside this runtime). */
  function callerLocation() {
    const frames = (new Error().stack ?? "").split("\n").slice(1).filter(line => !line.includes("penguin-preview-runtime"));
    const match = frames[0]?.match(/\(?([^\s(]+:\d+:\d+)\)?\s*$/);
    return match ? shorten(match[1]) : "";
  }

  /** Pure function. A short, inspect-like string of any value (strings quoted when nested). */
  function inspect(value, depth = 0, seen = new Set(), nested = false) {
    if (typeof value === "string") return nested ? JSON.stringify(value) : value.length > INSPECT_MAX_STRING ? `${value.slice(0, INSPECT_MAX_STRING)}… (${value.length} characters)` : value;
    if (typeof value === "number") return Object.is(value, -0) ? "-0" : String(value);
    if (typeof value === "bigint") return `${value}n`;
    if (typeof value === "symbol" || typeof value === "boolean" || value == null) return String(value);
    if (typeof value === "function") return /^class\b/.test(Function.prototype.toString.call(value)) ? `class ${value.name}` : `ƒ ${value.name || "anonymous"}()`;
    if (value instanceof Error) return shorten(value.stack?.includes(value.message) ? value.stack : `${value.name}: ${value.message}`);
    if (value instanceof Node) return describeNode(value);
    if (value === window) return "Window";
    if (seen.has(value)) return "[Circular]";
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? "Invalid Date" : value.toISOString();
    if (value instanceof RegExp) return String(value);
    if (value instanceof Promise) return "Promise {…}";
    const name = value.constructor?.name;
    if (depth >= INSPECT_DEPTH) return Array.isArray(value) ? `[Array(${value.length})]` : `[${name || "Object"}]`;
    seen.add(value);
    const show = item => inspect(item, depth + 1, seen, true);
    const list = (items, total, open, close, prefix = "") => {
      const more = total > INSPECT_MAX_ITEMS ? [`… ${total - INSPECT_MAX_ITEMS} more`] : [];
      return `${prefix}${open}${[...items.slice(0, INSPECT_MAX_ITEMS), ...more].join(", ")}${close}`;
    };
    let text;
    if (Array.isArray(value)) text = list(value.slice(0, INSPECT_MAX_ITEMS).map(show), value.length, "[", "]");
    else if (ArrayBuffer.isView(value) && !(value instanceof DataView)) text = list(Array.from(value.subarray(0, INSPECT_MAX_ITEMS), show), value.length, "[", "]", `${name}(${value.length}) `);
    else if (value instanceof Map) text = list([...value].slice(0, INSPECT_MAX_ITEMS).map(([k, v]) => `${show(k)} => ${show(v)}`), value.size, "{", "}", `Map(${value.size}) `);
    else if (value instanceof Set) text = list([...value].slice(0, INSPECT_MAX_ITEMS).map(show), value.size, "{", "}", `Set(${value.size}) `);
    else {
      const keys = Object.keys(value);
      const entry = key => {
        try { return `${/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)}: ${show(value[key])}`; }
        catch (error) { return `${key}: [Thrown: ${error.message}]`; }  // a getter that throws is shown, not hidden
      };
      text = list(keys.slice(0, INSPECT_MAX_ITEMS).map(entry), keys.length, "{", "}", name && name !== "Object" ? `${name} ` : "");
    }
    seen.delete(value);
    return text;
  }

  /** Pure function. A DOM node as a short tag: <canvas id="game" class="big">. */
  function describeNode(node) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const attributes = ["id", "class", "name", "type"].filter(name => node.hasAttribute(name)).map(name => ` ${name}="${node.getAttribute(name)}"`).join("");
      return `<${node.localName}${attributes}>`;
    }
    if (node.nodeType === Node.TEXT_NODE) return `#text ${JSON.stringify(node.data)}`;
    return node.nodeName.toLowerCase();
  }

  /** Pure function. Console arguments as one line of text, with printf-style substitutions (%s %d %i %f %o %O %j %c). */
  function format(args) {
    const rest = [...args];
    let head = "";
    if (typeof rest[0] === "string" && /%[sdifoOjc%]/.test(rest[0])) {
      head = rest.shift().replace(/%([sdifoOjc%])/g, (match, code) => {
        if (code === "%") return "%";
        if (!rest.length) return match;
        const value = rest.shift();
        if (code === "c") return "";  // CSS styling has no meaning in a plain-text console
        if (code === "d" || code === "i") return String(parseInt(value, 10));
        if (code === "f") return String(parseFloat(value));
        if (code === "s") return typeof value === "string" ? value : inspect(value, 0, new Set(), false);
        return inspect(value, 0, new Set(), true);
      });
    }
    return [head, ...rest.map(value => inspect(value))].filter((part, index) => index > 0 || part !== "").join(" ");
  }

  /** Pure function. Tabular data as aligned monospace text (console.table). */
  function formatTable(data, columns) {
    if (data === null || typeof data !== "object") return format([data]);
    const rows = data instanceof Map ? [...data] : Object.entries(data);
    const primitive = value => value === null || typeof value !== "object";
    const keys = columns ?? [...new Set(rows.flatMap(([, row]) => primitive(row) ? [] : Object.keys(row)))];
    const hasValues = rows.some(([, row]) => primitive(row));
    const header = ["(index)", ...keys, ...(hasValues ? ["Value"] : [])];
    const body = rows.map(([index, row]) => [String(index), ...keys.map(key => primitive(row) || !(key in row) ? "" : inspect(row[key], 1, new Set(), true)), ...(hasValues ? [primitive(row) ? inspect(row, 1, new Set(), true) : ""] : [])]);
    const widths = header.map((title, column) => Math.max(title.length, ...body.map(row => row[column].length)));
    const line = cells => cells.map((cell, column) => cell.padEnd(widths[column])).join(" │ ");
    return [line(header), widths.map(width => "─".repeat(width)).join("─┼─"), ...body.map(line)].join("\n");
  }

  /** Command. Send one console message to the pane. */
  function report(level, args, location, text = format(args)) {
    post({type: "console", level, text: shorten(text), location});
  }

  const counters = new Map(), timers = new Map();
  const bridged = {
    log: args => report("log", args, callerLocation()),
    info: args => report("info", args, callerLocation()),
    warn: args => report("warn", args, callerLocation()),
    error: args => report("error", args, callerLocation()),
    debug: args => report("debug", args, callerLocation()),
    dir: args => report("log", args.slice(0, 1), callerLocation()),
    trace: args => report("log", args, callerLocation(), `console.trace ${format(args)}\n${shorten(new Error().stack.split("\n").slice(3).join("\n"))}`),
    table: args => report("log", args, callerLocation(), formatTable(args[0], args[1])),
    group: args => report("log", args, callerLocation(), `▸ ${format(args)}`),
    groupCollapsed: args => report("log", args, callerLocation(), `▸ ${format(args)}`),
    assert: ([condition, ...args]) => { if (!condition) report("error", args, callerLocation(), `Assertion failed${args.length ? `: ${format(args)}` : ""}`); },
    count: ([label = "default"]) => { counters.set(label, (counters.get(label) ?? 0) + 1); report("log", [], callerLocation(), `${label}: ${counters.get(label)}`); },
    countReset: ([label = "default"]) => counters.delete(label),
    time: ([label = "default"]) => timers.set(label, performance.now()),
    timeLog: ([label = "default", ...args]) => report("log", args, callerLocation(), `${label}: ${(performance.now() - timers.get(label)).toFixed(3)} ms ${format(args)}`.trim()),
    timeEnd: ([label = "default"]) => { report("log", [], callerLocation(), `${label}: ${(performance.now() - timers.get(label)).toFixed(3)} ms`); timers.delete(label); },
    clear: () => post({type: "clear"}),
  };
  for (const [name, bridge] of Object.entries(bridged)) {
    const original = console[name]?.bind(console);
    console[name] = (...args) => { bridge(args); original?.(...args); };
  }

  addEventListener("error", event => {
    if (event.target !== window) {  // a resource (image, script, stylesheet) failed to load; resource errors only reach window in the capture phase
      const element = event.target;
      if (element instanceof Element) report("error", [], "", `Failed to load ${describeNode(element)} ${shorten(element.currentSrc || element.src || element.href || "")}`.trim());
      return;
    }
    const where = event.filename ? `${event.filename}:${event.lineno}:${event.colno}` : "";
    report("error", [], shorten(where), `Uncaught ${event.error !== undefined && event.error !== null ? inspect(event.error) : event.message.replace(/^Uncaught /, "")}`);
  }, true);
  addEventListener("unhandledrejection", event => report("error", [], "", `Uncaught (in promise) ${inspect(event.reason)}`));

  // ---- navigation, scroll, frames ----

  addEventListener("click", event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!link || link.hasAttribute("download")) return;
    const href = link.getAttribute("href");
    event.preventDefault();
    if (href.startsWith("#")) {  // the page's <base> points at the workspace, so let the fragment change the page's own URL instead
      if (href === "#" || href === "#top") scrollTo(0, 0);
      location.hash = href;
      return;
    }
    let path = workspacePath(link.href);
    if (path === null) { open(link.href, "_blank", "noopener"); return; }  // an external site opens in a new tab, never inside the preview
    if (path.endsWith("/")) path += "index.html";
    post(/\.html?$/i.test(path) ? {type: "navigate", path, hash: new URL(link.href).hash} : {type: "open", path});
  });

  let scrollQueued = false;
  addEventListener("scroll", () => {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => { scrollQueued = false; post({type: "scroll", x: scrollX, y: scrollY}); });
  });
  addEventListener("load", () => {
    if (config.hash) location.hash = config.hash;
    else if (config.scroll) scrollTo(config.scroll.x, config.scroll.y);
    post({type: "load", title: document.title});
  });
  addEventListener("message", event => {  // a page built into a nested <iframe srcdoc> reports its console through this page
    if (event.source !== window && event.data?.[TAG] && /^(console|clear)$/.test(event.data.type)) post(event.data);
  });
})();
//# sourceURL=penguin-preview-runtime.js
