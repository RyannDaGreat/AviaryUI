/**
 * The editor's font document: an immutable value. Every edit returns a new document that shares the unchanged glyphs
 * with the old one, so undo is a stack of documents. Plain data, no runes: the store holds it in `$state.raw`.
 *
 * doc = {
 *   meta: {unitsPerEm, ascender, descender, xHeight, capHeight, weightClass, widthClass, italicAngle, fsSelection,
 *          post: {underlinePosition, underlineThickness, isFixedPitch}, names: {fontFamily, fontSubfamily, ...} (English strings),
 *          flattened: bool (a variable font reduced to its default instance), origin: "library:<id>/<style>" | "file:<name>" | "new"},
 *   glyphs: [{name, unicodes: number[], advance, cmds, added?, edited?}]   (index = glyph id; 0 is .notdef; opentype.js path commands)
 *   kerning: {"<left>|<right>": value}   every pair the font has, by glyph name
 *   subs: [{feature, from, to}]          single substitutions "ss01".."ss20" / "salt": glyph `from` becomes glyph `to`
 *   gsub: the font's own parsed GSUB table (kept as is, plus `subs` at export), or null
 * }
 */
import {commandsToContours, contoursToCommands, boundsOf, commandsToSvg, translateContours} from "./pathmodel.js";
import {extractKerning, kernKey} from "./kerning.js";

export const PROJECT_FORMAT = "penguin-type-project";
export const PROJECT_VERSION = 1;
export const NOTDEF = ".notdef";
export const SPACE = "space";
const DEFAULT_UNITS_PER_EM = 1000, DEFAULT_ASCENDER = 800, DEFAULT_DESCENDER = -200, DEFAULT_X_HEIGHT = 500, DEFAULT_CAP_HEIGHT = 700;
const DEFAULT_ADVANCE = 600, SPACE_ADVANCE = 250, NOTDEF_ADVANCE = 500, NOTDEF_STROKE = 50, NOTDEF_MARGIN = 50;
const DEFAULT_WEIGHT_CLASS = 400, DEFAULT_WIDTH_CLASS = 5;
const NULL_CODE = 0;  // opentype.js reserves U+0000 for a glyph named .null: a character mapped to it is not editable text
export const STYLISTIC_FEATURE = /^(ss\d\d|salt)$/;
export const FEATURES = ["ss01", "ss02", "ss03", "ss04", "ss05", "ss06", "ss07", "ss08", "ss09", "salt"];
const NAME_KEYS = ["fontFamily", "fontSubfamily", "fullName", "postScriptName", "uniqueID", "preferredFamily", "preferredSubfamily", "version", "copyright",
  "trademark", "manufacturer", "designer", "description", "manufacturerURL", "designerURL", "license", "licenseURL"];
const PLATFORM_ORDER = ["windows", "unicode", "macintosh"];  // whose English name wins when a font lists the same name on several platforms
const POSTSCRIPT_FORBIDDEN = /[^\x21-\x7E]|[\[\](){}<>/%]/g;  // PostScript names: printable ASCII except spaces and these delimiters (OpenType name ID 6)

// ---------------------------------------------------------------------------------------------------------------------
// path commands as text (the project file keeps outlines as "M0 0L10 0Q5 5 10 10C...Z")

/** Pure function. Path commands as compact text. @example commandsToString([{type:"M",x:0,y:0},{type:"L",x:5,y:5},{type:"Z"}]) // "M0 0L5 5Z" */
export const commandsToString = commandsToSvg;

/**
 * Pure function. Inverse of `commandsToString`.
 * @example parseCommandString("M0 0Q5 9 10 0Z") // [{type: "M", x: 0, y: 0}, {type: "Q", x1: 5, y1: 9, x: 10, y: 0}, {type: "Z"}]
 */
