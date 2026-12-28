/**
 * 3MF reader and writer. A 3MF file is a zip with a model part (XML). The XML is read with a tiny tolerant reader (no DOMParser,
 * so it runs in Node too). Supported: build items with `transform`, objects made of `components` (nested, also across model parts
 * through the production-extension `path` attribute), `unit`, object names.
 */
import {unzipSync, zipSync, strToU8, strFromU8} from "fflate";
import {transformTriangles, mergeTriangles, weld, assertSoup, MAT_IDENTITY, matScale} from "./mesh.js";

const DEFAULT_MODEL_PATH = "3D/3dmodel.model";
const RELS_PATH = "_rels/.rels";
const CONTENT_TYPES_PATH = "[Content_Types].xml";
const MODEL_REL_TYPE_SUFFIX = "3dmodel"; // relationship Type ends in ".../3dmodel"
const MODEL_CONTENT_TYPE = "application/vnd.ms-package.3dmanufacturing-3dmodel+xml";
const RELS_CONTENT_TYPE = "application/vnd.openxmlformats-package.relationships+xml";
const CORE_NAMESPACE = "http://schemas.microsoft.com/3dmanufacturing/core/2015/02";
/** Millimetres per 3MF unit (the spec's list). */
export const UNIT_TO_MM = {micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000};
/** Decimals written for vertex coordinates (1e-5 mm, far below printer resolution). */
const WRITE_DECIMALS = 5;
/** Maximum nesting of components, a guard against reference cycles in a malformed file (a cycle would recurse forever). */
const MAX_COMPONENT_DEPTH = 32;

// ---- tiny XML reader ----

const XML_TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\s*(\/?)\s*([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
const XML_ATTRIBUTE = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const XML_ENTITIES = {amp: "&", lt: "<", gt: ">", quot: '"', apos: "'"};

/**
 * Pure function. Decodes the XML entities in an attribute value.
 * @param {string} s
 * @returns {string}
 * @example decodeXml("a&amp;b &#65;") // "a&b A"
 */
export function decodeXml(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (whole, name) => {
    if (name[0] === "#") return String.fromCodePoint(name[1] === "x" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10));
    return name in XML_ENTITIES ? XML_ENTITIES[name] : whole;
  });
}

/**
 * Pure function. Parses XML into a tree of `{name, attrs, children}` (text nodes are dropped, namespaces prefixes are stripped from tag
 * names but kept on attribute names, e.g. `p:path`). Throws on mismatched tags.
 * @param {string} xml
 * @returns {{name: string, attrs: Record<string,string>, children: object[]}} the root element
 * @example parseXml('<a x="1"><b/></a>').children[0].name // "b"
 */
export function parseXml(xml) {
  const root = {name: "#document", attrs: {}, children: []};
  const stack = [root];
  for (const m of xml.matchAll(XML_TOKEN)) {
    if (m[2] === undefined) continue; // comment, CDATA, processing instruction, doctype
    const name = m[2].includes(":") ? m[2].slice(m[2].indexOf(":") + 1) : m[2];
    if (m[1] === "/") {
      const open = stack.pop();
      if (stack.length === 0 || open.name !== name) throw new Error(`XML: unexpected closing tag </${name}>`);
      continue;
    }
    const attrs = {};
    for (const a of m[3].matchAll(XML_ATTRIBUTE)) attrs[a[1]] = decodeXml(a[2] !== undefined ? a[2] : a[3]);
    const node = {name, attrs, children: []};
    stack[stack.length - 1].children.push(node);
    if (m[4] !== "/") stack.push(node);
  }
  if (stack.length !== 1) throw new Error(`XML: unclosed tag <${stack[stack.length - 1].name}>`);
  if (root.children.length !== 1) throw new Error("XML: expected exactly one root element");
  return root.children[0];
}

/**
 * Pure function. Value of the production-extension `path` attribute whatever its namespace prefix is (p:path, prod:path, ...).
 * @example pathAttribute({"p:path": "/3D/a.model"}) // "/3D/a.model"
 */
const pathAttribute = attrs => attrs.path ?? Object.entries(attrs).find(([k]) => k.endsWith(":path"))?.[1];

