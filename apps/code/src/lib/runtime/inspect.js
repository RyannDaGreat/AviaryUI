/*
 * Node-like util.inspect and util.format for the JS runtime's console. Output follows Node's look: `{ a: 1, b: 'x' }`,
 * `[ 1, 2, 3 ]`, `Map(1) { 'k' => 1 }`, `[Function: f]`, colours by type when `colors` is on, and a multi-line layout
 * when one line would pass `breakLength`. Getters are shown as [Getter], never called.
 */

const COLORS = {number: 33, bigint: 33, boolean: 33, undefined: 90, null: 1, string: 32, symbol: 32, date: 35, regexp: 31, special: 36};
const DEFAULTS = {colors: false, depth: 2, breakLength: 80, maxArrayLength: 100, cleanStack: stack => stack};  // Node's own defaults
const INDENT = "  ";  // Node indents nested multi-line entries by two spaces
const MAX_BUFFER_BYTES = 50;  // Node's buffer.INSPECT_MAX_BYTES
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** Pure function. Paint text with an SGR code when colours are on. */
function stylize(text, kind, options) {
  return options.colors && COLORS[kind] !== undefined ? `\x1b[${COLORS[kind]}m${text}\x1b[${kind === "null" ? 22 : 39}m` : text;
}

/**
 * Pure function. A string written as a JS literal the way Node shows it: single quotes unless the text holds one.
 *
 * @example quote("it's") // "\"it's\""
 * @example quote("a\nb") // "'a\\nb'"
 */
export function quote(text) {
  const mark = !text.includes("'") ? "'" : !text.includes('"') ? '"' : !text.includes("`") ? "`" : "'";
  const escaped = text.replace(/[\\\n\r\t\b\f\v\0]/g, char => ({"\\": "\\\\", "\n": "\\n", "\r": "\\r", "\t": "\\t", "\b": "\\b", "\f": "\\f", "\v": "\\v", "\0": "\\0"})[char]);
  return mark + (mark === "'" ? escaped.replace(/'/g, "\\'") : escaped) + mark;
}

/** Pure function. A property key as Node prints it. */
function formatKey(key, options) {
  if (typeof key === "symbol") return `[${stylize(key.toString(), "symbol", options)}]`;
  return IDENTIFIER.test(key) ? key : stylize(quote(key), "string", options);
}

/** Pure function. The name shown before an object's braces ("" for plain objects). */
function constructorPrefix(value) {
  const proto = Object.getPrototypeOf(value);
  if (proto === null) return "[Object: null prototype] ";
  const name = proto.constructor?.name;
  return name && name !== "Object" ? `${name} ` : "";
}

/** Pure function. How a function looks: [Function: f], [class A extends B], [AsyncFunction: g]. */
function functionLabel(fn) {
  const source = Function.prototype.toString.call(fn);
  if (source.startsWith("class")) {
    const parent = Object.getPrototypeOf(fn);
    return `[class ${fn.name || "(anonymous)"}${parent && parent.name ? ` extends ${parent.name}` : ""}]`;
  }
  const kind = fn.constructor?.name ?? "Function";
  return `[${kind}${fn.name ? `: ${fn.name}` : " (anonymous)"}]`;
}

/** Pure function. "key: value" entries for an object's own enumerable properties (getters shown, not called). */
function propertyEntries(value, options, depth, seen, skip = () => false) {
  const entries = [];
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor.enumerable || skip(key)) continue;
    const shown = descriptor.get || descriptor.set
      ? stylize(descriptor.get && descriptor.set ? "[Getter/Setter]" : descriptor.get ? "[Getter]" : "[Setter]", "special", options)
      : formatValue(descriptor.value, options, depth + 1, seen);
    entries.push(`${formatKey(key, options)}: ${shown}`);
  }
  return entries;
}