export function parseCommandString(text) {
  const parts = text.match(/[MLQCZ][^MLQCZ]*/g) ?? [], argumentCounts = {M: 2, L: 2, Q: 4, C: 6, Z: 0};
  if (parts.join("") !== text) throw new Error(`bad outline text: ${text.slice(0, 40)}`);
  return parts.map(part => {
    const type = part[0], n = part.slice(1).trim().split(/\s+/).filter(Boolean).map(Number);
    if (n.length !== argumentCounts[type] || n.some(Number.isNaN)) throw new Error(`bad outline: ${type} command with the wrong numbers: ${part}`);
    if (type === "Z") return {type};
    if (type === "Q") return {type, x1: n[0], y1: n[1], x: n[2], y: n[3]};
    if (type === "C") return {type, x1: n[0], y1: n[1], x2: n[2], y2: n[3], x: n[4], y: n[5]};
    return {type, x: n[0], y: n[1]};
  });
}

/** Pure function. A deep copy of path commands (only M L Q C Z fields are kept). */
export const cloneCommands = commands => commands.map(c => ({...c}));

// ---------------------------------------------------------------------------------------------------------------------
// reading glyphs

const contoursCache = new WeakMap(), boundsCache = new WeakMap(), svgCache = new WeakMap();

/** Query. The path commands of a glyph; a glyph read from a font parses its outline on first use (cached on the record). */
export function cmdsOf(glyph) {
  if (!glyph.cmds) glyph.cmds = glyph.src ? cloneCommands(glyph.src.path.commands) : [];
  return glyph.cmds;
}
/** Query. Contours of a glyph (cached by its commands; treat as read-only). */
export function contoursOf(glyph) {
  const cmds = cmdsOf(glyph);
  if (!contoursCache.has(cmds)) contoursCache.set(cmds, commandsToContours(cmds));
  return contoursCache.get(cmds);
}
/** Query. Exact bounds `{xMin, yMin, xMax, yMax}` of a glyph's outline, or null if it is empty (cached). */
export function glyphBounds(glyph) {
  const cmds = cmdsOf(glyph);
  if (!boundsCache.has(cmds)) boundsCache.set(cmds, boundsOf(contoursOf(glyph)));
  return boundsCache.get(cmds);
}
/** Query. SVG path data of a glyph in font space, y-up (cached). */
export function glyphSvg(glyph) {
  const cmds = cmdsOf(glyph);
  if (!svgCache.has(cmds)) svgCache.set(cmds, commandsToSvg(cmds));
  return svgCache.get(cmds);
}

/**
 * Pure function. Side bearings of a glyph. An empty glyph has none (null).
 * @returns {{lsb: number, rsb: number, xMin: number, xMax: number}|null}
 * @example glyphMetrics({advance: 600, cmds: [{type:"M",x:50,y:0},{type:"L",x:500,y:0},{type:"L",x:500,y:700},{type:"Z"}]}) // {lsb: 50, rsb: 100, xMin: 50, xMax: 500}
 */
export function glyphMetrics(glyph) {
  const box = glyphBounds(glyph);
  return box ? {lsb: Math.round(box.xMin), rsb: Math.round(glyph.advance - box.xMax), xMin: box.xMin, xMax: box.xMax} : null;
}

const mapCache = new WeakMap();
/** Query. `{byName: Map<name, index>, byChar: Map<unicode, index>}` of a document (cached by its glyph array). */
export function glyphMaps(doc) {
  if (!mapCache.has(doc.glyphs)) {
    const byName = new Map(), byChar = new Map();
    doc.glyphs.forEach((glyph, i) => { byName.set(glyph.name, i); for (const u of glyph.unicodes) if (!byChar.has(u)) byChar.set(u, i); });
    mapCache.set(doc.glyphs, {byName, byChar});
  }
  return mapCache.get(doc.glyphs);
}
/** Query. Glyph index with this name, or -1. */
export const indexOfName = (doc, name) => glyphMaps(doc).byName.get(name) ?? -1;
/** Query. Glyph index for a character code, or -1. */
export const indexOfChar = (doc, code) => glyphMaps(doc).byChar.get(code) ?? -1;

/** Pure function. Family name of a document. */
export const familyOf = doc => doc.meta.names.fontFamily ?? "Untitled";
/** Pure function. Style name of a document. */
export const styleOf = doc => doc.meta.names.fontSubfamily ?? "Regular";
/** Query. Kerning of a pair in font units (0 if none). */
export const kerningOf = (doc, left, right) => doc.kerning[kernKey(left, right)] ?? 0;