/** Pure function. First direct child with the given tag name, or undefined. */
const child = (node, name) => node.children.find(c => c.name === name);
/** Pure function. All direct children with the given tag name. */
const childrenNamed = (node, name) => node.children.filter(c => c.name === name);

// ---- transforms ----

/**
 * Pure function. Converts a 3MF `transform` attribute (12 numbers, row-vector convention: x' = x*m00 + y*m10 + z*m20 + m30)
 * to a column-major 4x4 matrix. Empty or missing means identity.
 * @param {string|undefined} text
 * @returns {number[]} (16)
 * @example parseThreeMfTransform("1 0 0 0 1 0 0 0 1 10 20 30")[12] // 10
 */
export function parseThreeMfTransform(text) {
  if (!text || !text.trim()) return [...MAT_IDENTITY];
  const v = text.trim().split(/\s+/).map(Number);
  if (v.length !== 12 || !v.every(Number.isFinite)) throw new Error(`3MF: bad transform "${text}"`);
  return [v[0], v[1], v[2], 0, v[3], v[4], v[5], 0, v[6], v[7], v[8], 0, v[9], v[10], v[11], 1];
}

/**
 * Pure function. Inverse of parseThreeMfTransform: column-major 4x4 to the 12-number attribute text.
 * @param {ArrayLike<number>} m (16)
 * @returns {string}
 * @example formatThreeMfTransform([1,0,0,0, 0,1,0,0, 0,0,1,0, 5,6,7,1]) // "1 0 0 0 1 0 0 0 1 5 6 7"
 */
export function formatThreeMfTransform(m) {
  return [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10], m[12], m[13], m[14]].join(" ");
}

// ---- reading ----

/**
 * Pure function. Builds the triangle soup of one `<mesh>` element.
 * @param {object} meshNode parsed `<mesh>`
 * @returns {Float32Array} (9n)
 * @example meshNodeToTriangles(parseXml("<mesh><vertices><vertex x='0' y='0' z='0'/><vertex x='1' y='0' z='0'/><vertex x='0' y='1' z='0'/></vertices><triangles><triangle v1='0' v2='1' v3='2'/></triangles></mesh>")).length // 9
 */
function meshNodeToTriangles(meshNode) {
  const vertexNodes = child(meshNode, "vertices")?.children || [];
  const triangleNodes = child(meshNode, "triangles")?.children || [];
  const xyz = new Float32Array(vertexNodes.length * 3);
  vertexNodes.forEach((v, i) => {
    xyz[i * 3] = Number(v.attrs.x);
    xyz[i * 3 + 1] = Number(v.attrs.y);
    xyz[i * 3 + 2] = Number(v.attrs.z);
  });
  const tri = new Float32Array(triangleNodes.length * 9);
  triangleNodes.forEach((t, i) => {
    for (const [k, attr] of ["v1", "v2", "v3"].entries()) {
      const v = Number(t.attrs[attr]);
      if (!Number.isInteger(v) || v < 0 || v >= vertexNodes.length) throw new Error(`3MF: triangle ${i} has bad vertex index "${t.attrs[attr]}"`);
      tri.set(xyz.subarray(v * 3, v * 3 + 3), i * 9 + k * 3);
    }
  });
  return tri;
}

/**
 * Pure function. Reads one model part into `{unitScale, objects: Map(id -> {name, type, mesh?, components?}), build: [{objectid, transform, path?, name}]}`.
 * @param {string} xml model XML text
 * @returns {{unitScale: number, objects: Map<string, object>, build: object[]}}
 * @example readModelPart('<model unit="centimeter"><resources/><build/></model>').unitScale // 10
 */
