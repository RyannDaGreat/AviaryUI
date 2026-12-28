/**
 * Export of a font document to font files. opentype.js writes a CFF-flavoured OpenType file (it converts quadratic
 * curves to cubic itself: Q(p0, q, p1) becomes C(p0 + 2/3 (q - p0), p1 + 2/3 (q - p1), p1), rounded to whole units) with
 * head, hhea, maxp, OS/2, name, cmap, post, CFF, hmtx and GSUB. It writes no GPOS and no `kern`, so the kerning pairs are added here as
 * a GPOS `kern` feature (browsers read kerning only from GPOS) and as a legacy `kern` table (older software). Variable-font tables
 * are never written: such a font is exported as its default instance.
 */
import {Font, Glyph, Path} from "./ot.js";
import {cmdsOf, glyphBounds, familyOf, styleOf, indexOfName, glyphMaps, STYLISTIC_FEATURE} from "./fontdoc.js";
import {splitKernKey} from "./kerning.js";
import {buildKernTable, withTables, KERN_MAX_PAIRS} from "./sfnt.js";
import {buildGposKern} from "./gpos.js";

/**
 * Query. Builds an opentype.js Font from a document (glyph order is kept, so the font's own GSUB indices stay valid).
 * @param {object} doc
 * @param {boolean} [keepGsub] - Carry the font's own GSUB table (default true); false starts a new one holding only the editor's `subs`
 * @returns {{font: object, notes: string[]}} `notes`: plain-language remarks about what the file does not contain
 */
export function buildFont(doc, keepGsub = true) {
  const notes = [];
  const {meta} = doc;
  const glyphs = doc.glyphs.map(glyph => {
    const path = new Path();
    path.commands = cmdsOf(glyph).map(c => ({...c}));
    const box = glyphBounds(glyph);
    return new Glyph({name: glyph.name, unicodes: glyph.unicodes, unicode: glyph.unicodes[0], advanceWidth: glyph.advance, leftSideBearing: box ? Math.round(box.xMin) : 0, path});
  });
  const names = {...meta.names};
  const font = new Font({
    familyName: familyOf(doc), styleName: styleOf(doc), unitsPerEm: meta.unitsPerEm, ascender: meta.ascender, descender: meta.descender,
    weightClass: meta.weightClass, widthClass: meta.widthClass, italicAngle: meta.italicAngle, fsSelection: meta.fsSelection || undefined,
    fullName: names.fullName, postScriptName: names.postScriptName, designer: names.designer, designerURL: names.designerURL, manufacturer: names.manufacturer,
    manufacturerURL: names.manufacturerURL, license: names.license, licenseURL: names.licenseURL, version: names.version, description: names.description,
    copyright: names.copyright, trademark: names.trademark, glyphs,
    tables: {post: {...meta.post}, os2: {sxHeight: meta.xHeight, sCapHeight: meta.capHeight}},
  });
  for (const platform of ["unicode", "macintosh", "windows"]) for (const key of ["preferredFamily", "preferredSubfamily", "uniqueID"]) if (names[key]) font.names[platform][key] = {en: names[key]};
  if ((keepGsub && doc.gsub) || doc.subs.length) applyGsub(font, doc, notes, keepGsub);
  return {font, notes};
}

/** Command. Puts the document's GSUB into the font: the font's own table, with `subs` as single substitutions of their features. A GSUB that opentype.js can not extend is dropped, and `notes` says so. */
function applyGsub(font, doc, notes, keepGsub) {
  try {
    if (keepGsub && doc.gsub) font.tables.gsub = pruneStylisticSingles(structuredClone(doc.gsub));
    for (const {feature, from, to} of doc.subs) {
      const sub = indexOfName(doc, from), by = indexOfName(doc, to);
      if (sub < 0 || by < 0) throw new Error(`substitution ${feature}: no glyph ${sub < 0 ? from : to}`);
      font.substitution.add(feature, {sub, by});
    }
    exposeFeatures(font.tables.gsub, new Set(doc.subs.map(sub => sub.feature)));
  } catch (error) {
    delete font.tables.gsub;
    notes.push(`The font's OpenType substitutions could not be written (${error.message}); the exported file has none.`);
  }
}