/**
 * Pure function. A glyph name for a code point.
 * @example nameForCode(65) // "A"
 * @example nameForCode(0x20AC) // "uni20AC"
 */
export const nameForCode = code => code === 32 ? SPACE : /^[A-Za-z]$/.test(String.fromCodePoint(code)) ? String.fromCodePoint(code)
  : code >= 48 && code <= 57 ? ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][code - 48]
  : `uni${code.toString(16).toUpperCase().padStart(4, "0")}`;

// ---------------------------------------------------------------------------------------------------------------------
// creating documents

/** Pure function. English names for a family and style, with the derived full, PostScript and unique names. @example familyNames("Penguin Hand", "Regular").postScriptName // "PenguinHand-Regular" */
export function familyNames(family, style, base = {}) {
  /** Pure function. Removes the characters a PostScript name can not hold. @example psSafe("Penguin Hand [x]") // "PenguinHandx" */
  const psSafe = text => text.replace(POSTSCRIPT_FORBIDDEN, "");
  return {...base, fontFamily: family, fontSubfamily: style, preferredFamily: family, preferredSubfamily: style, fullName: `${family} ${style}`.trim(),
    postScriptName: `${psSafe(family)}-${psSafe(style)}`, uniqueID: `${family} ${style}; ${base.version ?? "Version 1.000"}`};
}

/** Pure function. The .notdef outline: a hollow box `advance` wide and `top` tall, drawn as two contours (the inner one reversed so it is a hole). @example NOTDEF_BOX(500, 700).length // 10 */
const NOTDEF_BOX = (advance, top) => {
  const left = NOTDEF_MARGIN, right = advance - NOTDEF_MARGIN, inner = NOTDEF_STROKE;
  return [{type: "M", x: left, y: 0}, {type: "L", x: left, y: top}, {type: "L", x: right, y: top}, {type: "L", x: right, y: 0}, {type: "Z"},
    {type: "M", x: left + inner, y: inner}, {type: "L", x: right - inner, y: inner}, {type: "L", x: right - inner, y: top - inner}, {type: "L", x: left + inner, y: top - inner}, {type: "Z"}];
};

/**
 * Pure function. A new document with .notdef (a box) and space.
 * @example newDoc("Penguin Hand").glyphs.map(g => g.name).join() // ".notdef,space"
 */
export function newDoc(family, style = "Regular") {
  return {
    meta: {unitsPerEm: DEFAULT_UNITS_PER_EM, ascender: DEFAULT_ASCENDER, descender: DEFAULT_DESCENDER, xHeight: DEFAULT_X_HEIGHT, capHeight: DEFAULT_CAP_HEIGHT,
      weightClass: DEFAULT_WEIGHT_CLASS, widthClass: DEFAULT_WIDTH_CLASS, italicAngle: 0, fsSelection: 0, post: {underlinePosition: -100, underlineThickness: 50, isFixedPitch: 0},
      names: familyNames(family, style, {version: "Version 1.000"}), flattened: false, origin: "new"},
    glyphs: [{name: NOTDEF, unicodes: [], advance: NOTDEF_ADVANCE, cmds: NOTDEF_BOX(NOTDEF_ADVANCE, DEFAULT_CAP_HEIGHT), added: false},
      {name: SPACE, unicodes: [32], advance: SPACE_ADVANCE, cmds: []}],
    kerning: {}, subs: [], gsub: null,
  };
}

/** Pure function. English names of an opentype.js font as one flat object (windows names win, then unicode, then macintosh). */
function englishNames(font) {
  const names = {};
  for (const key of NAME_KEYS) for (const platform of PLATFORM_ORDER) {
    const value = font.names?.[platform]?.[key]?.en;
    if (value && value.trim()) { names[key] = value.trim(); break; }
  }
  return names;
}

/** Pure function. Unique glyph names for a parsed font: the font's name, else `uniXXXX`, else `glyphN`; duplicates get `.1`, `.2`... */
function uniqueNames(font) {
  const seen = new Set(), names = [];
  for (let i = 0; i < font.glyphs.length; i++) {
    const glyph = font.glyphs.get(i);
    let name = i === 0 ? NOTDEF : glyph.name && glyph.name !== NOTDEF ? glyph.name : glyph.unicode ? nameForCode(glyph.unicode) : `glyph${i}`;
    for (let n = 1; seen.has(name); n++) name = `${glyph.name ?? "glyph"}.${n}`;
    seen.add(name); names.push(name);
  }
  return names;
}