function readModelPart(xml) {
  const model = parseXml(xml);
  if (model.name !== "model") throw new Error(`3MF: root element is <${model.name}>, expected <model>`);
  const unit = model.attrs.unit || "millimeter";
  if (!(unit in UNIT_TO_MM)) throw new Error(`3MF: unknown unit "${unit}"`);
  const objects = new Map();
  for (const o of childrenNamed(child(model, "resources") || {children: []}, "object")) {
    const meshNode = child(o, "mesh");
    const compNode = child(o, "components");
    objects.set(o.attrs.id, {
      name: o.attrs.name || o.attrs.partnumber || "",
      type: o.attrs.type || "model",
      mesh: meshNode ? meshNodeToTriangles(meshNode) : null,
      components: compNode ? childrenNamed(compNode, "component").map(c => ({objectid: c.attrs.objectid, path: pathAttribute(c.attrs), transform: parseThreeMfTransform(c.attrs.transform)})) : null,
    });
  }
  const build = childrenNamed(child(model, "build") || {children: []}, "item")
    .map(i => ({objectid: i.attrs.objectid, path: pathAttribute(i.attrs), transform: parseThreeMfTransform(i.attrs.transform), name: i.attrs.name || i.attrs.partnumber || ""}));
  return {unitScale: UNIT_TO_MM[unit], objects, build};
}

/**
 * Pure function. Finds the main model part path through `_rels/.rels` (fallback: the conventional 3D/3dmodel.model).
 * @param {Record<string, Uint8Array>} files unzipped parts
 * @returns {string}
 * @example findMainModelPath({"3D/3dmodel.model": new Uint8Array()}) // "3D/3dmodel.model"
 */