/**
 * Command. Lists every feature with a tag in `tags` under every script and language system of a GSUB table (mutates it). opentype.js adds a new
 * feature to the DFLT script only, and a browser shaping Latin text uses the "latn" script, so it would never find a feature of the editor.
 * @example // exposeFeatures({scripts: [{tag: "latn", script: {defaultLangSys: {featureIndexes: [0]}, langSysRecords: []}}], features: [{tag: "liga"}, {tag: "ss01"}]}, new Set(["ss01"])).scripts[0].script.defaultLangSys.featureIndexes // [0, 1]
 */
export function exposeFeatures(gsub, tags) {
  const wanted = gsub.features.map((feature, index) => tags.has(feature.tag) ? index : -1).filter(index => index >= 0);
  for (const {script} of gsub.scripts) for (const langSys of [script.defaultLangSys, ...script.langSysRecords.map(record => record.langSys)]) {
    if (!langSys) continue;
    for (const index of wanted) if (!langSys.featureIndexes.includes(index)) langSys.featureIndexes.push(index);
  }
  return gsub;
}

/**
 * Command. Empties the single substitution lookups of the stylistic features (ss01..ss20, salt) in a parsed GSUB table (it is mutated and returned),
 * so the editor's own list for those features replaces them: a substitution the user deleted must not come back.
 * The lookups stay in place, empty, so every other index in the table stays valid.
 */
function pruneStylisticSingles(gsub) {
  const owned = new Set();
  for (const feature of gsub.features) if (STYLISTIC_FEATURE.test(feature.tag)) for (const index of feature.lookupListIndexes) owned.add(index);
  for (const index of owned) {
    const lookup = gsub.lookups[index];
    if (lookup.lookupType !== 1) continue;
    for (const subtable of lookup.subtables) {
      Object.assign(subtable, {substFormat: 2, coverage: {format: 1, glyphs: []}, substitute: []});
      delete subtable.deltaGlyphId;
    }
  }
  return gsub;
}

/**
 * Query. The kerning of a document as glyph-index pairs for the `kern` table.
 * @returns {{left: number, right: number, value: number}[]}
 */
export function kernPairs(doc) {
  const {byName} = glyphMaps(doc), pairs = [];
  for (const [key, value] of Object.entries(doc.kerning)) {
    const [left, right] = splitKernKey(key);
    if (byName.has(left) && byName.has(right)) pairs.push({left: byName.get(left), right: byName.get(right), value});
  }
  return pairs;
}

/**
 * Query. Exports a document as an OpenType file (CFF outlines) with kerning in a GPOS table and a legacy `kern` table.
 * opentype.js can not write every kind of GSUB lookup (for example contextual ones). When writing the font's own GSUB fails, the
 * file is written again with a GSUB that holds only the editor's substitutions, and `notes` says so.
 * @param {object} doc
 * @returns {{bytes: Uint8Array, notes: string[]}}
 */
export function exportOtf(doc) {
  let built, gsubError = null;
  try { built = buildFont(doc); built.base = new Uint8Array(built.font.toArrayBuffer()); }
  catch (error) {
    if (!doc.gsub) throw error;
    gsubError = error;
    built = buildFont(doc, false); built.base = new Uint8Array(built.font.toArrayBuffer());
  }
  const {notes, base} = built;
  if (gsubError) notes.push(`This font's own OpenType substitutions (ligatures, contextual forms) could not be written (${gsubError.message}); only the alternates set in the editor are in the file.`);
  if (doc.meta.flattened) notes.push("This was a variable font: the export holds its default instance.");
  const pairs = kernPairs(doc), kern = buildKernTable(pairs), gpos = buildGposKern(pairs);
  if (kern.dropped) notes.push(`The legacy kern table holds at most ${KERN_MAX_PAIRS} pairs, so its ${kern.dropped} weakest pairs are only in the GPOS table (browsers and current software read GPOS).`);
  return {bytes: gpos ? withTables(base, {GPOS: gpos, kern: kern.data}) : base, notes};
}

/** Command. Exports a document as WOFF2 (the OTF above, compressed with woff2-encoder; loaded on first use). */
export async function exportWoff2(doc) {
  const {compress} = await import("woff2-encoder");
  const {bytes, notes} = exportOtf(doc);
  return {bytes: await compress(bytes), notes};
}