/**
 * Query. Builds a document from a parsed opentype.js font. Outlines stay as parsed (quadratic stays quadratic); kerning
 * pairs are read out of GPOS / `kern`; stylistic single substitutions (ss01..ss20, salt) become editable `subs`.
 * A variable font is reduced to its default instance (`meta.flattened`).
 *
 * @param {object} font - opentype.js Font from `parse`
 * @param {string} origin - Where it came from, kept in the project (e.g. "file:My.ttf")
 * @returns {object} document
 */
export function docFromFont(font, origin) {
  const names = uniqueNames(font);
  const glyphs = [];
  for (let i = 0; i < font.glyphs.length; i++) {
    const src = font.glyphs.get(i);
    glyphs.push({name: names[i], unicodes: [...new Set(src.unicodes ?? [])].filter(code => code !== NULL_CODE), advance: src.advanceWidth ?? 0, cmds: null, src});
  }
  const os2 = font.tables.os2 ?? {}, post = font.tables.post ?? {};
  const doc = {
    meta: {unitsPerEm: font.unitsPerEm, ascender: font.ascender, descender: font.descender,
      xHeight: os2.sxHeight || null, capHeight: os2.sCapHeight || null,
      weightClass: os2.usWeightClass ?? DEFAULT_WEIGHT_CLASS, widthClass: os2.usWidthClass ?? DEFAULT_WIDTH_CLASS, italicAngle: Number.isFinite(post.italicAngle) ? post.italicAngle : 0,
      fsSelection: os2.fsSelection ?? 0, post: {underlinePosition: post.underlinePosition ?? 0, underlineThickness: post.underlineThickness ?? 0, isFixedPitch: post.isFixedPitch ?? 0},
      names: englishNames(font), flattened: Boolean(font.tables.fvar), origin},
    glyphs, kerning: extractKerning(font, names), subs: [], gsub: null,
  };
  if (!doc.meta.names.fontFamily) doc.meta.names.fontFamily = "Untitled";
  if (!doc.meta.names.fontSubfamily) doc.meta.names.fontSubfamily = "Regular";
  doc.meta.xHeight = doc.meta.xHeight || measureHeight(doc, "x") || DEFAULT_X_HEIGHT;
  doc.meta.capHeight = doc.meta.capHeight || measureHeight(doc, "H") || DEFAULT_CAP_HEIGHT;
  if (font.tables.gsub) {
    doc.gsub = structuredClone(font.tables.gsub);
    for (const feature of font.tables.gsub.features) {
      if (!STYLISTIC_FEATURE.test(feature.tag)) continue;
      for (const {sub, by} of font.substitution.getSingle(feature.tag)) {
        if (names[sub] && names[by] && !doc.subs.some(s => s.feature === feature.tag && s.from === names[sub])) doc.subs.push({feature: feature.tag, from: names[sub], to: names[by]});
      }
    }
  }
  return doc;
}

/** Query. Top of the glyph for a character (xHeight from "x", cap height from "H"), or 0. */
function measureHeight(doc, char) {
  const index = indexOfChar(doc, char.codePointAt(0));
  const box = index >= 0 ? glyphBounds(doc.glyphs[index]) : null;
  return box ? Math.round(box.yMax) : 0;
}

// ---------------------------------------------------------------------------------------------------------------------
// edits: each returns a new document

/** Pure function. A new document where glyph `index` has `patch` applied and is marked edited (a glyph added in the editor stays "new"). */
const replaceGlyph = (doc, index, patch) => ({...doc, glyphs: doc.glyphs.map((glyph, i) => i === index ? {...glyph, ...patch, edited: glyph.added ? glyph.edited : true} : glyph)});