/** Pure function. Join entries on one line when they fit, else one per line, indented. */
function wrap(prefix, open, close, entries, options, depth) {
  if (!entries.length) return `${prefix}${open}${close}`;
  const oneLine = `${prefix}${open} ${entries.join(", ")} ${close}`;
  const width = oneLine.replace(/\x1b\[\d+m/g, "").length + depth * INDENT.length;
  if (width <= options.breakLength && !entries.some(entry => entry.includes("\n"))) return oneLine;
  const pad = INDENT.repeat(depth + 1);
  return `${prefix}${open}\n${entries.map(entry => pad + entry.replace(/\n/g, "\n" + INDENT)).join(",\n")}\n${INDENT.repeat(depth)}${close}`;
}

/** Pure function. Format any value at a nesting depth; `seen` holds the objects on the current path (cycles). */
function formatValue(value, options, depth, seen) {
  switch (typeof value) {
    case "string": return stylize(quote(value), "string", options);
    case "number": return stylize(Object.is(value, -0) ? "-0" : String(value), "number", options);
    case "bigint": return stylize(`${value}n`, "bigint", options);
    case "boolean": return stylize(String(value), "boolean", options);
    case "undefined": return stylize("undefined", "undefined", options);
    case "symbol": return stylize(value.toString(), "symbol", options);
  }
  if (value === null) return stylize("null", "null", options);
  if (seen.includes(value)) return stylize("[Circular]", "special", options);
  const inner = [...seen, value];
  if (typeof value === "function") {
    const label = stylize(functionLabel(value), "special", options);
    const props = depth > options.depth ? [] : propertyEntries(value, options, depth, inner, key => key === "prototype");
    return props.length ? wrap(label + " ", "{", "}", props, options, depth) : label;
  }
  if (value instanceof Error) return formatError(value, options, depth, inner);
  if (value instanceof Date) return stylize(isNaN(value) ? "Invalid Date" : value.toISOString(), "date", options);
  if (value instanceof RegExp) return stylize(String(value), "regexp", options);
  if (value instanceof Promise) return "Promise { <pending or settled> }";
  if (value instanceof WeakMap || value instanceof WeakSet) return `${value.constructor.name} { <items unknown> }`;
  for (const Box of [Number, String, Boolean]) if (value instanceof Box) return stylize(`[${Box.name}: ${formatValue(value.valueOf(), options, 1, inner)}]`, typeof value.valueOf(), options);
  const prefix = constructorPrefix(value);
  if (depth > options.depth) return stylize(`[${prefix.trim().replace(/^\[Object: null prototype\]$/, "Object") || (Array.isArray(value) ? "Array" : "Object")}]`, "special", options);
  if (value?.constructor?.name === "Buffer" && value instanceof Uint8Array) {
    const hex = [...value.subarray(0, MAX_BUFFER_BYTES)].map(byte => byte.toString(16).padStart(2, "0")).join(" ");
    return `<Buffer${hex ? " " + hex : ""}${value.length > MAX_BUFFER_BYTES ? ` ... ${value.length - MAX_BUFFER_BYTES} more bytes` : ""}>`;
  }
  if (Array.isArray(value) || ArrayBuffer.isView(value) && !(value instanceof DataView)) return formatList(value, prefix, options, depth, inner);
  if (value instanceof Map) {
    const entries = [...value].map(([k, v]) => `${formatValue(k, options, depth + 1, inner)} => ${formatValue(v, options, depth + 1, inner)}`);
    return wrap(`${prefix.trim()}(${value.size}) `, "{", "}", entries, options, depth);
  }
  if (value instanceof Set) return wrap(`${prefix.trim()}(${value.size}) `, "{", "}", [...value].map(v => formatValue(v, options, depth + 1, inner)), options, depth);
  if (value instanceof ArrayBuffer) return `ArrayBuffer { byteLength: ${stylize(String(value.byteLength), "number", options)} }`;
  return wrap(prefix, "{", "}", propertyEntries(value, options, depth, inner), options, depth);
}

/** Pure function. Arrays and typed arrays: items (holes counted), extra properties, and Node's item limit. */
function formatList(list, prefix, options, depth, seen) {
  const items = [];
  let holes = 0;
  const flushHoles = () => { if (holes) items.push(stylize(`<${holes} empty item${holes > 1 ? "s" : ""}>`, "undefined", options)); holes = 0; };
  const shown = Math.min(list.length, options.maxArrayLength);
  for (let i = 0; i < shown; i++) {
    if (Array.isArray(list) && !(i in list)) { holes++; continue; }
    flushHoles();
    items.push(formatValue(list[i], options, depth + 1, seen));
  }
  flushHoles();
  if (list.length > shown) items.push(`... ${list.length - shown} more item${list.length - shown > 1 ? "s" : ""}`);
  const extra = Array.isArray(list) ? propertyEntries(list, options, depth, seen, key => typeof key === "string" && /^\d+$/.test(key)) : [];
  const label = Array.isArray(list) ? (prefix === "Array " ? "" : prefix) : `${prefix.trim()}(${list.length}) `;
  return wrap(label, "[", "]", [...items, ...extra], options, depth);
}

/** Pure function. An error: its (cleaned) stack, then any extra own properties such as `code`. */
function formatError(error, options, depth, seen) {
  const stack = options.cleanStack(typeof error.stack === "string" && error.stack.includes(error.message) ? error.stack : `${error.name}: ${error.message}${error.stack ? "\n" + error.stack : ""}`);
  const props = propertyEntries(error, options, depth, seen, key => key === "stack" || key === "message");
  const body = depth > 0 ? stack.replace(/\n/g, "\n" + INDENT.repeat(depth)) : stack;
  return props.length ? wrap(body + " ", "{", "}", props, options, depth) : body;
}

/**
 * Pure function. Node's util.inspect.
 *
 * @param {*} value
 * @param {{colors?: boolean, depth?: number, breakLength?: number, cleanStack?: (stack: string) => string}} [options]
 * @returns {string}
 *
 * @example inspect({a: 1, b: "x", c: [1, 2]}) // "{ a: 1, b: 'x', c: [ 1, 2 ] }"
 * @example inspect(new Map([["k", 1]])) // "Map(1) { 'k' => 1 }"
 * @example inspect({deep: {er: {est: {x: 1}}}}) // "{ deep: { er: { est: [Object] } } }"
 * @example inspect(class Dog {}) // "[class Dog]"
 */
export function inspect(value, options = {}) {
  return formatValue(value, {...DEFAULTS, ...options, depth: options.depth === null ? Infinity : options.depth ?? DEFAULTS.depth}, 0, []);
}

/**
 * Pure function. Node's util.format: printf-style %s %d %i %f %j %o %O %c %% in a leading string, then the remaining
 * arguments joined by spaces (strings as they are, anything else inspected).
 *
 * @param {object} options - inspect options (colors)
 * @param {...*} args
 * @returns {string}
 *
 * @example formatWith({}, "%s has %d items", "cart", 3) // "cart has 3 items"
 * @example formatWith({}, "total:", 42, {ok: true}) // "total: 42 { ok: true }"
 * @example formatWith({}, "%j", {a: [1]}) // "{\"a\":[1]}"
 */
export function formatWith(options, ...args) {
  const show = value => typeof value === "string" ? value : inspect(value, options);
  let rest = args, head = "";
  if (typeof args[0] === "string" && args.length > 1) {
    let next = 1;
    head = args[0].replace(/%([sdifjoOc%])/g, (match, code) => {
      if (code === "%") return "%";
      if (next >= args.length) return match;
      const arg = args[next++];
      switch (code) {
        case "s": return typeof arg === "string" ? arg : typeof arg === "bigint" ? `${arg}n` : typeof arg === "object" && arg !== null ? inspect(arg, {...options, depth: 1}) : String(arg);
        case "d": return typeof arg === "bigint" ? `${arg}n` : typeof arg === "object" ? "NaN" : String(Number(arg));
        case "i": return typeof arg === "bigint" ? `${arg}n` : String(parseInt(arg));
        case "f": return String(parseFloat(arg));
        case "j": return JSON.stringify(arg);
        case "o": return inspect(arg, {...options, depth: 4});
        case "O": return inspect(arg, options);
        case "c": return "";
      }
    });
    rest = args.slice(next);
    return [head, ...rest.map(show)].join(" ");
  }
  return rest.map(show).join(" ");
}