function findMainModelPath(files) {
  if (files[RELS_PATH]) {
    const rels = parseXml(strFromU8(files[RELS_PATH]));
    const rel = rels.children.find(r => r.name === "Relationship" && (r.attrs.Type || "").endsWith(MODEL_REL_TYPE_SUFFIX));
    if (rel) return rel.attrs.Target.replace(/^\//, "");
  }
  if (files[DEFAULT_MODEL_PATH]) return DEFAULT_MODEL_PATH;
  const anyModel = Object.keys(files).find(p => p.endsWith(".model"));
  if (!anyModel) throw new Error("3MF: no model part found in the archive");
  return anyModel;
}

/**
 * Pure function. Parses a 3MF archive into one printable object per build item (components merged, transforms applied, units to mm,
 * mirrored items re-wound). Objects of type "support" are skipped. Throws if nothing printable is found.
 * @param {ArrayBuffer|Uint8Array} data
 * @returns {{name: string, triangles: Float32Array}[]}
 * @example parseThreeMf(writeThreeMf([{name: "cube", triangles}]).buffer)[0].name // "cube"
 */
export function parseThreeMf(data) {
  const files = unzipSync(data instanceof Uint8Array ? data : new Uint8Array(data));
  const mainPath = findMainModelPath(files);
  const parts = new Map(); // path -> parsed model part, loaded on demand
  const loadPart = path => {
    const clean = path.replace(/^\//, "");
    if (!parts.has(clean)) {
      if (!files[clean]) throw new Error(`3MF: referenced part "${path}" is missing`);
      parts.set(clean, readModelPart(strFromU8(files[clean])));
    }
    return parts.get(clean);
  };
  const mainPart = loadPart(mainPath);

  const flatten = (part, partPath, objectId, depth) => {
    if (depth > MAX_COMPONENT_DEPTH) throw new Error("3MF: components nested too deeply (reference cycle?)");
    const obj = part.objects.get(objectId);
    if (!obj) throw new Error(`3MF: object id ${objectId} not found`);
    const scale = matScale(part.unitScale, part.unitScale, part.unitScale);
    if (obj.mesh) return [transformTriangles(obj.mesh, scale)];
    if (!obj.components) throw new Error(`3MF: object ${objectId} has neither mesh nor components`);
    return obj.components.flatMap(c => {
      const target = c.path ? loadPart(c.path) : part;
      return flatten(target, c.path || partPath, c.objectid, depth + 1).map(t => transformTriangles(t, scaledTransform(c.transform, part.unitScale)));
    });
  };

  const items = mainPart.build.length ? mainPart.build : [...mainPart.objects.keys()].map(id => ({objectid: id, transform: [...MAT_IDENTITY], name: ""}));
  const result = [];
  for (const item of items) {
    const part = item.path ? loadPart(item.path) : mainPart;
    const obj = part.objects.get(item.objectid);
    if (!obj) throw new Error(`3MF: build item references missing object ${item.objectid}`);
    if (obj.type === "support") continue;
    const soup = mergeTriangles(flatten(part, item.path || mainPath, item.objectid, 0));
    if (soup.length === 0) continue;
    const triangles = transformTriangles(soup, scaledTransform(item.transform, mainPart.unitScale));
    result.push({name: item.name || obj.name || `object ${result.length + 1}`, triangles: assertSoup(triangles)});
  }
  if (result.length === 0) throw new Error("3MF: no printable objects found");
  return result;
}

/**
 * Pure function. A transform whose translation is given in model units, converted so it acts on mm geometry:
 * the rotation/scale part is unchanged and the translation is multiplied by the unit scale.
 * @param {number[]} m (16) column-major transform in model units
 * @param {number} unitScale mm per unit
 * @returns {number[]} (16)
 * @example scaledTransform([1,0,0,0, 0,1,0,0, 0,0,1,0, 2,0,0,1], 10)[12] // 20
 */
function scaledTransform(m, unitScale) {
  const out = [...m];
  out[12] *= unitScale;
  out[13] *= unitScale;
  out[14] *= unitScale;
  return out;
}

// ---- writing ----

/**
 * Pure function. Formats a coordinate with at most WRITE_DECIMALS decimals (no exponent form).
 * @param {number} v
 * @returns {string}
 * @example formatCoordinate(1.234567891) // "1.23457"
 */
export function formatCoordinate(v) {
  const rounded = Math.round(v * 10 ** WRITE_DECIMALS) / 10 ** WRITE_DECIMALS;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

/**
 * Pure function. XML-escapes an attribute value.
 * @example escapeXml('a"b<') // 'a&quot;b&lt;'
 */
const escapeXml = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Pure function. The `<object>` XML of one mesh (welded into shared vertices).
 * @param {number} id object id
 * @param {string} name
 * @param {Float32Array} triangles (9n)
 * @returns {string}
 * @example meshObjectXml(1, "a", tri).startsWith('<object id="1"') // true
 */
function meshObjectXml(id, name, triangles) {
  const {vertices, indices} = weld(triangles);
  const out = [`<object id="${id}" type="model" name="${escapeXml(name)}"><mesh><vertices>`];
  for (let i = 0; i < vertices.length; i += 3) out.push(`<vertex x="${formatCoordinate(vertices[i])}" y="${formatCoordinate(vertices[i + 1])}" z="${formatCoordinate(vertices[i + 2])}"/>`);
  out.push("</vertices><triangles>");
  for (let i = 0; i < indices.length; i += 3) out.push(`<triangle v1="${indices[i]}" v2="${indices[i + 1]}" v3="${indices[i + 2]}"/>`);
  out.push("</triangles></mesh></object>");
  return out.join("");
}

/**
 * Pure function. Writes objects as a 3MF archive (millimetres, one object + one build item each, identity transforms).
 * @param {{name: string, triangles: Float32Array}[]} objects
 * @returns {Uint8Array} zip bytes
 * @example parseThreeMf(writeThreeMf([{name: "a", triangles: tri}]))[0].triangles.length // tri.length
 */
export function writeThreeMf(objects) {
  if (objects.length === 0) throw new Error("writeThreeMf: no objects");
  const resources = objects.map((o, i) => meshObjectXml(i + 1, o.name, assertSoup(o.triangles))).join("");
  const build = objects.map((o, i) => `<item objectid="${i + 1}"/>`).join("");
  const model = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="${CORE_NAMESPACE}"><resources>${resources}</resources><build>${build}</build></model>`;
  const rels = `<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/${DEFAULT_MODEL_PATH}" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`;
  const types = `<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="${RELS_CONTENT_TYPE}"/><Default Extension="model" ContentType="${MODEL_CONTENT_TYPE}"/></Types>`;
  return zipSync({
    [CONTENT_TYPES_PATH]: strToU8(types),
    [RELS_PATH]: strToU8(rels),
    [DEFAULT_MODEL_PATH]: strToU8(model),
  });
}