/** Pure function. The document with glyph `index` given new path commands. */
export const setGlyphCmds = (doc, index, cmds) => replaceGlyph(doc, index, {cmds});
/** Pure function. The document with glyph `index` given a new advance width (whole units, never negative: the hmtx advance is unsigned). */
export const setAdvance = (doc, index, advance) => replaceGlyph(doc, index, {advance: Math.max(0, Math.round(advance))});
/** Pure function. The document with glyph `index` given new path commands and advance together. */
export const setGlyphCmdsAndAdvance = (doc, index, cmds, advance) => replaceGlyph(doc, index, {cmds, advance: Math.max(0, Math.round(advance))});

/**
 * Pure function. Sets the left side bearing: the outline moves so its left edge sits at `lsb`, and the advance grows or shrinks by
 * the same amount (so the right side bearing stays). An empty glyph is unchanged.
 * @example const doc = newDoc("T"); setLsb(setGlyphCmds(doc, 1, [{type:"M",x:50,y:0},{type:"L",x:500,y:0},{type:"L",x:500,y:700},{type:"Z"}]), 1, 80).glyphs[1].advance // 280
 */
export function setLsb(doc, index, lsb) {
  const glyph = doc.glyphs[index], box = glyphBounds(glyph);
  if (!box) return doc;
  const dx = Math.round(lsb - box.xMin);
  return setGlyphCmdsAndAdvance(doc, index, contoursToCommands(translateContours(contoursOf(glyph), dx, 0)), glyph.advance + dx);
}

/** Pure function. Sets the right side bearing: the advance becomes the outline's right edge plus `rsb`. An empty glyph is unchanged. */
export function setRsb(doc, index, rsb) {
  const box = glyphBounds(doc.glyphs[index]);
  return box ? setAdvance(doc, index, box.xMax + rsb) : doc;
}

/** Pure function. Appends a glyph. Throws if the name is taken or the character already has a glyph. */
export function addGlyph(doc, {name, unicode = null, advance = DEFAULT_ADVANCE, cmds = []}) {
  if (!name) throw new Error("A glyph needs a name.");
  if (indexOfName(doc, name) >= 0) throw new Error(`There is already a glyph called ${name}.`);
  if (unicode !== null && indexOfChar(doc, unicode) >= 0) throw new Error(`${String.fromCodePoint(unicode)} (U+${unicode.toString(16).toUpperCase().padStart(4, "0")}) already has the glyph ${doc.glyphs[indexOfChar(doc, unicode)].name}.`);
  return {...doc, glyphs: [...doc.glyphs, {name, unicodes: unicode === null ? [] : [unicode], advance, cmds, added: true}]};
}

/** Pure function. Removes a glyph that was added in the editor, with its kerning and substitutions. Throws for an original glyph (its index is used by the font's own tables). */
export function removeGlyph(doc, index) {
  const glyph = doc.glyphs[index];
  if (!glyph?.added) throw new Error("Only glyphs added in the editor can be deleted; clear the outline of an original glyph instead.");
  const kerning = Object.fromEntries(Object.entries(doc.kerning).filter(([key]) => !key.split("|").includes(glyph.name)));
  return {...doc, glyphs: doc.glyphs.filter((_, i) => i !== index), kerning, subs: doc.subs.filter(s => s.from !== glyph.name && s.to !== glyph.name)};
}

/** Pure function. Renames a glyph and updates kerning keys and substitutions. Throws if the name is taken. */
export function renameGlyph(doc, index, name) {
  const old = doc.glyphs[index].name;
  if (name === old) return doc;
  if (!name || /[\s|]/.test(name)) throw new Error("A glyph name has no spaces or | characters.");
  if (indexOfName(doc, name) >= 0) throw new Error(`There is already a glyph called ${name}.`);
  const kerning = Object.fromEntries(Object.entries(doc.kerning).map(([key, value]) => [key.split("|").map(part => part === old ? name : part).join("|"), value]));
  const subs = doc.subs.map(s => ({...s, from: s.from === old ? name : s.from, to: s.to === old ? name : s.to}));
  return {...replaceGlyph(doc, index, {name}), kerning, subs};
}

/** Pure function. Sets the character a glyph is reached by (null for none). Throws if another glyph has it. */
export function setUnicode(doc, index, unicode) {
  if (unicode !== null) { const owner = indexOfChar(doc, unicode); if (owner >= 0 && owner !== index) throw new Error(`${String.fromCodePoint(unicode)} already has the glyph ${doc.glyphs[owner].name}.`); }
  return replaceGlyph(doc, index, {unicodes: unicode === null ? [] : [unicode]});
}

/** Pure function. Sets one kerning pair (0 removes it). @example kerningOf(setKerning(newDoc("T"), "A", "V", -80), "A", "V") // -80 */
export function setKerning(doc, left, right, value) {
  const key = kernKey(left, right), kerning = {...doc.kerning};
  if (Math.round(value)) kerning[key] = Math.round(value); else delete kerning[key];
  return {...doc, kerning};
}

/** Pure function. Merges font-wide numbers (ascender, descender, xHeight, capHeight...) into `meta`. */
export const setMeta = (doc, patch) => ({...doc, meta: {...doc.meta, ...patch}});

/** Pure function. Merges name strings. */
export const setNames = (doc, patch) => ({...doc, meta: {...doc.meta, names: {...doc.meta.names, ...patch}}});

/** Pure function. Renames the family: name IDs 1, 4, 6, 16 and the unique ID change together (the PostScript name has no spaces). @example familyOf(setFamily(newDoc("Old"), "New Name")) // "New Name" */
export function setFamily(doc, family) {
  if (!family.trim()) throw new Error("The family name can not be empty.");
  return setNames(doc, familyNames(family.trim(), styleOf(doc), doc.meta.names));
}

/** Pure function. Marks `to` as the alternate of `from` under `feature`, replacing any earlier setting of `to`; `from` null removes it. */
export function setAlternate(doc, to, from, feature) {
  const subs = doc.subs.filter(s => s.to !== to && !(from && s.feature === feature && s.from === from));
  if (from) subs.push({feature, from, to});
  return {...doc, subs};
}

// ---------------------------------------------------------------------------------------------------------------------
// project files

/**
 * Pure function. The project file: JSON holding everything needed to reopen the font without the original file.
 * @returns {string}
 */
export function serializeProject(doc) {
  const project = {
    format: PROJECT_FORMAT, version: PROJECT_VERSION, meta: doc.meta,
    glyphs: doc.glyphs.map(g => ({name: g.name, unicodes: g.unicodes, advance: g.advance, outline: commandsToString(cmdsOf(g)), ...(g.added ? {added: true} : {}), ...(g.edited ? {edited: true} : {})})),
    kerning: Object.entries(doc.kerning).map(([key, value]) => [...key.split("|"), value]),
    subs: doc.subs, gsub: doc.gsub,
  };
  return JSON.stringify(project);
}

/**
 * Pure function. Reads a project file. Throws an Error that says what is wrong with a file that is not a Penguin Type project.
 * @param {string} text
 * @returns {object} document
 */
export function parseProject(text) {
  let data;
  try { data = JSON.parse(text); } catch (error) { throw new Error(`This is not a project file (${error.message}).`); }
  if (data?.format !== PROJECT_FORMAT) throw new Error("This file is not a Penguin Type project (its format field is missing).");
  if (data.version > PROJECT_VERSION) throw new Error(`This project was saved by a newer version (${data.version}); this editor reads up to ${PROJECT_VERSION}.`);
  const glyphs = data.glyphs.map(g => ({name: g.name, unicodes: g.unicodes, advance: g.advance, cmds: parseCommandString(g.outline), ...(g.added ? {added: true} : {}), ...(g.edited ? {edited: true} : {})}));
  if (!glyphs.length) throw new Error("The project has no glyphs.");
  return {meta: data.meta, glyphs, kerning: Object.fromEntries(data.kerning.map(([left, right, value]) => [kernKey(left, right), value])), subs: data.subs ?? [], gsub: data.gsub ?? null};
}

/** Pure function. Kerning pairs that involve a glyph, as `{left, right, value}` sorted by the other glyph's name. */
export function pairsOfGlyph(doc, name) {
  const pairs = [];
  for (const [key, value] of Object.entries(doc.kerning)) { const [left, right] = key.split("|"); if (left === name || right === name) pairs.push({left, right, value}); }
  return pairs.sort((a, b) => a.left.localeCompare(b.left) || a.right.localeCompare(b.right));
}
